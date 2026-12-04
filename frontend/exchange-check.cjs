const { chromium } = require("playwright-core"),
  fs = require("fs"),
  home = process.env.HOME;
(async () => {
  const cfg = JSON.parse(
    fs.readFileSync(home + "/projects/.ferry-db/ui-test.json"),
  );
  const b = await chromium.launch({
    executablePath:
      home +
      "/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell",
  });
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(9000);
    p.on("dialog", (d) => d.accept());
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const choose = async (id) => {
      await p.getByRole("button", { name: "查看座位", exact: true }).first().waitFor();
      const target = p.locator("article").filter({ hasText: "班次编号 " + id + " ·" });
      for (let i = 0; !(await target.count()) && i < 100; i++) {
        if (await p.getByRole("button", { name: "下一页", exact: true }).isDisabled()) break;
        const loaded = p.waitForResponse(r => r.url().includes('/api/sailings?'));
        await click("下一页");
        await loaded;
        await p.waitForFunction(() => !document.querySelector('fieldset[disabled]'));
      }
      await p
        .locator("article")
        .filter({ hasText: "班次编号 " + id + " ·" })
        .getByRole("button")
        .click();
      await p.locator(".seats button:enabled").first().click();
    };
    await p.goto("http://127.0.0.1:5173");
    await p.getByLabel("用户名").fill("guest" + cfg.tag);
    await p.getByLabel("密码", { exact: true }).fill(cfg.password);
    await click("登录");
    await choose(cfg.ids[0]);
    await p.getByPlaceholder("乘客姓名").fill("改签验证");
    await p
      .getByPlaceholder("身份证号")
      .fill("00000020000101" + String(Date.now()).slice(-4));
    await p.getByPlaceholder("手机号").fill("13900000001");
    await p.getByRole("button", { name: /提交订单/ }).click();
    await click("模拟支付");
    await click("改签");
    await choose(cfg.ids[1]);
    await p.getByRole("button", { name: /确认改签/ }).click();
    await p.getByRole("dialog", { name: "确认改签" }).getByRole("button", { name: "确认", exact: true }).click();
    await click("退票");
    await p.getByRole("dialog", { name: "确认退票" }).getByRole("button", { name: "确认", exact: true }).click();
    await p.getByText(/退款 ¥90/).waitFor();
    console.log("浏览器支付、跨班次改签、整单退款和金额回显通过");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
