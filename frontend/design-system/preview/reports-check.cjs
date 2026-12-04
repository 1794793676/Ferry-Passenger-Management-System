const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");

const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const baseline = process.env.OCEAN_REPORTS_BASELINE === "1";
const output = process.env.OCEAN_REPORTS_OUTPUT;
const opening = (page, name) => page.getByRole("navigation", { name: "主要导航" }).getByRole("button", { name, exact: true });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const endpoint = (page, target) => page.waitForResponse(r => new URL(r.url()).pathname === "/api" + target);
const specs = [
  ["dailySales", "每日销售"], ["incomeTrend", "收入趋势"], ["routes", "航线收入"], ["sailings", "班次销售"],
  ["vesselTypes", "船型收入"], ["occupancy", "班次上座率"], ["routeOccupancy", "航线上座率"], ["timeOccupancy", "时段上座率"],
  ["refundReasons", "退票原因"], ["refundRate", "退票率"], ["staff", "员工业绩"],
];
const charts = [
  ["income", "incomeTrend", "periodStart", ["netIncome"]],
  ["daily", "dailySales", "day", ["soldCount", "refundCount"]],
  ["routes", "routes", "routeName", ["soldCount"], 8],
  ["revenue", "routes", "routeName", ["grossIncome"], null, true],
  ["refunds", "refundReasons", "reason", ["refundCount"], null, true],
  ["occupancy", "routeOccupancy", "routeName", ["occupancyPct"], 8],
];

async function signIn(page, username, password) {
  await page.goto(base);
  await page.getByLabel("用户名", { exact: true }).fill(username);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await button(page, "登录").click();
  await button(page, "账号菜单").waitFor();
}

async function capture(page, label, fullPage = false) {
  if (!output) return;
  await page.screenshot({
    path: path.join(output, (baseline ? "before-" : "") + label + ".png"), fullPage,
    mask: [page.locator("[data-account-private]")], maskColor: "#d4edf7",
  });
}

async function showReport(page, title, target) {
  const inbound = endpoint(page, target);
  await opening(page, title).click();
  const response = await inbound;
  assert.equal(response.status(), 200);
  return (await response.json()).data;
}

function assertMetrics(page, summary) {
  return page.waitForFunction(({ summary, baseline }) => {
    const results = [...document.querySelectorAll(baseline ? "main .metrics section" : "main [data-metric]")];
    const displayed = results.map(el => el.querySelector("b,strong")?.textContent.replace(/,/g, ""));
    const values = Object.entries(summary);
    if (displayed.length !== values.length) return false;
    return values.every(([key, raw], index) => {
      const rendered = baseline ? displayed[index] : displayed[results.findIndex(el => el.dataset.metric === key)];
      return rendered != null && Number(rendered) === Number(raw);
    });
  }, { summary, baseline });
}

async function assertTables(page, response) {
  for (const [key, label] of specs) {
    await button(page, label).click();
    const rows = response[key];
    const table = page.locator("main table");
    if (!rows.length) {
      await page.getByText("所选范围暂无记录", { exact: true }).last().waitFor();
      assert.equal(await table.count(), 0);
      continue;
    }
    const replacements = { true: "是", false: "否", STANDARD: "普通船", HIGH_SPEED: "高速船", LUXURY: "豪华船" };
    const expected = rows.map(row => Object.keys(rows[0]).map(field => replacements[String(row[field])] ?? String(row[field] ?? "")));
    const actual = await table.locator("tbody tr").evaluateAll(items => items.map(row => [...row.querySelectorAll("td")].map(cell => cell.textContent.trim())));
    assert.deepEqual(actual, expected, key);
    if (key === "occupancy") {
      assert.equal(await table.locator("tr.low").count(), rows.filter(row => Number(row.occupancyPct) < 50).length);
      if (!baseline && rows.some(row => Number(row.occupancyPct) < 50)) await table.locator("tr.low [aria-label='低上座率']").first().waitFor();
      await table.scrollIntoViewIfNeeded();
      await capture(page, "occupancy");
    }
  }
  await button(page, "每日销售").click();
}

