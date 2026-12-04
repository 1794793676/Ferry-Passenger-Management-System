const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomInt } = require("node:crypto");
const { chromium } = require("playwright-core");

const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const output = process.env.OCEAN_ORDERS_OUTPUT;
const baseline = process.env.OCEAN_ORDERS_BASELINE === "1";
const expiry = process.env.OCEAN_ORDERS_EXPIRY === "1";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const pathname = item => new URL(item.url()).pathname;
const wait = (page, target, method = "GET") => page.waitForResponse(response =>
  pathname(response) === "/api" + target && response.request().method() === method);
const enabled = page => page.waitForFunction(() => !document.querySelector("main > fieldset")?.disabled);
const save = (name, data) => {
  if (output) fs.writeFileSync(path.join(output, name), JSON.stringify(data, null, 2) + "\n");
};

async function screenshot(page, name, fullPage = false) {
  if (!output) return;
  await page.evaluate(() => Promise.allSettled(document.querySelector("main").getAnimations({ subtree: true })
    .filter(animation => Number.isFinite(animation.effect?.getTiming().iterations)).map(animation => animation.finished)));
  await page.screenshot({
    path: path.join(output, (baseline ? "before-" : "") + name + ".png"), fullPage,
    mask: [
      page.locator("[data-account-private], [data-order-private]"),
      page.locator("section.panel p").filter({ hasText: "视觉验收乘客" }),
    ],
    maskColor: "#d4edf7",
  });
}

async function api(page, target, method = "GET", data, expected = 200) {
  const token = await page.evaluate(() => sessionStorage.ferry);
  const response = await page.request.fetch(base + "/api" + target, {
    method, data, headers: { Authorization: "Bearer " + token },
  });
  assert.equal(response.status(), expected, method + " " + target.replace(/\d+/g, ":id"));
  return (await response.json()).data;
}

async function login(page, username = process.env.OCEAN_TEST_PASSENGER, password = process.env.OCEAN_TEST_PASSWORD) {
  await page.goto(base);
  await page.getByLabel("用户名", { exact: true }).fill(username);
  await page.getByLabel("密码", { exact: true }).fill(password);
  const response = wait(page, "/sailings");
  await button(page, "登录").click();
  const result = (await (await response).json()).data.records;
  await enabled(page);
  return result;
}

async function setupOrder(page, sailing, suffix = "0001") {
  const fresh = await api(page, "/sailings/" + sailing.id);
  const seat = fresh.seats.find(item => item.status === "AVAILABLE");
  assert.ok(seat);
  await api(page, "/sailings/" + sailing.id + "/hold", "PUT", { seatIds: [seat.id] });
  return api(page, "/orders", "POST", { sailingId: sailing.id, passengers: [
    { seatId: seat.id, passengerName: "视觉验收乘客", identityNo: "00000020000101" + suffix, mobile: "13900000001" },
  ] });
}

async function goList(page, target, label) {
  const fetched = wait(page, target);
  await page.getByRole("navigation", { name: "主要导航" }).getByRole("button", { name: label, exact: true }).click();
  const data = (await (await fetched).json()).data;
  await enabled(page);
  return data;
}

async function openOrder(page, order) {
  const trigger = page.locator("article").filter({ hasText: order.orderNo }).getByRole("button", { name: "详情" });
  await trigger.waitFor();
  const detail = wait(page, "/orders/" + order.id);
  await trigger.click();
  const data = (await (await detail).json()).data;
  await enabled(page);
  return data;
}

