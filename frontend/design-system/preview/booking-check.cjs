const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { chromium } = require("playwright-core");

const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const output = process.env.OCEAN_BOOKING_OUTPUT;
const baseline = process.env.OCEAN_BOOKING_BASELINE === "1";
const expiry = process.env.OCEAN_BOOKING_EXPIRY === "1";
const passenger = process.env.OCEAN_TEST_PASSENGER;
const password = process.env.OCEAN_TEST_PASSWORD;
const viewport = { width: 1440, height: 960 };
const button = (page, name) => page.getByRole("button", { name, exact: true });
const pathname = response => new URL(response.url()).pathname;
const wait = (page, target, method = "GET") => page.waitForResponse(response =>
  pathname(response) === "/api" + target && response.request().method() === method);
const enabled = page => page.waitForFunction(() => !document.querySelector("main > fieldset")?.disabled);
const holdPath = id => "/sailings/" + id + "/hold";

async function screenshot(page, name) {
  if (!output) return;
  await page.evaluate(() => Promise.allSettled(
    document.querySelector("main").getAnimations({ subtree: true })
      .filter(animation => Number.isFinite(animation.effect?.getTiming().iterations)).map(animation => animation.finished),
  ));
  await page.screenshot({
    path: path.join(output, name + ".png"),
    mask: [page.locator("[data-account-private]")],
    maskColor: "#d4edf7",
    fullPage: name.endsWith("booking-selected"),
  });
}

async function login(page, username, secret, index) {
  await page.goto(base);
  await page.getByLabel("用户名", { exact: true }).fill(username);
  await page.getByLabel("密码", { exact: true }).fill(secret);
  const response = wait(page, "/sailings");
  await button(page, "登录").click();
  const list = (await (await response).json()).data.records;
  assert.ok(list[index], "练习库缺少可售班次");
  await enabled(page);
  return list[index];
}

async function open(page, id) {
  const response = wait(page, "/sailings/" + id);
  await page.locator("article").filter({ hasText: new RegExp("班次编号 " + id + " ·") })
    .getByRole("button", { name: "查看座位", exact: true }).click();
  const detail = (await (await response).json()).data;
  await page.locator(".seats button").first().waitFor();
  await enabled(page);
  return detail;
}

function seatButton(page, detail, target) {
  if (!baseline) return page.locator(`.seats [data-seat-id="${target.id}"]`);
  return page.locator(".seats button").nth(detail.seats.findIndex(seat => seat.id === target.id));
}

async function toggle(page, detail, seat, seatIds, status = 200) {
  const held = wait(page, holdPath(detail.id), "PUT");
  await seatButton(page, detail, seat).click();
  const response = await held;
  assert.equal(response.status(), status);
  assert.deepEqual(response.request().postDataJSON(), { seatIds });
  await enabled(page);
  return (await response.json()).data;
}

async function releaseToList(page, detail, expected) {
  const released = expected && wait(page, holdPath(detail.id), "PUT");
  const list = wait(page, "/sailings");
  await button(page, "← 返回列表").click();
  if (released) {
    const response = await released;
    assert.equal(response.status(), 200);
    assert.deepEqual(response.request().postDataJSON(), { seatIds: [] });
  }
  await list;
}

async function practiceRequest(page, target, method = "GET", data, expected = 200, authenticated = true) {
  const token = authenticated && await page.evaluate(() => sessionStorage.ferry);
  const response = await page.request.fetch(base + "/api" + target, {
    method, data, headers: token ? { Authorization: "Bearer " + token } : undefined,
  });
  assert.equal(response.status(), expected, method + " " + target.replace(/\d+/g, ":id"));
  return (await response.json()).data;
}

