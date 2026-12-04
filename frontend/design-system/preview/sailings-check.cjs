const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const baseline = process.env.OCEAN_SAILINGS_BEFORE;
const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const output = process.env.OCEAN_SAILINGS_OUTPUT;
const roles = [
  ["passenger", process.env.OCEAN_TEST_PASSENGER, process.env.OCEAN_TEST_PASSWORD],
  ["clerk", process.env.OCEAN_TEST_CLERK, process.env.OCEAN_TEST_PASSWORD],
  ["admin", "ferry_admin", process.env.FERRY_ADMIN_PASSWORD],
];

async function check(browser, role, username, password) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(8000);
  const browserErrors = [];
  const requests = [];
  const statuses = new Set();
  const screenshot = async name => {
    if (!output) return;
    await page.screenshot({
      path: path.join(output, name + ".png"),
      mask: [page.locator("[data-account-private]")],
      maskColor: "#d4edf7",
    });
  };
  const button = name => page.getByRole("button", { name, exact: true });
  const main = page.locator("main");
  const sale = response => new URL(response.url()).pathname === "/api/sailings";
  const query = button("查询");
  page.on("console", message => {
    if (message.type() === "error") browserErrors.push(message.text());
  });
  page.on("pageerror", error => browserErrors.push(error.message));
  page.on("response", response => {
    const url = new URL(response.url());
    if (!url.pathname.startsWith("/api/")) return;
    if (url.pathname === "/api/sailings" || /^\/api\/sailings\/\d+$/.test(url.pathname)) {
      requests.push({
        method: response.request().method(),
        path: url.pathname.replace(/\/\d+$/, "/:id"),
        keys: [...url.searchParams.keys()],
        status: response.status(),
      });
    }
  });
  try {
    let result = page.waitForResponse(sale);
    await page.goto(base);
    await page.getByLabel("用户名", { exact: true }).fill(username);
    await page.getByLabel("密码", { exact: true }).fill(password);
    await button("登录").click();
    if (role === "admin") await button("窗口售票").click();
    const firstPage = await (await result).json();
    const { records, total } = firstPage.data;
    assert.ok(records.length > 0);
    await query.waitFor();
    await page.waitForFunction(() => !document.querySelector("main fieldset")?.disabled);
    if (!baseline) {
      await main.locator(".journey-card").first().waitFor();
      assert.equal(await main.locator(".journey-hero").count(), role === "passenger" ? 1 : 0);
      const actualOrder = await main.locator(".journey-card").evaluateAll(elements => elements.map(el => Number(el.dataset.oceanShared.split(":").at(-1))));
      assert.deepEqual(actualOrder, records.map(record => record.id));
      for (const [index, record] of records.entries()) {
        const card = main.locator(".journey-card").nth(index);
        const content = await card.innerText();
        const values = [record.routeName, record.originPort, record.destinationPort, record.vesselName,
          record.availableSeats == null ? undefined : "余 " + record.availableSeats + " 座",
          record.fare == null ? undefined : "¥ " + record.fare];
        for (const value of values.filter(Boolean)) assert.ok(content.includes(value), "卡片与接口字段不符");
        for (const value of [record.departureAt, record.arrivalAt].filter(Boolean)) {
          assert.ok(content.includes(value.slice(0, 10)) && content.includes(value.slice(11, 16)));
        }
        if (record.departureAt && record.arrivalAt) assert.match(content, /小时|分钟/);
        if (record.status === "ON_SALE") assert.match(content, /售票中/);
      }
    }
    for (const record of records) statuses.add(record.status);
    if (role === "passenger") {
      await screenshot(baseline ? "before-desktop" : "passenger-desktop");
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (!baseline) {
        assert.ok((await query.boundingBox()).y + (await query.boundingBox()).height <= 844);
        assert.equal(await main.locator(".journey-grid").first().evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length), 1);
      }
      await screenshot(baseline ? "before-mobile" : "passenger-mobile");
      if (!baseline) {
        await page.evaluate(() => window.scrollTo(0, document.querySelector(".journey-results").offsetTop - 150));
        await screenshot("passenger-mobile-results");
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      if (!baseline) {
        const bounds = await query.boundingBox();
        assert.ok(bounds.y + bounds.height <= 720);
      }
      await page.setViewportSize({ width: 1440, height: 960 });
    } else if (role === "clerk") await screenshot(baseline ? "before-counter" : "counter-desktop");

    if (total > 10) {
      result = page.waitForResponse(sale);
      await button("下一页").click();
      assert.equal(new URL((await result).url()).searchParams.get("page"), "2");
      result = page.waitForResponse(sale);
      await button("上一页").click();
      assert.equal(new URL((await result).url()).searchParams.get("page"), "1");
    } else assert.equal(await button("下一页").isDisabled(), true);

    const sample = records[0];
    const origin = page.getByPlaceholder("出发港", { exact: true });
    const destination = page.getByPlaceholder("到达港", { exact: true });
    const date = main.locator("input[type=date]");
    await origin.fill(sample.originPort);
    await destination.fill(sample.destinationPort);
    await date.fill(sample.departureAt.slice(0, 10));
    result = page.waitForResponse(sale);
    await query.click();
    const filtered = await result;
    assert.deepEqual(Object.fromEntries(new URL(filtered.url()).searchParams), {
      page: "1", pageSize: "10", originPort: sample.originPort, destinationPort: sample.destinationPort,
      date: sample.departureAt.slice(0, 10),
    });
    const filteredData = (await filtered.json()).data;
    assert.ok(filteredData.records.some(record => record.id === sample.id));
    const card = main.locator("article").filter({ hasText: "班次编号 " + sample.id + " ·" });
    if (!baseline && role === "passenger") {
      await card.hover();
      await page.waitForFunction(id => document.querySelector(`[data-ocean-shared="/sailings:${id}"][data-ocean-lit]`), sample.id);
      await card.getByRole("button", { name: "查看座位" }).evaluate(el => el.scrollIntoView({ block: "center" }));
    }
    result = page.waitForResponse(response => new URL(response.url()).pathname === "/api/sailings/" + sample.id);
    await card.getByRole("button", { name: "查看座位" }).click();
    assert.equal((await result).status(), 200);
    await page.waitForSelector("main .seats button");
    if (role === "passenger") {
      if (!baseline) {
        assert.equal(await main.locator(".journey-detail-times time").count(), 2);
        await page.waitForFunction(() => {
          const shared = [...document.querySelectorAll(".ocean-detail [data-ocean-shared-text]")];
          return document.querySelector(".ocean-shared-outline") &&
            shared.length === 3 && shared.every(element => element.getAnimations().some(animation => animation.playState === "running"));
        });
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await screenshot(baseline ? "before-seat-entry" : "seat-entry");
    }
    result = page.waitForResponse(sale);
    await main.getByRole("button", { name: "← 返回列表" }).click();
    assert.equal((await result).status(), 200);
    const requestCount = requests.length;
    await origin.fill("无匹配港口-UI验收");
    assert.equal(requests.length, requestCount);
    if (!baseline && role === "passenger") {
      let resume;
      const allow = new Promise(resolve => { resume = resolve; });
      await page.route("**/api/sailings?*", async route => {
        await allow;
        await route.continue();
      }, { times: 1 });
      result = page.waitForResponse(sale);
      await query.click();
      try {
        await main.locator(".journey-placeholder .ocean-skeleton").first().waitFor();
        assert.equal(await button("查询中…").isDisabled(), true);
      } finally { resume(); }
    } else {
      result = page.waitForResponse(sale);
      await query.click();
    }
    assert.equal((await (await result).json()).data.total, 0);
    await page.getByText("暂无记录，请调整查询条件。", { exact: true }).waitFor();
    if (role === "passenger") await screenshot(baseline ? "before-empty" : "empty-results");

    // The original unrestricted date input allows an expanded year. The real backend rejects this format.
    await date.fill("12345-01-01");
    result = page.waitForResponse(sale);
    await query.click();
    const rejected = await result;
    const rejection = await rejected.json();
    assert.ok(!rejected.ok() || rejection.code !== 1);
    await page.locator(".el-message--error").waitFor();
    const error = rejection.msg || "请求失败";
    assert.ok((await page.locator(".el-message--error").innerText()).includes(error));
    if (!baseline) {
      assert.ok((await main.locator(".journey-results__error").innerText()).includes(error));
      assert.equal(await query.isEnabled(), true);
      if (role === "passenger") await screenshot("query-error");
    }
    const bearer = await page.evaluate(() => sessionStorage.ferry);
    const permission = await page.request.get(base + "/api/admin/users", {
      headers: { Authorization: "Bearer " + bearer },
    });
    assert.equal(permission.status(), role === "admin" ? 200 : 403);
    if (!baseline && role === "passenger") {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.waitForFunction(() => document.documentElement.dataset.oceanMotion === "reduced");
      assert.equal(await main.locator(".journey-hero__copy").evaluate(el => getComputedStyle(el).animationName), "none");
    }
    const logout = page.waitForResponse(response => response.url().endsWith("/api/auth/logout"));
    await button("账号菜单").click();
    await button("退出").click();
    assert.equal((await logout).status(), 200);
    await page.getByRole("heading", { name: "登录海渡" }).waitFor();
    // Chromium reports expected HTTP errors from the invalid date request as console errors.
    assert.deepEqual(browserErrors.filter(message => !(/Failed to load resource/.test(message) && rejected.status() >= 400 && message.includes(String(rejected.status())))), []);
    return { role, total, statuses: [...statuses], permission: permission.status(), requests, expectedErrorHttpStatus: rejected.status() };
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const results = [];
    if (output) fs.mkdirSync(output, { recursive: true });
    for (const [role, username, password] of roles) {
      assert.ok(username && password, "需要三个现有练习账号");
      results.push(await check(browser, role, username, password));
      console.log(`PASS ${role} 班次查询、空结果、接口错误、查看座位及权限`);
    }
    if (output) fs.writeFileSync(path.join(output, baseline ? "before.json" : "browser-check.json"), JSON.stringify(results, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