async function checkExpiry(page) {
  const sailings = await login(page);
  if (process.env.OCEAN_ORDERS_EXPIRY_FOLLOWUP === "1") {
    await goList(page, "/orders", "我的订单");
    const records = (await api(page, "/orders?page=1&pageSize=50&status=CANCELLED")).records;
    const details = await Promise.all(records.map(record => api(page, "/orders/" + record.id)));
    const expired = details.find(order => order.tickets.some(ticket => ticket.identityNo?.endsWith("0009")));
    assert.ok(expired);
    await page.getByPlaceholder("班次编号", { exact: true }).fill(String(expired.sailingId));
    const search = wait(page, "/orders");
    await button(page, "查询").click();
    await search;
    await enabled(page);
    const detail = await openOrder(page, expired);
    assert.equal(detail.status, "CANCELLED");
    assert.equal(await button(page, "模拟支付").count(), 0);
    await screenshot(page, "payment-timeout");
    save("payment-timeout.json", { serverStatus: "CANCELLED", reopenedDetail: true, simulatedPayment: false });
    console.log("PASS 重新打开实等超时订单，真实状态已取消");
    return;
  }
  const trip = sailings.find(item => Date.parse(item.departureAt + "+08:00") - Date.now() > 30 * 60_000);
  assert.ok(trip, "需要至少一班仍有 30 分钟的练习班次");
  const order = await setupOrder(page, trip, "0009");
  await goList(page, "/orders", "我的订单");
  await openOrder(page, order);
  const allowed = button(page, "模拟支付");
  assert.equal(await allowed.isEnabled(), true);
  const deadline = Date.parse(order.paymentDeadline + (order.paymentDeadline.endsWith("Z") ? "" : "+08:00"));
  const remaining = Math.round((deadline - Date.now()) / 1000);
  assert.ok(remaining > 280 && remaining <= 301);
  console.log("真实支付倒计时已开始");
  let detailReadsAfterZero = 0;
  page.on("response", response => {
    if (pathname(response) === "/api/orders/" + order.id && response.request().method() === "GET" && response.status() === 200)
      detailReadsAfterZero++;
  });
  await page.waitForFunction(() => document.querySelector(".travel-payment__clock strong")?.textContent === "00:00", undefined, { timeout: 310_000 });
  assert.equal(await allowed.isDisabled(), true);
  await screenshot(page, "payment-zero");
  const cutoff = Date.now() + 22_000;
  let refreshed = await api(page, "/orders/" + order.id);
  while (refreshed.status !== "CANCELLED" && Date.now() < cutoff) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    refreshed = await api(page, "/orders/" + order.id);
  }
  assert.equal(refreshed.status, "CANCELLED");
  const reopened = (await allowed.count()) > 0;
  if (reopened) {
    await back(page, "/orders");
    await openOrder(page, order);
  }
  await page.locator(".travel-payment .ocean-badge").getByText("已取消", { exact: true }).waitFor();
  assert.equal(await allowed.count(), 0);
  assert.equal(await page.locator(".travel-success").count(), 0);
  await screenshot(page, "payment-timeout");
  save("payment-timeout.json", { initialSeconds: remaining, disabledAtZero: true, detailReadsAfterZero, serverStatus: "CANCELLED", reopenedDetail: reopened, simulatedPayment: false });
  console.log("PASS 实等支付截止，00:00 禁用及真实接口取消");
}

async function back(page, target) {
  const list = wait(page, target);
  await button(page, "← 返回列表").click();
  await list;
  await enabled(page);
}

async function findSailing(page, id) {
  const card = page.locator("article").filter({ hasText: new RegExp("班次编号 " + id + " ·") });
  for (let index = 0; index < 5 && !(await card.count()); index++) {
    if (await button(page, "下一页").isDisabled()) break;
    const result = wait(page, "/sailings");
    await button(page, "下一页").click();
    await result;
    await enabled(page);
  }
  const fetched = wait(page, "/sailings/" + id);
  await card.getByRole("button", { name: "查看座位", exact: true }).click();
  const detail = (await (await fetched).json()).data;
  await enabled(page);
  return detail;
}

async function submitGlass(page, title, action, cancel = false) {
  if (baseline) {
    page.once("dialog", dialog => cancel ? dialog.dismiss() : dialog.accept());
    await action.click();
    return;
  }
  await action.click();
  const dialog = page.getByRole("dialog", { name: title });
  await dialog.waitFor();
  if (!cancel) await screenshot(page, title === "确认退票" ? "refund-confirm" : "exchange-confirm");
  await button(dialog, cancel ? "取消" : "确认").click();
  await dialog.waitFor({ state: "hidden" });
}