async function compareRenderedCharts(page, response) {
  await page.locator("[data-report-chart='income'] canvas").waitFor();
  const { rendered, position } = await page.evaluate(async () => {
    const module = await (await fetch("/design-system/reports/ReportChart.vue")).text();
    const modulePath = module.match(/from "([^"]*echarts_core\.js[^"]*)"/)?.[1];
    if (!modulePath) throw Error("找不到预览中的 ECharts 核心模块");
    const { getInstanceByDom } = await import(modulePath);
    const income = document.querySelector("[data-report-chart='income'] .report-chart__canvas");
    const first = getInstanceByDom(income);
    const incomeOption = first.getOption();
    const coord = first.convertToPixel({ seriesIndex: 0 }, [incomeOption.xAxis[0].data[0], incomeOption.series[0].data[0]]);
    const incomeBox = income.getBoundingClientRect();
    const rendered = [...document.querySelectorAll("[data-report-chart]")].map(panel => {
      const host = panel.querySelector(".report-chart__canvas");
      const chart = host && getInstanceByDom(host);
      if (!chart) return { id: panel.dataset.reportChart };
      const option = chart.getOption();
      return {
        id: panel.dataset.reportChart, series: option.series.map(item => item.data),
        categories: option.xAxis?.[0]?.data || option.yAxis?.[0]?.data,
      };
    });
    return { rendered, position: [incomeBox.x + coord[0], incomeBox.y + coord[1]] };
  });
  for (const [id, source, axis, fields, limit, pie] of charts) {
    const result = rendered.find(item => item.id === id);
    assert.ok(result);
    const rows = response[source].slice(0, limit ?? response[source].length);
    if (!rows.length || (pie && rows.every(row => Number(row[fields[0]]) === 0))) {
      assert.equal(result.series, undefined);
    } else if (pie) {
      assert.deepEqual(result.series[0], rows.map(row => ({ name: row[axis], value: Number(row[fields[0]]) })), id);
    } else {
      assert.deepEqual(result.categories, rows.map(row => String(row[axis])), id);
      assert.deepEqual(result.series, fields.map(field => rows.map(row => Number(row[field]))), id);
    }
  }
  await page.mouse.move(...position);
  const tooltip = page.locator(".report-chart-tooltip").filter({ hasText: "净收入" });
  await tooltip.waitFor();
  assert.match(await tooltip.innerText(), /元/);
  await page.mouse.move(0, 0);
}