async function checkExpiry(page) {
  const row = await login(page, passenger, password, 1);
  const detail = await open(page, row.id);
  const seat = detail.seats.find(seat => seat.status === "AVAILABLE");
  assert.ok(seat);
  const result = await toggle(page, detail, seat, [seat.id]);
  const deadline = Date.parse(result.expiresAt + (result.expiresAt.endsWith("Z") ? "" : "+08:00"));
  const ttl = (deadline - Date.now()) / 1000;
  assert.ok(ttl >= 290 && ttl <= 302);
  console.log("真实 5 分钟锁座已开始");
  await page.locator('[data-booking-clock="warning"]').waitFor({ timeout: 260_000 });
  await screenshot(page, "expiry-warning");
  await page.locator('[data-booking-clock="critical"]').waitFor({ timeout: 60_000 });
  await screenshot(page, "expiry-critical");
  await page.getByText("00:00", { exact: true }).waitFor({ timeout: 23_000 });
  await screenshot(page, "expired");
  const fresh = await practiceRequest(page, "/sailings/" + detail.id);
  assert.equal(fresh.seats.find(item => item.id === seat.id).status, "AVAILABLE");
  // The original submit path renews an expired hold before posting. Verify it with real responses.
  await fill(page);
  page.once("dialog", dialog => dialog.accept());
  const renewed = wait(page, holdPath(detail.id), "PUT");
  const created = wait(page, "/orders", "POST");
  await button(page, "提交订单").click();
  assert.deepEqual((await renewed).request().postDataJSON(), { seatIds: [seat.id] });
  const response = await created;
  assert.equal(response.status(), 200);
  const order = (await response.json()).data;
  await practiceRequest(page, "/orders/" + order.id + "/cancel", "POST");
  if (output) fs.writeFileSync(path.join(output, "expiry.json"), JSON.stringify({ observedInitialSeconds: Math.round(ttl), warning: true, critical: true, timeout: true, availableAfterExpiry: true, renewedBeforeOrder: true, pendingOrderCancelled: true }, null, 2) + "\n");
  console.log("PASS 真实 5 分钟到期、警戒样式、库存释放、提交前重新锁座及取消测试待支付订单");
}

async function checkCounter(page) {
  const row = await login(page, process.env.OCEAN_TEST_CLERK, password, 0);
  const list = await practiceRequest(page, "/sailings?page=1&pageSize=10");
  const recent = await Promise.all(list.records.map(record => practiceRequest(page, "/sailings/" + record.id)));
  const mixed = recent.find(sailing => sailing.seats.some(seat => seat.status === "SOLD") &&
    sailing.seats.some(seat => seat.status === "AVAILABLE"));
  const detail = await open(page, mixed?.id ?? row.id);
  if (mixed) {
    const sold = detail.seats.find(seat => seat.status === "SOLD");
    const soldButton = seatButton(page, detail, sold);
    assert.equal(await soldButton.isDisabled(), true);
    assert.equal(await soldButton.getAttribute("data-seat-tone"), "sold");
    assert.match(await soldButton.getAttribute("aria-label"), /已售/);
  }
  let writes = 0;
  page.on("request", request => {
    if (request.method() !== "GET" && request.url().includes("/api/")) writes++;
  });
  const seat = detail.seats.find(seat => seat.status === "AVAILABLE");
  await seatButton(page, detail, seat).click();
  await enabled(page);
  assert.equal(await page.locator(".booking-clock").count(), 0);
  assert.equal(await page.getByPlaceholder("手机号", { exact: true }).evaluate(el => el.required), false);
  await page.getByPlaceholder("乘客姓名", { exact: true }).fill("窗口虚构乘客");
  await page.getByPlaceholder("身份证号", { exact: true }).fill("000000200001018888");
  const confirmation = page.waitForEvent("dialog").then(dialog => dialog.dismiss());
  await button(page, "窗口出票").click();
  await confirmation;
  await releaseToList(page, detail, false);
  assert.equal(writes, 0);
  console.log("PASS 窗口原有确认流程、手机号选填，无乘客锁座请求" + (mixed ? "，已售座位禁用已验证" : ""));
}

