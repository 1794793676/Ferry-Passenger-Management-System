const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomInt } = require("node:crypto");
const { chromium } = require("playwright-core");

const base = process.env.FERRY_UI_TEST_URL;
const output = process.env.OCEAN_FINAL_OUTPUT;
const screens = [[1920, 1080], [1600, 900], [1440, 900], [1366, 768], [1280, 720], [768, 1024], [390, 844]];
const mask = `[data-account-private], [data-order-private], [data-check-private], [data-notice-private],
  [data-order-ticket-number], .ticket-code, .booking-passenger input { visibility: hidden !important; }
  .check-ticket-input { color: transparent !important; -webkit-text-fill-color: transparent !important; caret-color: transparent !important; }
  .check-ticket-input::selection { background: transparent; color: transparent; }`;
const summary = { layout: [], flow: [], browserErrors: [] };

function shanghaiDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts();
  return ["year", "month", "day"].map(part => parts.find(value => value.type === part).value).join("-");
}

async function run() {
  assert.equal(process.env.FERRY_UI_TEST_ALLOW_WRITES, "1", "Use an isolated test backend");
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    summary.chromium = browser.version();
    page.on("pageerror", error => summary.browserErrors.push(error.name));
    page.on("response", response => {
      const route = new URL(response.url()).pathname;
      if (response.status() >= 500 && route.startsWith("/api/")) {
        summary.browserErrors.push(route.replace(/\d+/g, ":id"));
      }
    });
    const button = name => page.getByRole("button", { name, exact: true });
    const wait = (target, method = "GET") => page.waitForResponse(response =>
      new URL(response.url()).pathname === "/api" + target && response.request().method() === method);
    async function action(target, click, method = "GET") {
      const pending = wait(target, method);
      await click();
      const response = await pending;
      assert.equal(response.status(), 200, target.replace(/\d+/g, ":id"));
      const result = await response.json();
      assert.equal(result.code, 1);
      return result.data;
    }
    async function settle() {
      await page.evaluate(() => Promise.allSettled(document.getAnimations()
        .filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map(animation => animation.finished)));
    }
    async function capture(name) {
      await settle();
      if (output) await page.screenshot({ path: path.join(output, name + ".png"), animations: "disabled", style: mask });
    }
    async function login(role) {
      if (page.url() === "about:blank") await page.goto(base);
      else {
        await button("账号菜单").click();
        await action("/auth/logout", () => button("退出").click(), "POST");
      }
      await page.getByLabel("用户名", { exact: true }).fill(process.env["OCEAN_TEST_" + role]);
      await page.getByLabel("密码", { exact: true }).fill(process.env["OCEAN_TEST_" + role + "_PASSWORD"]);
      const landing = role === "ADMIN" ? "/admin/sailings" : "/sailings";
      return action(landing, () => button("登录").click());
    }
    async function nav(name) {
      if (await button("打开导航").isVisible()) await button("打开导航").click();
      await page.getByRole("navigation", { name: "主要导航" }).getByRole("button", { name, exact: true }).click();
    }
    async function request(route, method = "GET", data, status = 200) {
      const token = await page.evaluate(() => sessionStorage.ferry);
      const response = await page.request.fetch(base + "/api" + route, {
        method, data, headers: { Authorization: "Bearer " + token },
      });
      assert.equal(response.status(), status, route.replace(/\d+/g, ":id"));
      return (await response.json()).data;
    }
    async function viewportChecks(scene) {
      for (const [width, height] of screens) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle();
        const metrics = await page.evaluate(() => {
          const nav = document.querySelector(".app-passenger-bar, .app-work-top");
          const rows = [...document.querySelectorAll(".journey-card")].map(node => node.getBoundingClientRect());
          const detail = document.querySelector(".booking-workspace");
          const heading = detail && document.querySelector("main h1");
          const back = detail?.querySelector("button");
          const steps = detail?.querySelector(".booking-steps");
          const filter = document.querySelector(".counter-list .journey-search");
          const results = document.querySelector(".counter-list .journey-results");
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            firstRowColumns: rows.filter(rect => Math.abs(rect.top - rows[0].top) < 2).length,
            firstRowBottom: Math.round(Math.max(0, ...rows.filter(rect => Math.abs(rect.top - rows[0].top) < 2)
              .map(rect => rect.bottom))),
            filterWidth: Math.round(filter?.getBoundingClientRect().width ?? 0),
            resultGap: Math.round(results ? document.querySelector("main").getBoundingClientRect().right
              - results.getBoundingClientRect().right : 0),
            detailClearance: detail ? Math.round(Math.min(heading.getBoundingClientRect().top,
              back.getBoundingClientRect().top, steps.getBoundingClientRect().top) - nav.getBoundingClientRect().bottom) : null,
            scrollPadding: Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
          };
        });
        assert.ok(metrics.overflow <= 0, scene + " " + width + " horizontal overflow");
        if (scene === "windows") {
          const columns = width >= 1920 ? 4 : width >= 1366 ? 3 : width >= 768 ? 2 : 1;
          assert.equal(metrics.firstRowColumns, columns, scene + " " + width + " columns");
          if (width > 800) assert.ok(metrics.filterWidth >= 240 && metrics.filterWidth <= 280);
          assert.ok(metrics.resultGap <= 2, scene + " " + width + " right gap");
        }
        if (scene === "sailings" && width === 1440) assert.ok(metrics.firstRowBottom <= height);
        if (scene === "cabin") assert.ok(metrics.detailClearance >= 0 && metrics.scrollPadding >= 56);
        summary.layout.push({ scene, width, height, ...metrics });
        if (width === 390 || width === 1440 || scene === "windows") await capture(`delivery-${scene}-${width}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    async function report(routeId) {
      const date = shanghaiDate();
      const params = new URLSearchParams({ startDate: date, endDate: date, routeId });
      return (await request("/admin/reports?" + params)).summary[0];
    }

    await login("ADMIN");
    await action("/admin/reports", () => nav("运营报表"));
    await page.locator("main canvas").first().waitFor();
    await capture("delivery-admin-reports");

    const { records } = await login("PASSENGER");
    const sailing = records.find(item => item.availableSeats > 3 && new Date(item.departureAt + "+08:00") - Date.now() > 3600000);
    assert.ok(sailing, "Missing seeded scheduled sailing");
    await viewportChecks("sailings");

    await login("ADMIN");
    const before = await report(sailing.routeId);
    const beforeCheckIn = await request("/check-ins/statistics?sailingId=" + sailing.id);
    await login("PASSENGER");
    const [date] = sailing.departureAt.split("T");
    await page.getByPlaceholder("出发港").fill(sailing.originPort);
    await page.getByPlaceholder("到达港").fill(sailing.destinationPort);
    await page.getByLabel("出发日期").fill(date);
    const filtered = await action("/sailings", () => button("查询").click());
    assert.ok(filtered.records.some(item => item.id === sailing.id));
    await capture("delivery-query-results");
    const sailingCard = page.locator(".journey-card").filter({
      hasText: new RegExp("班次编号 " + sailing.id + " ·"),
    });
    await sailingCard.scrollIntoViewIfNeeded();
    const detail = await action("/sailings/" + sailing.id, () =>
      sailingCard.getByRole("button", { name: "查看座位", exact: true }).click());
    await page.getByRole("heading", { name: "购票选座", exact: true }).waitFor();
    await page.waitForFunction(() => window.scrollY === 0);
    await viewportChecks("cabin");

    const available = detail.seats.filter(seat => seat.status === "AVAILABLE").slice(0, 2);
    for (const seat of available) {
      const selected = await action("/sailings/" + sailing.id + "/hold",
        () => page.locator(`[data-seat-id="${seat.id}"]`).click(), "PUT");
      assert.ok(selected.seatIds.includes(seat.id) && selected.expiresAt);
    }
    await page.locator(".booking-passenger").nth(1).waitFor();
    const identityStart = randomInt(2000, 8000);
    for (let index = 0; index < available.length; index++) {
      await page.getByPlaceholder("乘客姓名").nth(index).fill("验收旅客" + (index + 1));
      await page.getByPlaceholder("身份证号").nth(index).fill("00000020000101" + (identityStart + index));
      await page.getByPlaceholder("手机号").nth(index).fill("13900000001");
    }
    await page.locator(".booking-people").evaluate(node => node.scrollIntoView());
    await capture("delivery-multiple-passengers");
    page.once("dialog", dialog => dialog.accept());
    const pending = await action("/orders", () => button("提交订单").click(), "POST");
    assert.equal(pending.status, "PENDING");
    assert.equal(pending.tickets.length, 2);
    await button("模拟支付").waitFor();
    await capture("delivery-payment");
    page.once("dialog", dialog => dialog.accept());
    const paid = await action(`/orders/${pending.id}/pay`, () => button("模拟支付").click(), "POST");
    assert.equal(paid.status, "PAID");
    await page.getByText("支付成功", { exact: true }).waitFor();
    await capture("delivery-paid");
    summary.flow.push("过滤、真实多座位锁定、下单、模拟支付及成功反馈");

    await action("/tickets", () => nav("我的船票"));
    const ticketNo = paid.tickets[0].ticketNo;
    const ticket = page.locator("article").filter({ hasText: ticketNo });
    await action("/tickets/" + ticketNo, () => ticket.getByRole("button", { name: "详情", exact: true }).click());
    await page.locator(".ticket").waitFor();
    await capture("delivery-electronic-ticket");

    await login("CLERK");
    await viewportChecks("windows");
    await action("/sailings/" + sailing.id, () =>
      page.locator(".journey-card").filter({ hasText: new RegExp("班次编号 " + sailing.id + " ·") })
        .getByRole("button", { name: "查看座位" }).click());
    await page.getByRole("heading", { name: "窗口出票", exact: true }).waitFor();
    await capture("delivery-counter-cabin");
    await nav("乘船检票");
    await page.getByLabel("当前班次编号").fill(String(sailing.id));
    await page.getByLabel("票号或订单号").fill(ticketNo);
    const matches = await action("/check-ins/lookup", () => button("查询").click());
    assert.equal(matches[0].eligible, true);
    page.once("dialog", dialog => dialog.accept());
    const checked = await action("/check-ins", () => button("确认检票").click(), "POST");
    assert.equal(checked.status, "CHECKED_IN");
    await page.locator(".check-success").getByText("检票成功", { exact: true }).waitFor();
    await capture("delivery-check-in");
    await request("/check-ins", "POST", { sailingId: sailing.id, ticketNo }, 409);
    const stats = await request("/check-ins/statistics?sailingId=" + sailing.id);
    assert.equal(stats.checkedCount - beforeCheckIn.checkedCount, 1);
    assert.equal(stats.soldCount - beforeCheckIn.soldCount, 2);
    summary.flow.push("电子票、真实逐票检票、重复阻止、检票记录及统计");

    await login("ADMIN");
    const after = await report(sailing.routeId);
    assert.equal(Number(after.soldCount) - Number(before.soldCount || 0), 2);
    assert.equal(Math.round(100 * (Number(after.netIncome) - Number(before.netIncome || 0))),
      Math.round(100 * Number(paid.totalAmount)));
    summary.flow.push("运营净收入及售票量随真实票款变化");
    assert.deepEqual(summary.browserErrors, []);
    console.log("PASS", summary.layout.length, "viewport checks and", summary.flow.length, "real business segments");
  } finally {
    if (output) fs.writeFileSync(path.join(output, "delivery-browser.json"), JSON.stringify(summary, null, 2) + "\n");
    await browser.close();
  }
}

run().catch(error => {
  console.error(error.stack);
  process.exitCode = 1;
});