async function main() {
  if (output) fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  const requests = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(12000);
    if (!baseline) await page.addInitScript(() => {
      window.reportMetricFrames = new Set();
      new MutationObserver(() => {
        const metric = document.querySelector('[data-metric="saleAmount"] strong');
        if (metric) window.reportMetricFrames.add(metric.textContent);
      }).observe(document, { subtree: true, childList: true, characterData: true });
      window.dailyChartFrames = new Set();
      const clearRect = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas.closest("[data-report-chart='daily']")) {
          window.dailyChartFrames.add(Math.floor(performance.now() / 32));
        }
        return clearRect.apply(this, args);
      };
    });
    const runtimeErrors = [];
    page.on("pageerror", error => runtimeErrors.push(error.message));
    const recordResponse = response => {
      const url = new URL(response.url());
      if (!/^\/api\/(admin\/(reports|routes)|staff\/reports\/me)/.test(url.pathname)) return;
      requests.push({ path: url.pathname, method: response.request().method(), params: Object.fromEntries(url.searchParams), status: response.status() });
    };
    page.on("response", recordResponse);
    await signIn(page, "ferry_admin", process.env.FERRY_ADMIN_PASSWORD);
    const routes = endpoint(page, "/admin/routes");
    const data = await showReport(page, "运营报表", "/admin/reports");
    const routesData = (await (await routes).json()).data.records;
    if (!baseline) await page.waitForFunction(() => window.dailyChartFrames.size >= 3);
    await assertMetrics(page, data.summary[0]);
    if (!baseline && Number(data.summary[0]?.saleAmount)) {
      assert.ok(await page.evaluate(() => reportMetricFrames.size > 1), "应观察到售票金额展示数字的中间状态");
    }
    if (!baseline) await page.locator("main canvas").first().waitFor();
    await capture(page, "overview");
    if (!baseline) {
      await compareRenderedCharts(page, data);
      await capture(page, "bento-full", true);
    }
    await assertTables(page, data);
    await page.evaluate(() => window.scrollTo(0, 0));
    const start = page.getByLabel("开始日期", { exact: true });
    const end = page.getByLabel("结束日期", { exact: true });
    const cycle = page.getByLabel("统计周期", { exact: true });
    const route = page.getByLabel("航线", { exact: true });
    const initialCount = requests.length;
    await start.fill("2026-12-01");
    await end.fill("2026-12-04");
    await cycle.selectOption("WEEK");
    await route.selectOption(String(routesData[0].id));
    assert.equal(requests.length, initialCount);
    let resume;
    if (!baseline) {
      const pending = new Promise(resolve => { resume = resolve; });
      await page.route("**/api/admin/reports?*", async route => {
        await pending;
        await route.continue();
      }, { times: 1 });
    }
    let next = endpoint(page, "/admin/reports");
    await button(page, "更新报表").click();
    if (!baseline) {
      try {
        await page.locator(".report-refresh .ocean-skeleton").waitFor();
        assert.equal(await page.locator("[data-report-chart='income'] canvas").count(), 1);
      } finally { resume(); }
    }
    let response = await next;
    const applied = new URL(response.url()).search;
    const filtered = (await response.json()).data;
    await assertMetrics(page, filtered.summary[0]);
    await start.fill("2001-01-01");
    next = endpoint(page, "/admin/reports/export");
    const excel = page.waitForEvent("download");
    await button(page, "导出 Excel").click();
    response = await next;
    assert.equal(new URL(response.url()).search, applied);
    assert.equal(response.status(), 200);
    const workbook = await excel;
    assert.equal(workbook.suggestedFilename(), "运营报表.xlsx");
    assert.equal(fs.readFileSync(await workbook.path()).subarray(0, 2).toString(), "PK");
    next = endpoint(page, "/admin/reports/print");
    const printing = page.context().waitForEvent("page");
    await button(page, "打印报表").click();
    response = await next;
    assert.equal(new URL(response.url()).search, applied);
    assert.match(response.headers()["content-type"], /text\/html/);
    const outputPage = await printing;
    await outputPage.locator("table").first().waitFor();
    await outputPage.close();

    await end.fill("2001-01-01");
    next = endpoint(page, "/admin/reports");
    await button(page, "更新报表").click();
    const zero = (await (await next).json()).data;
    assert.equal(Number(zero.summary[0].netIncome), 0);
    assert.equal(zero.incomeTrend.length, 0);
    await assertMetrics(page, zero.summary[0]);
    if (!baseline) {
      await page.locator("[data-report-chart='income']").getByText("所选范围暂无记录").waitFor();
      await capture(page, "zero-and-empty");
      await page.route("**/api/admin/reports?*", route => route.abort("failed"), { times: 1 });
      await button(page, "更新报表").click();
      await page.getByRole("alert").filter({ hasText: "当前显示上一次成功查询的结果" }).waitFor();
      await assertMetrics(page, zero.summary[0]);
      await capture(page, "refresh-error");
    }
    await start.fill("");
    await end.fill("");
    await cycle.selectOption("DAY");
    await route.selectOption("");
    next = endpoint(page, "/admin/reports");
    await button(page, "更新报表").click();
    await assertMetrics(page, (await (await next).json()).data.summary[0]);
    await page.locator(".el-message--error").waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 390, height: 844 });
    if (!baseline) {
      await page.waitForFunction(() => {
        const host = document.querySelector("[data-report-chart='income'] .report-chart__canvas");
        return host && host.querySelector("canvas")?.getBoundingClientRect().width === host.clientWidth;
      });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await capture(page, "mobile");
    if (!baseline) {
      await page.locator("[data-report-chart='income']").scrollIntoViewIfNeeded();
      await capture(page, "mobile-trends");
    }
    assert.deepEqual(runtimeErrors, []);
    await page.close();

    const clerk = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    clerk.on("response", recordResponse);
    await signIn(clerk, process.env.OCEAN_TEST_CLERK, process.env.OCEAN_TEST_PASSWORD);
    const personal = await showReport(clerk, "我的业绩", "/staff/reports/me");
    await assertMetrics(clerk, personal.totals);
    assert.equal(await button(clerk, "导出 Excel").count(), 0);
    const token = await clerk.evaluate(() => sessionStorage.ferry);
    const forbidden = await clerk.request.get(base + "/api/admin/reports", { headers: { Authorization: "Bearer " + token } });
    assert.equal(forbidden.status(), 403);
    await capture(clerk, "clerk");
    await clerk.getByLabel("开始日期", { exact: true }).fill("2026-12-01");
    await clerk.getByLabel("结束日期", { exact: true }).fill("2026-12-04");
    const personalResponse = endpoint(clerk, "/staff/reports/me");
    await button(clerk, "更新报表").click();
    const updated = await personalResponse;
    assert.deepEqual(Object.fromEntries(new URL(updated.url()).searchParams), { startDate: "2026-12-01", endDate: "2026-12-04" });
    await assertMetrics(clerk, (await updated.json()).data.totals);
    if (output) fs.writeFileSync(path.join(output, (baseline ? "before-" : "") + "requests.json"), JSON.stringify(requests, null, 2) + "\n");
    console.log("PASS 汇总、11 组明细、低上座率、筛选及导出、手机布局和售票员权限" + (baseline ? "（重构前）" : "，六组图表与响应一致"));
  } finally { await browser.close(); }
}

main().catch(error => {
  console.error(error.stack);
  process.exitCode = 1;
});
