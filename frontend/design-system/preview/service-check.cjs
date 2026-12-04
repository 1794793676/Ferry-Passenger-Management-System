const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const output = process.env.OCEAN_SERVICE_OUTPUT;
const baseline = process.env.OCEAN_SERVICE_BASELINE === "1";
const writes = process.env.OCEAN_SERVICE_WRITE === "1";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });
const wait = (page, target, method = "GET") => page.waitForResponse(response =>
  new URL(response.url()).pathname === "/api" + target && response.request().method() === method);
const ready = page => page.waitForFunction(() => !document.querySelector("main > fieldset")?.disabled);
const sleepUntil = (page, path) => wait(page, path).then(async response => (await response.json()).data);

async function screenshot(page, file, privateMode = false) {
  if (!output) return;
  await page.evaluate(() => Promise.allSettled(
    document.getAnimations().filter(animation => animation.playState === "running" && Number.isFinite(animation.effect?.getTiming().iterations))
      .map(animation => animation.finished),
  ));
  const first = "[data-account-private], [data-check-private], [data-notice-private], [data-manage-private], [data-order-private]";
  const sensitive = [first];
  if (baseline && privateMode) sensitive.push("main article", "main .panel p");
  await page.screenshot({
    path: path.join(output, (baseline ? "before-" : "") + file + ".png"), animations: "disabled",
    style: sensitive.join(", ") + " { visibility: hidden !important; }" +
      (privateMode ? " input {color: transparent !important; -webkit-text-fill-color: transparent !important; caret-color: transparent !important;} input::selection {color: transparent !important; background: transparent !important;}" : ""),
  });
}

async function login(page, role, credentials) {
  const user = credentials?.user ?? (role === "admin" ? "ferry_admin" : role === "clerk" ? process.env.OCEAN_TEST_CLERK : process.env.OCEAN_TEST_PASSENGER);
  const secret = credentials?.password ?? (role === "admin" ? process.env.FERRY_ADMIN_PASSWORD : process.env.OCEAN_TEST_PASSWORD);
  await page.goto(base);
  await field(page, "用户名").fill(user);
  await field(page, "密码").fill(secret);
  const dest = sleepUntil(page, role === "admin" ? "/admin/sailings" : "/sailings");
  await button(page, "登录").click();
  const data = await dest;
  await ready(page);
  return data;
}

async function nav(page, label, target) {
  const data = target && sleepUntil(page, target);
  await button(page.getByRole("navigation", { name: "主要导航" }), label).click();
  if (data) return data;
}

async function api(page, target, method = "GET", data, expected = 200) {
  const token = await page.evaluate(() => sessionStorage.ferry);
  const response = await page.request.fetch(base + "/api" + target, { method, data, headers: { Authorization: "Bearer " + token } });
  assert.equal(response.status(), expected, method + " " + target.replace(/\d+/g, ":id"));
  return (await response.json()).data;
}

async function openSailing(page, id) {
  const card = page.locator("article").filter({ hasText: new RegExp("班次编号 " + id + " ·") });
  for (let index = 0; index < 5 && !(await card.count()); index++) {
    const result = wait(page, "/sailings");
    await button(page, "下一页").click();
    await result;
    await ready(page);
  }
  const result = sleepUntil(page, "/sailings/" + id);
  await button(card, "查看座位").click();
  const detail = await result;
  await ready(page);
  return detail;
}

async function probe(page, id, number, expected = 200) {
  await field(page, "当前班次编号").fill(String(id));
  await field(page, "票号或订单号").fill(number);
  const traffic = [];
  const capture = response => {
    const url = new URL(response.url());
    if (url.pathname.startsWith("/api/check-ins")) traffic.push(url.pathname);
  };
  page.on("response", capture);
  const result = wait(page, number.trim() ? "/check-ins/lookup" : "/check-ins");
  await field(page, "票号或订单号").press("Enter");
  const response = await result;
  assert.equal(response.status(), expected);
  assert.equal(new URL(response.url()).searchParams.get("sailingId"), String(id));
  if (number.trim()) assert.equal(new URL(response.url()).searchParams.get("number"), number.trim());
  await ready(page);
  page.off("response", capture);
  const order = ["/api/check-ins/statistics", "/api/check-ins", ...(number.trim() ? ["/api/check-ins/lookup"] : [])];
  assert.deepEqual(traffic, order);
  return (await response.json());
}