async function checkOrders(page) {
  await login(page);
  const sailings = (await api(page, "/sailings?page=1&pageSize=50")).records;
  const future = sailings.filter(item => Date.parse(item.departureAt + "+08:00") - Date.now() > 75 * 60_000);
  const trip = future.find(item => future.some(other => item.id !== other.id && item.routeId === other.routeId && item.routeName === other.routeName));
  const alternative = future.find(item => item.id !== trip?.id && item.routeId === trip?.routeId && item.routeName === trip?.routeName);
  assert.ok(trip && alternative, "需要同一路线的两个可改签班次");
  const firstIdentity = randomInt(2000, 8000);
  const stale = await setupOrder(page, trip, String(firstIdentity));
  const toCancel = await setupOrder(page, trip, String(firstIdentity + 1));
  const original = await setupOrder(page, trip, String(firstIdentity + 2));
  const requests = [];
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && !/Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  page.on("response", response => {
    const route = pathname(response);
    if (!/^\/api\/(?:orders|tickets|sailings)(\/|$)/.test(route)) return;
    const request = response.request();
    requests.push({
      verb: request.method(),
      route: route.replace(/(\/tickets\/)\w+/, "$1:ticket").replace(/\/\d+/g, "/:id"),
      status: response.status(),
      params: [...new URL(response.url()).searchParams.keys()],
      bodyKeys: Object.keys(request.postDataJSON() ?? {}).sort(),
    });
  });
  await goList(page, "/orders", "我的订单");
  await screenshot(page, "orders-list");
  const selectedStatus = baseline ? page.locator("main select") : page.getByRole("button", { name: "待支付", exact: true });
  const count = requests.length;
  if (baseline) await selectedStatus.selectOption("PENDING"); else await selectedStatus.click();
  assert.equal(requests.length, count);
  let response = wait(page, "/orders");
  await button(page, "查询").click();
  assert.equal(new URL((await response).url()).searchParams.get("status"), "PENDING");
  await enabled(page);
  if (!baseline) assert.equal(await selectedStatus.getAttribute("aria-pressed"), "true");
  if (baseline) await selectedStatus.selectOption(""); else await button(page, "全部状态").click();
  response = wait(page, "/orders");
  await button(page, "查询").click();
  assert.equal(new URL((await response).url()).searchParams.has("status"), false);
  await enabled(page);

  await openOrder(page, stale);
  await api(page, "/orders/" + stale.id + "/cancel", "POST");
  page.once("dialog", dialog => dialog.accept());
  response = wait(page, "/orders/" + stale.id + "/pay", "POST");
  await button(page, "模拟支付").click();
  const failed = await response;
  assert.equal(failed.status(), 409);
  await page.locator(".el-message--error").filter({ hasText: (await failed.json()).msg }).waitFor();
  assert.equal(await page.locator(".travel-success").count(), 0);
  if (!baseline) await screenshot(page, "payment-error");
  await back(page, "/orders");

  await openOrder(page, toCancel);
  page.once("dialog", dialog => dialog.dismiss());
  await button(page, "取消订单").click();
  assert.ok(!requests.some(item => item.verb === "POST" && item.route.endsWith("/cancel")));
  page.once("dialog", dialog => dialog.accept());
  response = wait(page, "/orders/" + toCancel.id + "/cancel", "POST");
  const afterCancel = wait(page, "/orders/" + toCancel.id);
  await button(page, "取消订单").click();
  assert.equal((await response).status(), 200);
  assert.equal((await (await afterCancel).json()).data.status, "CANCELLED");
  await enabled(page);
  await back(page, "/orders");

  await openOrder(page, original);
  await page.locator(".el-message--error").waitFor({ state: "hidden" });
  await screenshot(page, "payment-pending");
  if (!baseline) {
    assert.ok((await page.locator(".travel-people").innerText()).includes("139****0001"));
    assert.ok(!(await page.locator(".travel-people").innerText()).includes("13900000001"));
  }
  let continuePay;
  const gate = new Promise(resolve => { continuePay = resolve; });
  await page.route("**/api/orders/*/pay", async route => {
    await gate;
    await route.continue();
  }, { times: 1 });
  page.once("dialog", dialog => dialog.accept());
  if (!baseline) await page.evaluate(() => {
    window.paymentEffects = new Set();
    document.addEventListener("animationstart", event => {
      if (event.target.closest(".travel-success")) window.paymentEffects.add(event.animationName);
    });
  });
  response = wait(page, "/orders/" + original.id + "/pay", "POST");
  await button(page, "模拟支付").click();
  try {
    await page.waitForSelector("main > fieldset[disabled]");
    assert.equal(await page.locator(".travel-success").count(), 0);
    if (!baseline) assert.equal(await button(page, "模拟支付").getAttribute("aria-busy"), "true");
    await button(page, "模拟支付").evaluate(element => element.click());
  } finally { continuePay(); }
  const paid = (await (await response).json()).data;
  assert.equal(paid.status, "PAID");
  assert.ok(paid.paidAt);
  await button(page, "改签").waitFor();
  await enabled(page);
  if (!baseline) await page.getByText("支付成功", { exact: true }).waitFor();
  await screenshot(page, "payment-success", true);
  if (!baseline) assert.ok(await page.evaluate(() =>
    ["travel-check", "travel-halo", "travel-ticket-reveal"].every(name => window.paymentEffects.has(name))));
  assert.equal(requests.filter(item => item.verb === "POST" && item.route.endsWith("/pay")).length, 2);

  await goList(page, "/tickets", "我的船票");
  const ticketNumber = paid.tickets[0].ticketNo;
  response = wait(page, "/tickets/" + ticketNumber);
  await page.locator("article").filter({ hasText: ticketNumber }).getByRole("button", { name: "详情" }).click();
  const ticket = (await (await response).json()).data;
  assert.equal(ticket.travelStatus, "WAITING_CHECK_IN");
  await enabled(page);
  await screenshot(page, "ticket-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await screenshot(page, "ticket-mobile", true);
  response = wait(page, "/tickets/" + ticketNumber + "/print");
  const printable = page.context().waitForEvent("page");
  await button(page, "打开打印版").click();
  assert.equal((await response).status(), 200);
  const printPage = await printable;
  await printPage.getByText("二维码占位").first().waitFor();
  await printPage.close();
  await page.bringToFront();
  await enabled(page);
  if (!baseline) {
    await page.emulateMedia({ media: "print" });
    assert.equal(await button(page, "打开打印版").isVisible(), false);
    assert.equal(await page.locator(".ocean-scene").isVisible(), false);
    await page.emulateMedia({ media: "screen" });
  }
  await page.setViewportSize({ width: 1440, height: 960 });

  await goList(page, "/orders", "我的订单");
  await openOrder(page, original);
  const nextSailings = wait(page, "/sailings");
  await button(page, "改签").click();
  await nextSailings;
  await enabled(page);
  const next = await findSailing(page, alternative.id);
  const seat = next.seats.find(item => item.status === "AVAILABLE");
  assert.ok(seat);
  const selection = baseline ? page.locator(".seats button").nth(next.seats.findIndex(item => item.id === seat.id))
    : page.locator(`.seats [data-seat-id="${seat.id}"]`);
  await selection.click();
  await enabled(page);
  if (!baseline) {
    const comparison = await page.locator(".travel-exchange").innerText();
    assert.match(comparison, /原座位/);
    assert.match(comparison, /新座位/);
    await screenshot(page, "exchange", true);
  }
  response = wait(page, "/orders/" + original.id + "/exchange", "POST");
  await submitGlass(page, "确认改签", page.getByRole("button", { name: /^确认改签/ }));
  const exchanged = await response;
  assert.equal(exchanged.status(), 200);
  assert.deepEqual(exchanged.request().postDataJSON(), { sailingId: alternative.id, seatIds: [seat.id] });
  const replacement = (await exchanged.json()).data;
  assert.equal(Number(replacement.fareDifference), Number(next.fare) - Number(original.totalAmount));
  assert.equal((await api(page, "/orders/" + original.id)).status, "EXCHANGED");
  await enabled(page);
  await button(page, "退票").waitFor();
  await submitGlass(page, "确认退票", button(page, "退票"), true);
  assert.ok(!requests.some(item => item.verb === "POST" && item.route.endsWith("/refund")));
  await enabled(page);
  response = wait(page, "/orders/" + replacement.id + "/refund", "POST");
  await submitGlass(page, "确认退票", button(page, "退票"));
  const refunded = await response;
  assert.equal(refunded.status(), 200);
  assert.deepEqual(refunded.request().postDataJSON(), { reason: "行程变化" });
  const refundedOrder = (await refunded.json()).data;
  assert.equal(refundedOrder.status, "REFUNDED");
  await enabled(page);
  if (!baseline) {
    const charges = await page.locator(".travel-payment").innerText();
    assert.ok(charges.includes(Number(refundedOrder.tickets[0].fee).toFixed(2)));
    assert.ok(charges.includes(Number(refundedOrder.tickets[0].refundAmount).toFixed(2)));
    assert.equal(await button(page, "改签").count(), 0);
    assert.equal(await button(page, "退票").count(), 0);
  }
  await screenshot(page, "refund-result");
  assert.deepEqual(errors, []);
  save((baseline ? "before-" : "") + "requests.json", requests);
  console.log("PASS 订单筛选、主动取消、支付 409、支付成功、打印、改签差价与真实退款 " + requests.length + " 条请求");
}

async function checkStates(page) {
  await login(page);
  const seen = { orders: [], tickets: [], emptyFilters: [] };
  await goList(page, "/orders", "我的订单");
  const labels = {
    PENDING: "待支付", PAID: "已支付", CHECKED_IN: "已检票", REFUNDED: "已退款", CANCELLED: "已取消",
    COMPLETED: "已完成", INCOMPLETE_TRAVEL: "未全部乘船", EXCHANGED: "已改签", WAITING_CHECK_IN: "待检票", EXPIRED: "已过期",
  };
  const assertOrder = async record => {
    const card = page.locator(".travel-record").filter({ hasText: record.orderNo });
    await card.locator(".ocean-badge").getByText(labels[record.status] || record.status, { exact: true }).waitFor();
    const detail = await openOrder(page, record);
    if (record.status !== "PENDING") {
      assert.equal(await button(page, "模拟支付").count(), 0);
      assert.equal(await button(page, "取消订单").count(), 0);
    }
    const editable = detail.status === "PAID" && !detail.tickets.some(item => item.status === "CHECKED_IN");
    assert.equal(await button(page, "退票").count(), Number(editable));
    assert.equal(await button(page, "改签").count(), Number(editable));
    await back(page, "/orders");
  };
  const all = await api(page, "/orders?page=1&pageSize=10");
  const exchanged = all.records.find(order => order.status === "EXCHANGED");
  if (exchanged) {
    await assertOrder(exchanged);
    seen.orders.push("EXCHANGED");
  }
  for (const key of ["PENDING", "PAID", "CHECKED_IN", "REFUNDED", "CANCELLED", "COMPLETED", "INCOMPLETE_TRAVEL"]) {
    await button(page, labels[key]).click();
    const response = wait(page, "/orders");
    await button(page, "查询").click();
    const data = (await (await response).json()).data;
    await enabled(page);
    assert.ok(data.records.every(record => record.status === key));
    if (!data.records.length) {
      seen.emptyFilters.push(key);
      continue;
    }
    await assertOrder(data.records[0]);
    seen.orders.push(key);
  }
  let ticketPage = await goList(page, "/tickets", "我的船票");
  for (let index = 0; index < 4; index++) {
    for (const row of ticketPage.records) {
      const key = row.travelStatus || row.status;
      if (seen.tickets.includes(key)) continue;
      seen.tickets.push(key);
      const response = wait(page, "/tickets/" + row.ticketNo);
      await page.locator(".travel-record").filter({ hasText: row.ticketNo }).getByRole("button", { name: "详情" }).click();
      await response;
      await enabled(page);
      const stub = page.locator(".voyage-ticket__stub");
      assert.ok((await stub.innerText()).includes(key === "REFUNDED" ? "已退票" : (labels[key] || key)));
      assert.equal(await stub.locator(".voyage-ticket__stamp").count(), key === "CHECKED_IN" ? 1 : 0);
      if (key === "CHECKED_IN" || key === "EXPIRED") await screenshot(page, "ticket-state-" + key.toLowerCase());
      await back(page, "/tickets");
    }
    if (await button(page, "下一页").isDisabled()) break;
    const response = wait(page, "/tickets");
    await button(page, "下一页").click();
    ticketPage = (await (await response).json()).data;
    await enabled(page);
  }
  save("states.json", seen);
  console.log("PASS 实际订单和船票状态", JSON.stringify(seen));
}

async function checkFeeRefund(page) {
  const sailings = await login(page);
  const sailing = sailings.find(item => {
    const remaining = Date.parse(item.departureAt + "+08:00") - Date.now();
    return remaining > 10 * 60_000 && remaining < 2 * 60 * 60_000;
  });
  if (!sailing) {
    console.log("SKIP 练习库无两小时内可售班次");
    return;
  }
  const order = await setupOrder(page, sailing, "0410");
  await api(page, "/orders/" + order.id + "/pay", "POST");
  await goList(page, "/orders", "我的订单");
  await openOrder(page, order);
  await page.getByLabel("退票原因", { exact: true }).selectOption("其他");
  const refused = page.waitForEvent("dialog").then(dialog => dialog.dismiss());
  await button(page, "退票").click();
  await refused;
  await enabled(page);
  assert.equal(await page.getByRole("dialog", { name: "确认退票" }).isVisible(), false);
  const reason = "实测自定义退票原因";
  const prompted = page.waitForEvent("dialog").then(dialog => dialog.accept(reason));
  await button(page, "退票").click();
  await prompted;
  const dialog = page.getByRole("dialog", { name: "确认退票" });
  await dialog.getByText(reason, { exact: true }).waitFor();
  const response = wait(page, "/orders/" + order.id + "/refund", "POST");
  await button(dialog, "确认").click();
  const result = await response;
  assert.equal(result.status(), 200);
  assert.deepEqual(result.request().postDataJSON(), { reason });
  const refunded = (await result.json()).data.tickets[0];
  assert.ok(Number(refunded.fee) > 0);
  await enabled(page);
  const shown = await page.locator(".travel-payment").innerText();
  assert.ok(shown.includes(Number(refunded.fee).toFixed(2)));
  assert.ok(shown.includes(Number(refunded.refundAmount).toFixed(2)));
  await screenshot(page, "refund-with-fee");
  save("refund-fee.json", { backendFee: refunded.fee, backendRefund: refunded.refundAmount, customReasonAccepted: true });
  console.log("PASS 自定义原因、两小时内真实手续费及实际退款回显");
}

async function checkTravelStates(page, browser) {
  await login(page);
  const admin = await browser.newPage();
  admin.setDefaultTimeout(12000);
  const created = {};
  try {
    await admin.goto(base);
    await admin.getByLabel("用户名", { exact: true }).fill("ferry_admin");
    await admin.getByLabel("密码", { exact: true }).fill(process.env.FERRY_ADMIN_PASSWORD);
    const auth = wait(admin, "/auth/me");
    await button(admin, "登录").click();
    await auth;
    const tag = Date.now().toString(36);
    created.route = await api(admin, "/admin/routes", "POST", {
      name: "票态验收航线" + tag, originPort: "验收甲港", destinationPort: "验收乙港", durationMinutes: 1,
    });
    created.vessel = await api(admin, "/admin/vessels", "POST", {
      name: "票态验收船" + tag, vesselType: "STANDARD", capacity: 4,
    });
    const departing = Date.now() + 50_000;
    created.sailing = await api(admin, "/admin/sailings", "POST", {
      routeId: created.route, vesselId: created.vessel, fare: 60,
      departureAt: new Date(departing + 8 * 3600_000).toISOString().slice(0, 19),
    });
    await api(admin, "/admin/sailings/" + created.sailing + "/publish", "POST");
    const sailing = await api(page, "/sailings/" + created.sailing);
    const single = await setupOrder(page, sailing, "0411");
    const makeTwo = async () => {
      const seatIds = sailing.seats.slice(1, 3).map(item => item.id);
      await api(page, "/sailings/" + created.sailing + "/hold", "PUT", { seatIds });
      return api(page, "/orders", "POST", { sailingId: created.sailing, passengers: seatIds.map((seatId, index) => ({
        seatId, passengerName: "票态虚构乘客", identityNo: "00000020000101042" + index, mobile: "13900000001",
      })) });
    };
    const partial = await makeTwo();
    for (const order of [single, partial]) {
      await api(page, "/orders/" + order.id + "/pay", "POST");
      await api(admin, "/check-ins", "POST", { sailingId: created.sailing, ticketNo: order.tickets[0].ticketNo });
    }
    await goList(page, "/orders", "我的订单");
    const checked = await openOrder(page, single);
    assert.equal(checked.status, "CHECKED_IN");
    assert.equal(await button(page, "退票").count(), 0);
    assert.equal(await button(page, "改签").count(), 0);
    await page.locator(".travel-payment .ocean-badge").getByText("已检票", { exact: true }).waitFor();
    console.log("PASS 真实全员检票状态，等待班次出发与到港");
    // The proof follows real wall clock and uses the backend's existing scheduled state transitions.
    const ticketNo = partial.tickets[1].ticketNo;
    const travelStatus = async () => (await api(page, "/tickets/" + ticketNo)).travelStatus;
    const afterDeparture = Math.max(0, departing - Date.now() + 1100);
    await new Promise(resolve => setTimeout(resolve, afterDeparture));
    assert.equal(await travelStatus(), "EXPIRED");
    await goList(page, "/tickets", "我的船票");
    const card = page.locator(".travel-record").filter({ hasText: ticketNo });
    for (let index = 0; index < 5 && !(await card.count()); index++) {
      if (await button(page, "下一页").isDisabled()) break;
      const nextPage = wait(page, "/tickets");
      await button(page, "下一页").click();
      await nextPage;
      await enabled(page);
    }
    const response = wait(page, "/tickets/" + ticketNo);
    await card.getByRole("button", { name: "详情" }).click();
    await response;
    await page.locator(".voyage-ticket__stub").getByText("已过期", { exact: true }).waitFor();
    assert.equal(await page.locator(".voyage-ticket__stamp").count(), 0);
    await screenshot(page, "ticket-state-expired");
    const finalUntil = departing + 80_000;
    let order = await api(page, "/orders/" + partial.id);
    while (order.status !== "INCOMPLETE_TRAVEL" && Date.now() < finalUntil) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      order = await api(page, "/orders/" + partial.id);
    }
    assert.equal(order.status, "INCOMPLETE_TRAVEL");
    await goList(page, "/orders", "我的订单");
    await openOrder(page, partial);
    await page.locator(".travel-payment .ocean-badge").getByText("未全部乘船", { exact: true }).waitFor();
    assert.equal(await button(page, "模拟支付").count(), 0);
    assert.equal(await button(page, "退票").count(), 0);
    assert.equal(await button(page, "改签").count(), 0);
    await screenshot(page, "order-incomplete-travel");
    await api(admin, "/admin/sailings/" + created.sailing, "DELETE");
    await api(admin, "/admin/routes/" + created.route, "DELETE");
    await api(admin, "/admin/vessels/" + created.vessel, "DELETE");
    save("travel-states.json", { checkedInOrder: true, expiredTicket: true, incompleteTravelOrder: true, sailingArchived: true });
    console.log("PASS 真实已检票、未检票过期、未全部乘船及练习班次归档");
  } finally { await admin.close(); }
}

