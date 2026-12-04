const { chromium } = require("playwright-core"),
  fs = require("fs"),
  home = process.env.HOME;
(async () => {
  const cfg = JSON.parse(
    fs.readFileSync(home + "/projects/.ferry-db/ui-test.json"),
  );
  const browser = await chromium.launch({
    executablePath:
      home +
      "/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell",
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(20000);
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 120));
    });
    page.on("pageerror", (e) => console.error(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url().split("?")[0]);
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const login = async (n, p) => {
      await page.getByLabel("用户名").fill(n);
      await page.getByLabel("密码", { exact: true }).fill(p);
      await click("登录");
    };
    await page.goto("http://127.0.0.1:5173");
    await login("ferry_admin", process.env.FERRY_ADMIN_PASSWORD);
    await click("运营报表");
    await page.locator("main canvas").first().waitFor();
    console.log("管理员图表通过");
    await click("账号菜单");
    await click("退出");
    await page.getByLabel("用户名").waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await login("guest" + cfg.tag, cfg.password);
    await page.getByRole("button", { name: "查看座位", exact: true }).first().waitFor();
    const target = page.locator("article").filter({ hasText: "班次编号 " + cfg.ids[0] + " ·" });
    for (let i = 0; !(await target.count()) && i < 100; i++) {
      if (await page.getByRole("button", { name: "下一页", exact: true }).isDisabled()) break;
      const loaded = page.waitForResponse(r => r.url().includes('/api/sailings?'));
      await click("下一页");
      await loaded;
      await page.waitForFunction(() => !document.querySelector('fieldset[disabled]'));
    }
    await target.getByRole("button").click();
    await page.locator(".seats button:enabled").last().click();
    await page.getByText(/本次选座剩余/).waitFor();
    await page.getByPlaceholder("乘客姓名").fill("界面验证");
    await page
      .getByPlaceholder("身份证号")
      .fill("00000020000101" + String(Date.now()).slice(-4));
    await page.getByPlaceholder("手机号").fill("13900000001");
    page.on("dialog", (d) => d.accept());
    await page.getByRole("button", { name: /提交订单/ }).click();

    await click("模拟支付");
    await page.getByText("退票", { exact: true }).waitFor();
    const purchased = (await page.locator(".travel-person")
      .filter({ hasText: "界面验证" }).locator("[data-order-ticket-number]").textContent()).trim();
    await click("我的船票");
    await page
      .locator("article")
      .filter({ hasText: purchased })
      .getByRole("button")
      .click();
    await page.locator(".ticket").waitFor();
    console.log("移动端选座、下单、支付、电子票通过");
    const no = (await page.locator(".ticket").innerText()).match(
      /票号 (\S+)/,
    )[1];
    await click("账号菜单");
    await click("退出");
    await page.getByLabel("用户名").waitFor();
    await login("clerk" + cfg.tag, cfg.password);
    await click("打开导航");
    await click("乘船检票");
    await page.getByLabel("当前班次编号").fill(String(cfg.ids[0]));
    await page.getByLabel("票号或订单号").fill(no);
    await click("查询");
    await click("确认检票");
    await page.locator(".check-success").getByText("检票成功", { exact: true }).waitFor();
    console.log("窗口检票通过");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