async function readSuite(page, browser) {
  const requests = [];
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    const url = new URL(response.url());
    if (!/^\/api\/(sailings|check-ins|auth\/me|notices|staff\/reports\/me)(\/|$)/.test(url.pathname)) return;
    const params = Object.fromEntries(url.searchParams);
    if (params.number) params.number = ":redacted";
    requests.push({ path: url.pathname.replace(/\/\d+/g, "/:id"), method: response.request().method(), params, status: response.status() });
  });
  const incoming = await login(page, "clerk");
  await screenshot(page, "counter");
  const sail = incoming.records[0];
  await openSailing(page, sail.id);
  await page.locator(".seats button:enabled").first().click();
  assert.equal(await field(page, "手机号").evaluate(input => input.required), false);
  await screenshot(page, "counter-seat", true);
  await nav(page, "乘船检票");
  await probe(page, sail.id, "");
  await screenshot(page, "check-in");
  const missing = await probe(page, sail.id, "  no_ticket_ui_m10  ", 404);
  await page.locator(".el-message--error").filter({ hasText: missing.msg }).waitFor();
  if (!baseline) {
    await page.locator(".check-error").getByText(missing.msg, { exact: true }).waitFor();
    assert.equal(await page.locator(".check-success").count(), 0);
  }
  await page.locator(".el-message--error").waitFor({ state: "hidden" });
  await screenshot(page, "check-in-error", true);
  const staff = await nav(page, "我的业绩", "/staff/reports/me");
  assert.ok(staff.totals);
  await ready(page);
  await screenshot(page, "performance");
  await nav(page, "消息", "/notices");
  await screenshot(page, "notices", true);
  await nav(page, "个人中心", "/auth/me");
  await button(page, "详情").waitFor();
  const mainProfile = await page.locator("main").innerText();
  assert.match(mainProfile, /售票员/);
  if (!baseline) assert.equal(await button(page, "退出登录").count(), 1);
  await screenshot(page, "profile", true);
  assert.deepEqual(errors, []);
  if (output) fs.writeFileSync(path.join(output, (baseline ? "before-" : "") + "requests.json"), JSON.stringify(requests, null, 2) + "\n");

  if (!baseline) {
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await screenshot(page, "profile-mobile", true);
    await button(page, "打开导航").click();
    await nav(page, "乘船检票");
    await probe(page, sail.id, "");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await screenshot(page, "check-in-mobile", true);
  }
  const passenger = await browser.newPage();
  try {
    await login(passenger, "passenger");
    assert.equal(await button(passenger.getByRole("navigation", { name: "主要导航" }), "乘船检票").count(), 0);
    await api(passenger, "/check-ins/statistics?sailingId=" + sail.id, "GET", undefined, 403);
  } finally { await passenger.close(); }
  console.log("PASS 窗口选座、键盘检票查询、统计和错误、个人业绩、消息、个人中心及乘客权限");
}