async function checkOrderInputs(page) {
  await login(page);
  const list = await goList(page, "/orders", "我的订单");
  assert.ok(list.total > 10);
  const initialOrder = await page.locator(".travel-record__number").allTextContents();
  assert.deepEqual(initialOrder.map(entry => entry.replace("订单号 ", "")), list.records.map(order => order.orderNo));
  const onward = wait(page, "/orders");
  await button(page, "下一页").click();
  assert.equal(new URL((await onward).url()).searchParams.get("page"), "2");
  await enabled(page);
  const returning = wait(page, "/orders");
  await button(page, "上一页").click();
  assert.equal(new URL((await returning).url()).searchParams.get("page"), "1");
  await enabled(page);
  const test = await openOrder(page, list.records[0]);
  await back(page, "/orders");
  await page.getByPlaceholder("乘客姓名", { exact: true }).fill(test.tickets[0].passengerName);
  await page.getByPlaceholder("班次编号", { exact: true }).fill(String(test.sailingId));
  await page.getByLabel("订单日期", { exact: true }).fill(test.createdAt.slice(0, 10));
  const filtered = wait(page, "/orders");
  await button(page, "查询").click();
  const response = await filtered;
  assert.deepEqual(Object.fromEntries(new URL(response.url()).searchParams), {
    page: "1", pageSize: "10", passengerName: test.tickets[0].passengerName,
    sailingId: String(test.sailingId), date: test.createdAt.slice(0, 10),
  });
  const data = (await response.json()).data;
  assert.ok(data.records.some(order => order.id === test.id));
  await enabled(page);
  await page.getByPlaceholder("乘客姓名", { exact: true }).fill("");
  const unmasked = wait(page, "/orders");
  await button(page, "查询").click();
  await unmasked;
  await enabled(page);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await screenshot(page, "orders-mobile");
  await openOrder(page, test);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await screenshot(page, "order-mobile", true);
  console.log("PASS 三项筛选原参数、排序、翻页及移动端订单布局");
}