async function checkVisual(page) {
  const row = await login(page, passenger, password, 0);
  const detail = await open(page, row.id);
  await page.getByRole("heading", { name: "购票选座", exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  await screenshot(page, "booking-desktop");
  const available = detail.seats.filter(seat => seat.status === "AVAILABLE").slice(0, 2);
  assert.equal(available.length, 2);
  await page.evaluate(() => {
    window.bookingEffects = new Set();
    document.addEventListener("transitionrun", event => {
      if (event.target.matches(".booking-passenger")) window.bookingEffects.add("passenger");
    });
    document.addEventListener("animationstart", event => {
      if (event.target.matches(".booking-total-value")) window.bookingEffects.add(event.animationName);
    });
  });
  await toggle(page, detail, available[0], [available[0].id]);
  await toggle(page, detail, available[1], available.map(seat => seat.id));
  await page.evaluate(() => window.scrollTo(0, 0));
  await screenshot(page, "booking-selected");
  assert.deepEqual(await page.evaluate(() => [...window.bookingEffects].sort()), ["ocean-open", "passenger"]);
  for (const [width, height] of [[1920, 1080], [1440, 960], [1280, 720], [820, 1180], [390, 844]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, width + "px");
  }
  await screenshot(page, "booking-mobile");
  await page.locator(".booking-cabin").evaluate(el => el.scrollIntoView({ block: "center" }));
  await screenshot(page, "booking-mobile-cabin");
  await page.locator(".booking-people").evaluate(el => el.scrollIntoView({ block: "start" }));
  await screenshot(page, "booking-mobile-passengers");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => document.documentElement.dataset.oceanMotion === "reduced");
  assert.equal(await page.locator(".booking-total-value").evaluate(el => getComputedStyle(el).animationName), "none");
  await releaseToList(page, detail, true);
  console.log("PASS 进选座回到顶部、五种视口、减少动画及最终截图");
}

async function fill(page, mobile = "13900000001") {
  const names = page.getByPlaceholder("乘客姓名", { exact: true });
  const identities = page.getByPlaceholder("身份证号", { exact: true });
  const phones = page.getByPlaceholder("手机号", { exact: true });
  for (let index = 0; index < await names.count(); index++) {
    await names.nth(index).fill(index ? "第二位虚构乘客" : "第一位虚构乘客");
    await identities.nth(index).fill("00000020000101000" + index);
    await phones.nth(index).fill(mobile);
  }
}

async function checkBooking(page, browser) {
  const traffic = [];
  const errors = [];
  const prefix = baseline ? "before-" : "";
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && !/Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  const row = await login(page, passenger, password, 0);
  page.on("response", response => {
    const route = pathname(response);
    if (!/^\/api\/(sailings|orders)(\/|$)/.test(route)) return;
    const request = response.request();
    traffic.push({
      method: request.method(),
      path: route.replace(/\/\d+/g, "/:id"),
      queryKeys: [...new URL(response.url()).searchParams.keys()],
      status: response.status(),
      bodyKeys: Object.keys(request.postDataJSON() ?? {}).sort(),
    });
  });
  let detail = await open(page, row.id);
  let available = detail.seats.filter(item => item.status === "AVAILABLE");
  assert.ok(available.length >= 6, "需要至少六个可用练习座位");
  if (!baseline) {
    assert.deepEqual(await page.locator(".seats button").evaluateAll(items => items.map(el => Number(el.dataset.seatId))), detail.seats.map(seat => seat.id));
    assert.match(await page.locator(".booking-steps [aria-current=step]").innerText(), /^1\s*选择座位$/);
    for (const seat of detail.seats.filter(seat => seat.status !== "AVAILABLE")) {
      assert.equal(await seatButton(page, detail, seat).isDisabled(), true);
    }
  }
  await screenshot(page, prefix + "booking-desktop");
  const chosen = [];
  let resume;
  const ready = new Promise(resolve => { resume = resolve; });
  await page.route("**/api/sailings/*/hold", async route => {
    await ready;
    await route.continue();
  }, { times: 1 });
  const firstSelection = wait(page, holdPath(detail.id), "PUT");
  let sent = 0;
  const capture = request => { if (new URL(request.url()).pathname.endsWith("/hold")) sent++; };
  page.on("request", capture);
  const firstSeat = seatButton(page, detail, available[0]);
  try {
    await firstSeat.click();
    await page.waitForSelector("main > fieldset[disabled]");
    await firstSeat.evaluate(el => el.click());
    if (!baseline) {
      assert.equal(await firstSeat.getAttribute("aria-busy"), "true");
      assert.equal(await firstSeat.getAttribute("aria-pressed"), "false");
      assert.equal(await page.getByPlaceholder("乘客姓名", { exact: true }).count(), 0);
    }
  } finally { resume(); }
  const initial = await firstSelection;
  assert.equal(initial.status(), 200);
  assert.deepEqual(initial.request().postDataJSON(), { seatIds: [available[0].id] });
  await enabled(page);
  assert.equal(sent, 1);
  page.off("request", capture);
  chosen.push(available[0].id);
  if (!baseline) assert.equal(await firstSeat.getAttribute("aria-pressed"), "true");

  chosen.push(available[1].id);
  await toggle(page, detail, available[1], chosen);
  await page.evaluate(() => window.scrollTo(0, 0));
  await screenshot(page, prefix + "booking-selected");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await screenshot(page, prefix + "booking-mobile");
  if (!baseline) {
    await page.locator(".booking-cabin").evaluate(el => el.scrollIntoView({ block: "center" }));
    await screenshot(page, "booking-mobile-cabin");
    await page.locator(".booking-people").evaluate(el => el.scrollIntoView({ block: "start" }));
    await screenshot(page, "booking-mobile-passengers");
    const sum = await page.locator(".booking-totals__sum dd").innerText();
    assert.equal(sum, "¥ " + (2 * detail.fare).toFixed(2));
  }
  await page.setViewportSize(viewport);
  await fill(page);
  chosen.shift();
  await toggle(page, detail, available[0], chosen);
  await page.waitForFunction(() => document.querySelectorAll('input[placeholder="乘客姓名"]').length === 1);
  assert.equal(await page.getByPlaceholder("乘客姓名", { exact: true }).inputValue(), "第二位虚构乘客");
  for (const seat of available.slice(2, 6)) {
    chosen.push(seat.id);
    await toggle(page, detail, seat, chosen);
  }
  const count = traffic.length;
  await seatButton(page, detail, available[0]).click();
  await page.getByText("每单最多选择五张票", { exact: true }).waitFor();
  assert.equal(traffic.length, count);
  await releaseToList(page, detail, true);
  detail = await open(page, row.id);
  available = detail.seats.filter(item => item.status === "AVAILABLE");

  // Two separate sessions read the same available seat before one acquires it.
  const second = await browser.newPage({ viewport });
  second.setDefaultTimeout(12000);
  let conflictVerified = false;
  try {
    if (!baseline) {
      const tag = randomBytes(4).toString("hex");
      const username = "cabin" + tag;
      const secret = randomBytes(16).toString("hex");
      await practiceRequest(second, "/auth/register", "POST", {
        username, password: secret, realName: "选座并发验证", mobile: "13900000001", identityNo: "000000200001019999",
      }, 200, false);
      const competingRow = await login(second, username, secret, 0);
      assert.equal(competingRow.id, detail.id);
      const competing = await open(second, row.id);
      const target = available[0];
      await toggle(page, detail, target, [target.id]);
      const refreshed = wait(second, "/sailings/" + detail.id);
      const rejected = wait(second, holdPath(detail.id), "PUT");
      await seatButton(second, competing, target).click();
      const failed = await rejected;
      assert.equal(failed.status(), 409);
      const error = (await failed.json()).msg;
      await refreshed;
      await second.locator(".el-message--error").filter({ hasText: error }).waitFor();
      const locked = seatButton(second, competing, target);
      assert.equal(await locked.getAttribute("data-seat-tone"), "held");
      assert.equal(await locked.isDisabled(), true);
      assert.equal(await second.locator(".booking-passenger").count(), 0);
      await screenshot(second, "booking-conflict");
      conflictVerified = true;
      await toggle(page, detail, target, []);
    } else {
      await toggle(page, detail, available[0], [available[0].id]);
      await toggle(page, detail, available[0], []);
    }
  } finally { await second.close(); }

  const target = available[0];
  await page.route("**/api/sailings/*/hold", route => route.abort("failed"), { times: 1 });
  const networkRefresh = wait(page, "/sailings/" + detail.id);
  await seatButton(page, detail, target).click();
  await networkRefresh;
  await page.locator(".el-message--error").filter({ hasText: /fetch|网络|Network/i }).waitFor();
  await page.waitForFunction(() => !document.querySelector('input[placeholder="乘客姓名"]'));

  await toggle(page, detail, target, [target.id]);
  const submit = page.getByRole("button", { name: /^提交订单/ });
  let requests = 0;
  const postCount = request => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/orders") requests++;
  };
  page.on("request", postCount);
  await submit.click();
  assert.equal(await page.getByPlaceholder("乘客姓名", { exact: true }).evaluate(input => input.validity.valueMissing), true);
  assert.equal(requests, 0);
  await fill(page, "123");
  page.once("dialog", dialog => dialog.accept());
  const rejectedOrder = wait(page, "/orders", "POST");
  await submit.click();
  const rejected = await rejectedOrder;
  assert.equal(rejected.status(), 400);
  await page.locator(".el-message--error").filter({ hasText: (await rejected.json()).msg }).waitFor();
  assert.equal(await page.getByPlaceholder("手机号", { exact: true }).inputValue(), "123");
  await fill(page);
  page.once("dialog", dialog => dialog.dismiss());
  await submit.click();
  await enabled(page);
  assert.equal(requests, 1);

  let approve;
  const delayed = new Promise(resolve => { approve = resolve; });
  await page.route("**/api/orders", async route => {
    await delayed;
    await route.continue();
  }, { times: 1 });
  page.once("dialog", dialog => dialog.accept());
  const created = wait(page, "/orders", "POST");
  const orders = wait(page, "/orders");
  await submit.click();
  try {
    await page.waitForSelector("main > fieldset[disabled]");
    if (!baseline) assert.equal(await submit.getAttribute("aria-busy"), "true");
    await submit.evaluate(element => element.click());
  } finally { approve(); }
  const result = await created;
  assert.equal(result.status(), 200);
  const payload = result.request().postDataJSON();
  assert.equal(payload.sailingId, detail.id);
  assert.equal(payload.passengers.length, 1);
  assert.deepEqual(Object.keys(payload.passengers[0]).sort(), ["identityNo", "mobile", "passengerName", "seatId"]);
  assert.equal(payload.passengers[0].seatId, target.id);
  const order = (await result.json()).data;
  assert.equal(Number(order.totalAmount), Number(detail.fare));
  await orders;
  await page.getByRole("button", { name: "模拟支付", exact: true }).waitFor();
  assert.equal(requests, 2);
  page.once("dialog", dialog => dialog.accept());
  const cancelled = wait(page, "/orders/" + order.id + "/cancel", "POST");
  await button(page, "取消订单").click();
  assert.equal((await cancelled).status(), 200);
  await enabled(page);
  const fresh = await practiceRequest(page, "/sailings/" + detail.id);
  assert.equal(fresh.seats.find(seat => seat.id === target.id).status, "AVAILABLE");
  assert.deepEqual(errors, []);
  if (output) fs.writeFileSync(path.join(output, prefix + "booking-requests.json"), JSON.stringify(traffic, null, 2) + "\n");
  console.log("PASS 选座、取消、多座、字段归属、数量上限、网络错误、原生校验、订单驳回、真实下单及取消" +
    (conflictVerified ? "，另通过双客户端 409 竞争与状态恢复" : ""));
}

async function main() {
  assert.equal(process.env.OCEAN_BOOKING_ALLOW_WRITES, "1", "仅在隔离练习库显式开启写入");
  assert.equal(new URL(base).hostname, "127.0.0.1");
  if (output) fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(12000);
    if (expiry) await checkExpiry(page);
    else if (process.env.OCEAN_BOOKING_COUNTER === "1") await checkCounter(page);
    else if (process.env.OCEAN_BOOKING_VISUAL === "1") await checkVisual(page);
    else await checkBooking(page, browser);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error.message);
  if (error.code === "ERR_ASSERTION") console.error(error.stack?.split("\n").find(line => line.includes("booking-check.cjs:")));
  process.exitCode = 1;
});