async function writeSuite(page, browser) {
  await login(page, "clerk");
  const admin = await browser.newPage();
  const passenger = await browser.newPage();
  let routeId, vesselId, profileId;
  const sailings = [];
  const status = {};
  try {
    await login(admin, "admin");
    const stamp = Date.now().toString(36);
    routeId = await api(admin, "/admin/routes", "POST", { name: "窗口检票验收航线" + stamp, originPort: "验收东港", destinationPort: "验收西港", durationMinutes: 5 });
    vesselId = await api(admin, "/admin/vessels", "POST", { name: "窗口检票验收船" + stamp, vesselType: "STANDARD", capacity: 8 });
    for (const minutes of [20, 40]) {
      const departureAt = new Date(Date.now() + 8 * 3600_000 + minutes * 60_000).toISOString().slice(0, 19);
      const id = await api(admin, "/admin/sailings", "POST", { routeId, vesselId, fare: 60, departureAt });
      sailings.push(id);
      await api(admin, "/admin/sailings/" + id + "/publish", "POST");
    }
    const [sailingId, otherId] = sailings;
    const list = wait(page, "/sailings");
    await button(page, "查询").click();
    await list;
    const sailing = await openSailing(page, sailingId);
    let holds = 0;
    page.on("request", event => { if (new URL(event.url()).pathname.endsWith("/hold")) holds++; });
    const seats = sailing.seats.filter(seat => seat.status === "AVAILABLE").slice(0, 2);
    for (const seat of seats) await page.locator(`.seats [data-seat-id="${seat.id}"]`).click();
    const passengers = seats.map((seat, index) => ({
      seatId: seat.id, passengerName: "窗口验收乘客" + (index + 1), identityNo: "00000020000101999" + index,
    }));
    for (const [index, p] of passengers.entries()) {
      await field(page, "乘客姓名").nth(index).fill(p.passengerName);
      await field(page, "身份证号").nth(index).fill(p.identityNo);
    }
    const sales = wait(page, "/counter/orders", "POST");
    page.once("dialog", dialog => dialog.accept());
    await button(page, "窗口出票").click();
    const sale = await sales;
    assert.equal(sale.status(), 200);
    assert.deepEqual(sale.request().postDataJSON(), { sailingId, passengers });
    assert.equal(holds, 0);
    const order = (await sale.json()).data;
    assert.equal(order.status, "PAID");
    assert.equal(Number(order.totalAmount), 120);
    const ticket = order.tickets[0];
    const other = order.tickets[1];
    status.windowSale = { paid: true, held: false, optionalPhoneOmitted: true };
    await ready(page);

    await nav(page, "乘船检票");
    const found = (await probe(page, sailingId, "  " + order.orderNo + "  ")).data;
    assert.equal(found.length, 2);
    const candidate = item => page.locator(".check-results li").filter({ hasText: item.ticketNo });
    await screenshot(page, "check-in-eligible", true);
    const postponed = page.waitForEvent("dialog").then(dialog => dialog.dismiss());
    await button(candidate(ticket), "确认检票").click();
    await postponed;
    await ready(page);
    assert.equal(await page.locator(".check-success").count(), 0);
    const accepted = wait(page, "/check-ins", "POST");
    const after = wait(page, "/check-ins/lookup");
    await page.evaluate(() => {
      window.checkInEffects = new Set();
      document.addEventListener("animationstart", event => {
        if (event.target.closest(".check-success")) window.checkInEffects.add(event.animationName);
      });
    });
    const pendingResponse = [];
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route("**/api/check-ins", async route => {
      pendingResponse.push(route.request().method());
      await gate;
      await route.continue();
    }, { times: 1 });
    page.once("dialog", dialog => dialog.accept());
    await button(candidate(ticket), "确认检票").click();
    try {
      await button(candidate(ticket), "确认检票").locator(".ocean-spinner").waitFor();
      assert.equal(await page.locator(".check-success").count(), 0);
      await button(candidate(ticket), "确认检票").evaluate(el => el.click());
    } finally { release(); }
    const decision = await accepted;
    assert.equal(decision.status(), 200);
    assert.deepEqual(decision.request().postDataJSON(), { sailingId, ticketNo: ticket.ticketNo });
    assert.deepEqual(pendingResponse, ["POST"]);
    await after;
    await page.locator(".check-success").getByText("检票成功", { exact: true }).waitFor();
    await ready(page);
    assert.equal(await button(candidate(ticket), "确认检票").isDisabled(), true);
    assert.match(await candidate(ticket).innerText(), /已检票/);
    assert.equal(await page.locator(".check-counts dd").nth(1).textContent(), "1");
    await page.waitForFunction(() => document.activeElement?.classList.contains("check-ticket-input"));
    await screenshot(page, "check-in-success", true);
    assert.ok(await page.evaluate(() => ["check-rise", "check-draw", "check-glow"].every(name => window.checkInEffects.has(name))));
    status.checkInConfirmed = true;

    // The clerk still has an eligible candidate on screen while a second operator confirms it.
    await api(admin, "/check-ins", "POST", { sailingId, ticketNo: other.ticketNo });
    const rejected = wait(page, "/check-ins", "POST");
    page.once("dialog", dialog => dialog.accept());
    await button(candidate(other), "确认检票").click();
    const conflict = await rejected;
    assert.equal(conflict.status(), 409);
    const conflictText = (await conflict.json()).msg;
    await page.locator(".check-error").getByText(conflictText, { exact: true }).waitFor();
    assert.equal(await page.locator(".check-success").count(), 0);
    assert.match(conflictText, /已检票/);
    status.concurrentCheckConflict = 409;
    await probe(page, otherId, ticket.ticketNo);
    assert.match(await candidate(ticket).innerText(), /船票不属于当前班次/);
    assert.equal(await button(candidate(ticket), "确认检票").isDisabled(), true);

    await login(passenger, "passenger");
    const unpaidSeat = sailing.seats.find(seat => !seats.some(selected => selected.id === seat.id));
    await api(passenger, "/sailings/" + sailingId + "/hold", "PUT", { seatIds: [unpaidSeat.id] });
    const unpaid = await api(passenger, "/orders", "POST", {
      sailingId, passengers: [{ seatId: unpaidSeat.id, passengerName: "待支付验收乘客", identityNo: "000000200001018880", mobile: "13900000001" }],
    });
    const unpaidTicket = unpaid.tickets[0];
    await probe(page, sailingId, unpaidTicket.ticketNo);
    assert.match(await candidate(unpaidTicket).innerText(), /未支付/);
    assert.equal(await button(candidate(unpaidTicket), "确认检票").isDisabled(), true);
    status.unpaidRejected = true;
    const existing = await api(passenger, "/tickets?pageSize=50&page=1");
    const late = existing.records.find(item => item.travelStatus === "EXPIRED");
    if (late) {
      await probe(page, late.sailingId, late.ticketNo);
      assert.match(await candidate(late).innerText(), /已过期/);
      assert.equal(await button(candidate(late), "确认检票").isDisabled(), true);
      status.expiredRejected = true;
    }

    await api(admin, "/admin/sailings/" + sailingId + "/cancel", "POST");
    const refunded = (await probe(page, sailingId, ticket.ticketNo)).data;
    assert.ok(refunded[0].reason.includes("退票"));
    assert.equal(await button(candidate(ticket), "确认检票").isDisabled(), true);
    status.wrongAndRefundedTickets = true;
    const notifications = await nav(page, "消息", "/notices");
    const noticeIndex = notifications.records.findIndex(item => item.message.includes(sailing.sailingNo) && !item.readAt);
    const newNotice = notifications.records[noticeIndex];
    assert.ok(newNotice && !newNotice.readAt);
    const notice = page.locator(".notice-card").nth(noticeIndex);
    await notice.getByText(newNotice.message, { exact: true }).waitFor();
    await screenshot(page, "notice-unread", true);
    const [readResponse] = await Promise.all([
      wait(page, "/notices/" + newNotice.id + "/read", "PUT"),
      button(notice, "标记已读").click(),
    ]);
    assert.equal(readResponse.status(), 200);
    assert.equal(readResponse.request().postData(), null);
    await notice.locator(".ocean-badge").getByText("已读", { exact: true }).waitFor();
    await screenshot(page, "notice-read", true);

    await nav(page, "个人中心", "/auth/me");
    await button(page, "编辑").click();
    await field(page, "姓名").waitFor();
    await field(page, "手机号").waitFor();
    await button(page, "← 返回").click();
    await button(page, "修改密码").click();
    await field(page, "原密码").waitFor();
    await field(page, "新密码").waitFor();
    await button(page, "← 返回").click();
    const signedOut = wait(page, "/auth/logout", "POST");
    await button(page, "退出登录").click();
    assert.equal((await signedOut).status(), 200);

    const lookup = wait(page, "/notices/ticket-lookup", "POST");
    await page.getByText("窗口乘客查询停航退款", { exact: true }).click();
    await field(page, "船票编号").fill(ticket.ticketNo);
    await field(page, "乘客身份证号").fill(passengers[0].identityNo);
    await button(page, "查询退款").click();
    const publicResponse = await lookup;
    assert.equal(publicResponse.status(), 200);
    const refund = (await publicResponse.json()).data;
    assert.equal(Number(refund.refundAmount), 60);
    await page.getByText(/退款 ¥60/).waitFor();
    assert.equal(await field(page, "乘客身份证号").inputValue(), "");
    await screenshot(page, "public-refund", true);
    status.noticeAndRefund = { markedRead: true, signedOut: true, publicRefund: Number(refund.refundAmount) };

    const temporary = { user: "profile" + stamp, password: "Profile!" + stamp };
    profileId = await api(admin, "/admin/users", "POST", {
      username: temporary.user, password: temporary.password, role: "CLERK", realName: "资料验收员",
      mobile: "13900000001", identityNo: "000000200001018881",
    });
    await login(page, "clerk", temporary);
    await nav(page, "个人中心", "/auth/me");
    await button(page, "编辑").click();
    await field(page, "姓名").fill("更新资料验收员");
    await field(page, "手机号").fill("13900000002");
    const profileUpdated = wait(page, "/auth/me", "PUT");
    await button(page, "保存").click();
    const profileResult = await profileUpdated;
    assert.equal(profileResult.status(), 200);
    assert.deepEqual(profileResult.request().postDataJSON(), { realName: "更新资料验收员", mobile: "13900000002" });
    await page.locator(".profile-identity").getByText("139****0002", { exact: true }).waitFor();
    await button(page, "修改密码").click();
    const newSecret = "Updated!" + stamp;
    await field(page, "原密码").fill(temporary.password);
    await field(page, "新密码").fill(newSecret);
    const changed = wait(page, "/auth/me/password", "PUT");
    const revoked = wait(page, "/auth/me");
    await button(page, "保存").click();
    assert.equal((await changed).status(), 200);
    assert.equal((await revoked).status(), 401);
    await button(page, "登录").waitFor();
    await login(page, "clerk", { ...temporary, password: newSecret });
    status.profileSavedAndNewPasswordVerified = true;
    console.log("PASS 窗口实际出票、后端确认检票、重复冲突、非本班与退票、通知已读、个人中心退出与公开退票查询");
  } finally {
    const results = [];
    const cleanup = async (endpoint, method) => {
      try { await api(admin, endpoint, method); results.push(true); }
      catch { results.push(false); }
    };
    for (const id of sailings) {
      await cleanup("/admin/sailings/" + id + "/cancel", "POST");
      await cleanup("/admin/sailings/" + id, "DELETE");
    }
    if (routeId) await cleanup("/admin/routes/" + routeId, "DELETE");
    if (vesselId) await cleanup("/admin/vessels/" + vesselId, "DELETE");
    if (profileId) await cleanup("/admin/users/" + profileId, "DELETE");
    status.fixturesArchivedOrDeleted = results.length > 0 && results.every(Boolean);
    await admin.close();
    await passenger.close();
  }
  if (output) fs.writeFileSync(path.join(output, "write-evidence.json"), JSON.stringify(status, null, 2) + "\n");
  assert.equal(status.fixturesArchivedOrDeleted, true);
}

async function main() {
  if (output) fs.mkdirSync(output, { recursive: true });
  if (writes) assert.equal(new URL(base).hostname, "127.0.0.1");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(12000);
    if (writes) await writeSuite(page, browser);
    else await readSuite(page, browser);
  } finally { await browser.close(); }
}

main().catch(error => {
  console.error(error.message);
  if (error.code === "ERR_ASSERTION") console.error(error.stack.split("\n").find(line => line.includes("service-check.cjs:")));
  process.exitCode = 1;
});