async function checkClerkAccess(page, browser) {
  await login(page);
  const mine = await goList(page, "/orders", "我的订单");
  const clerk = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  clerk.setDefaultTimeout(12000);
  try {
    await login(clerk, process.env.OCEAN_TEST_CLERK, process.env.OCEAN_TEST_PASSWORD);
    const windowOrders = await goList(clerk, "/orders", "窗口订单");
    assert.equal(await clerk.getByRole("navigation", { name: "主要导航" }).getByRole("button", { name: "我的船票", exact: true }).count(), 0);
    await api(clerk, "/orders/" + mine.records[0].id, "GET", undefined, 404);
    for (const order of windowOrders.records.slice(0, 2)) {
      const detail = await openOrder(clerk, order);
      for (const name of ["模拟支付", "取消订单", "改签"]) assert.equal(await button(clerk, name).count(), 0);
      const allowRefund = detail.status === "PAID" && !detail.tickets.some(item => item.status === "CHECKED_IN");
      assert.equal(await button(clerk, "退票").count(), Number(allowRefund));
      await back(clerk, "/orders");
    }
    console.log("PASS 窗口订单操作与乘客订单归属权限");
  } finally { await clerk.close(); }
}

async function main() {
  assert.equal(process.env.OCEAN_ORDERS_ALLOW_WRITES, "1", "仅对隔离练习库开启写入");
  assert.equal(new URL(base).hostname, "127.0.0.1");
  if (output) fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(12000);
    if (expiry) await checkExpiry(page);
    else if (process.env.OCEAN_ORDERS_STATES === "1") await checkStates(page);
    else if (process.env.OCEAN_ORDERS_FEE === "1") await checkFeeRefund(page);
    else if (process.env.OCEAN_ORDERS_TRAVEL === "1") await checkTravelStates(page, browser);
    else if (process.env.OCEAN_ORDERS_INPUTS === "1") await checkOrderInputs(page);
    else if (process.env.OCEAN_ORDERS_CLERK === "1") await checkClerkAccess(page, browser);
    else await checkOrders(page);
  } finally { await browser.close(); }
}

main().catch(error => {
  console.error(error.message);
  if (error.code === "ERR_ASSERTION") console.error(error.stack?.split("\n").find(line => line.includes("orders-check.cjs:")));
  process.exitCode = 1;
});
