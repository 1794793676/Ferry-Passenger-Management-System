const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const roles = [
  { label: "乘客", username: process.env.OCEAN_TEST_PASSENGER, password: process.env.OCEAN_TEST_PASSWORD,
    entries: ["查询班次", "我的订单", "我的船票", "消息", "个人中心"] },
  { label: "售票员", username: process.env.OCEAN_TEST_CLERK, password: process.env.OCEAN_TEST_PASSWORD,
    entries: ["窗口售票", "乘船检票", "窗口订单", "我的业绩", "消息", "个人中心"] },
  { label: "管理员", username: "ferry_admin", password: process.env.FERRY_ADMIN_PASSWORD,
    entries: ["班次管理", "航线管理", "船舶管理", "窗口售票", "全部订单", "乘船检票", "用户管理", "运营报表", "消息", "个人中心"] },
];

async function check() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  let checked = 0;
  try {
    for (const role of roles) {
      if (!role.username || !role.password) continue;
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.setDefaultTimeout(5500);
      try {
        await page.goto(base);
        await page.getByLabel("用户名", { exact: true }).fill(role.username);
        await page.getByLabel("密码", { exact: true }).fill(role.password);
        await page.getByRole("button", { name: "登录", exact: true }).click();
        const toolbar = page.getByRole("button", { name: "账号菜单", exact: true });
        await toolbar.waitFor();
        const isPassenger = role.label === "乘客";
        const navigation = page.getByRole("navigation", { name: "主要导航", exact: true });
        if (role.label !== "管理员") {
          const bearer = await page.evaluate(() => sessionStorage.ferry);
          const rejected = await page.request.get(`${base}/api/admin/users`, {
            headers: { Authorization: `Bearer ${bearer}` },
          });
          assert.equal(rejected.status(), 403);
        }
        for (const entry of role.entries) {
          await navigation.getByRole("button", { name: entry, exact: true }).click();
          await page.getByRole("heading", { name: entry, exact: true, level: 1 }).waitFor();
          assert.equal(await navigation.getByRole("button", { name: entry, exact: true }).getAttribute("aria-current"), "page");
        }
        assert.equal(await navigation.getByRole("button").count(), role.entries.length);
        if (isPassenger) {
          await navigation.getByRole("button", { name: "查询班次", exact: true }).click();
          await page.getByRole("button", { name: "查看座位", exact: true }).first().waitFor();
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await page.locator(".app-passenger-bar.app-shell--scrolled").waitFor();
          assert.ok((await toolbar.boundingBox()).y >= 0);
          await page.evaluate(() => window.scrollTo(0, 0));
        }
        if (!isPassenger) {
          await page.getByRole("button", { name: "消息中心", exact: true }).click();
          await page.getByRole("heading", { name: "消息", exact: true, level: 1 }).waitFor();
          const collapse = page.getByRole("button", { name: "折叠侧栏", exact: true });
          await collapse.click();
          const link = navigation.getByRole("button", { name: role.entries[0], exact: true });
          await link.focus();
          await page.getByRole("tooltip", { name: role.entries[0], exact: true }).waitFor();
          await link.press("Enter");
          await page.getByRole("heading", { name: role.entries[0], exact: true, level: 1 }).waitFor();
          await page.getByRole("button", { name: "展开侧栏", exact: true }).click();
          if (role.label === "管理员") {
            await navigation.getByRole("button", { name: "运营报表", exact: true }).click();
            const incomeChart = page.locator("main canvas").first();
            await incomeChart.waitFor();
            const expandedChart = await incomeChart.evaluate(node => node.width);
            await collapse.click();
            await page.waitForFunction(width => document.querySelector("main canvas").width > width, expandedChart);
            await page.getByRole("button", { name: "展开侧栏", exact: true }).click();
          }
        }
        for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 720], [820, 1180], [390, 844]]) {
          await page.setViewportSize({ width, height });
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${role.label} ${width}px 溢出`);
        }
        if (!isPassenger) await page.getByRole("button", { name: "打开导航", exact: true }).click();
        await navigation.getByRole("button", { name: role.entries.at(-1), exact: true }).click();
        await page.getByRole("heading", { name: role.entries.at(-1), exact: true, level: 1 }).waitFor();
        if (!isPassenger) await page.getByRole("dialog", { name: "工作台导航" }).waitFor({ state: "hidden" });
        await toolbar.click();
        await page.keyboard.press("Escape");
        assert.equal(await toolbar.getAttribute("aria-expanded"), "false");
        await toolbar.click();
        await page.locator(".app-account__panel").getByRole("button", { name: "个人中心", exact: true }).click();
        await page.getByRole("heading", { name: "个人中心", exact: true, level: 1 }).waitFor();
        await toolbar.click();
        const logout = page.waitForResponse(response => response.url().endsWith("/api/auth/logout"));
        await page.getByRole("button", { name: "退出", exact: true }).click();
        assert.equal((await logout).status(), 200);
        await page.getByRole("heading", { name: "登录海渡", exact: true }).waitFor();
        checked++;
        console.log(`PASS ${role.label}菜单、响应式和退出`);
      } finally {
        await page.close();
      }
    }
    assert.ok(checked > 0, "需要至少一个现有练习账号");
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error.message); process.exitCode = 1; });
