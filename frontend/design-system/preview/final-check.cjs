const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const output = process.env.OCEAN_FINAL_OUTPUT;
const baseline = process.env.OCEAN_FINAL_BASELINE;
const desktop = { width: 1440, height: 960 };
const mobile = { width: 390, height: 844 };
const [admin, clerk, passenger] = [process.env.OCEAN_TEST_ADMIN || "ferry_admin", process.env.OCEAN_TEST_CLERK, process.env.OCEAN_TEST_PASSENGER];
const passwords = {
  admin: process.env.FERRY_ADMIN_PASSWORD,
  clerk: process.env.OCEAN_TEST_CLERK_PASSWORD || process.env.OCEAN_TEST_PASSWORD,
  passenger: process.env.OCEAN_TEST_PASSENGER_PASSWORD || process.env.OCEAN_TEST_PASSWORD,
};
const redact = `[data-account-private], [data-order-private], [data-manage-private],
  [data-check-private], [data-notice-private] { visibility: hidden !important; }
  input, textarea { color: transparent !important; -webkit-text-fill-color: transparent !important; caret-color: transparent !important; }`;

async function check() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: desktop });
    const requests = [];
    const captures = [];
    const errors = [];
    let step = "public";
    const redactError = value => value.replace(/[\da-f]{24,}/gi, "[redacted]");
    page.on("pageerror", error => errors.push({ step, type: error.name, text: redactError(error.message) }));
    page.on("console", message => {
      if (["warning", "error"].includes(message.type())) {
        const source = message.location().url;
        errors.push({ step, type: message.type(), text: redactError(message.text()),
          source: source ? redactError(new URL(source, base).pathname) : "" });
      }
    });
    page.on("response", response => {
      const url = new URL(response.url());
      if (!url.pathname.startsWith("/api/")) return;
      requests.push({
        step, method: response.request().method(),
        path: url.pathname.replace(/^(\/api\/tickets)\/[^/]+$/, "$1/:ticketNo").replace(/\/\d+$/, "/:id"),
        queryKeys: [...url.searchParams.keys()], status: response.status(),
      });
    });
    const button = name => page.getByRole("button", { name, exact: true });
    const nav = name => page.getByRole("navigation", { name: "主要导航" }).getByRole("button", { name, exact: true });
    const wait = target => page.waitForResponse(response => new URL(response.url()).pathname === "/api" + target);
    const settle = () => page.evaluate(() => Promise.allSettled(document.getAnimations()
      .filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished)));
    async function capture(name, viewport = page.viewportSize()) {
      await page.setViewportSize(viewport);
      await settle();
      await page.evaluate(() => { window.scrollTo({ top: 0, behavior: "instant" }); });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false, name);
      if (output) await page.screenshot({ path: path.join(output, name + ".png"), animations: "disabled", style: redact });
      captures.push({ name, viewport, overflow });
    }
    async function action(name, target, click) {
      step = name;
      const pending = wait(target);
      await click();
      const response = await pending;
      assert.equal(response.status(), 200);
      await settle();
      return (await response.json()).data;
    }
    async function login(role, username, first, extras = []) {
      assert.ok(username);
      const extrasReady = extras.map(wait);
      await page.getByLabel("用户名", { exact: true }).fill(username);
      await page.getByLabel("密码", { exact: true }).fill(passwords[role]);
      const data = await action(role, first, () => button("登录").click());
      await Promise.all(extrasReady);
      await settle();
      return data;
    }
    async function logout(role) {
      await button("账号菜单").click();
      await action(role + "-logout", "/auth/logout", () => button("退出").click());
      await button("登录").waitFor();
    }
    const open = (name, entry, target) => action(name, target, () => nav(entry).click());
    await page.goto(base);
    await button("登录").waitFor();
    await capture("01-login");
    await page.setViewportSize({ width: 720, height: 480 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await button("登录").focus();
    assert.ok(await button("登录").evaluate(el => el.matches(":focus-visible")));
    await page.setViewportSize(desktop);
    await button("注册乘客账号").click();
    await capture("02-register");
    await button("返回登录").click();
    await page.getByText("窗口乘客查询停航退款", { exact: true }).click();
    await capture("03-public-refund");
    await page.getByText("窗口乘客查询停航退款", { exact: true }).click();

    const sailings = await login("passenger", passenger, "/sailings");
    await capture("04-passenger-sailings-desktop");
    await capture("04-passenger-sailings-mobile", mobile);
    const sailing = await action("05-passenger-seats-mobile", "/sailings/" + sailings.records[0].id,
      () => button("查看座位").first().click());
    await capture("05-passenger-seats-mobile");
    await capture("05-passenger-seats-desktop", desktop);
    await page.setViewportSize(mobile);
    const orders = await open("06-passenger-orders-mobile", "我的订单", "/orders");
    await capture("06-passenger-orders-mobile");
    await action("07-passenger-order-detail-mobile", "/orders/" + orders.records[0].id, () => button("详情").first().click());
    await capture("07-passenger-order-detail-mobile");
    await capture("07-passenger-order-detail-desktop", desktop);
    await page.setViewportSize(mobile);
    const tickets = await open("08-passenger-tickets-mobile", "我的船票", "/tickets");
    await capture("08-passenger-tickets-mobile");
    await action("09-passenger-ticket-detail-mobile", "/tickets/" + tickets.records[0].ticketNo, () => button("详情").first().click());
    await capture("09-passenger-ticket-detail-mobile");
    await capture("09-passenger-ticket-detail-desktop", desktop);
    await page.setViewportSize(mobile);
    await open("10-passenger-notices-mobile", "消息", "/notices");
    await capture("10-passenger-notices-mobile");
    await logout("passenger");

    await page.setViewportSize(desktop);
    await login("clerk", clerk, "/sailings");
    await capture("11-clerk-sales");
    await open("12-clerk-orders", "窗口订单", "/orders");
    await capture("12-clerk-orders");
    await nav("乘船检票").click();
    await page.getByLabel("当前班次编号").fill(String(sailing.id));
    await action("13-clerk-check-in", "/check-ins", () => page.getByLabel("票号或订单号").press("Enter"));
    await capture("13-clerk-check-in");
    await open("14-clerk-performance", "我的业绩", "/staff/reports/me");
    await capture("14-clerk-performance");
    await logout("clerk");

    await login("admin", admin, "/admin/sailings", ["/admin/routes", "/admin/vessels"]);
    await capture("15-admin-sailings");
    await page.getByLabel("归档", { exact: true }).selectOption("true");
    await action("16-admin-archived", "/admin/sailings", () => button("查询").click());
    await capture("16-admin-archived");
    const trigger = button("批量排班");
    await trigger.focus();
    await page.keyboard.press("Enter");
    const drawer = page.getByRole("dialog");
    await drawer.waitFor();
    for (let tab = 0; tab < 10; tab++) {
      await page.keyboard.press("Tab");
      assert.ok(await drawer.evaluate(dialog => dialog.contains(document.activeElement) || document.activeElement === document.body));
    }
    await capture("17-admin-batch-form");
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.textContent.trim() === "批量排班");
    for (const [file, label, target] of [
      ["18-admin-routes", "航线管理", "/admin/routes"], ["19-admin-vessels", "船舶管理", "/admin/vessels"],
      ["20-admin-users", "用户管理", "/admin/users"],
    ]) {
      await open(file, label, target);
      await capture(file);
    }
    const reportRoutes = wait("/admin/routes");
    await open("21-admin-reports", "运营报表", "/admin/reports");
    await reportRoutes;
    await capture("21-admin-reports");
    await open("22-profile", "个人中心", "/auth/me");
    await capture("22-profile");
    await open("23-admin-orders", "全部订单", "/orders");
    await capture("23-admin-orders");
    await logout("admin");
    const unauthorized = await page.request.get(base + "/api/auth/me");
    assert.equal(unauthorized.status(), 401);
    const evidence = { chromium: browser.version(), requests, captures, errors, unauthenticated: unauthorized.status() };
    if (output) fs.writeFileSync(path.join(output, "final-browser.json"), JSON.stringify(evidence, null, 2) + "\n");
    assert.deepEqual(errors, []);
    if (baseline) assert.deepEqual(requests, JSON.parse(fs.readFileSync(baseline, "utf8")).requests);
    console.log(`PASS ${captures.length} captures, ${requests.length} baseline requests, keyboard focus restored, anonymous 401`);
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error.stack); process.exitCode = 1; });
