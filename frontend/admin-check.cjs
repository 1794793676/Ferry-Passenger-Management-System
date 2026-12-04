const { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.HOME +
      "/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell",
  });
  try {
    const p = await browser.newPage();
    p.setDefaultTimeout(7000);
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => console.error(e.message));
    p.on("response", async (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url().split("?")[0]);
    });
    const click = (t) =>
      p.getByRole("button", { name: t, exact: true }).first().click();
    const fill = (t, v) => p.getByLabel(t, { exact: true }).fill(v);
    const editor = p.getByRole("dialog");
    const fillEditor = (t, v) => editor.getByLabel(t, { exact: true }).fill(v);
    const saveEditor = async () => {
      await editor.getByRole("button", { name: "保存", exact: true }).click();
      await editor.waitFor({ state: "hidden" });
    };
    const key = Date.now().toString().slice(-7),
      route = "验证航线" + key,
      ship = "验证船" + key;
    await p.goto("http://127.0.0.1:5173");
    await fill("用户名", "ferry_admin");
    await fill("密码", process.env.FERRY_ADMIN_PASSWORD);
    await click("登录");
    await click("航线管理");
    await click("新增");
    for (const [k, v] of Object.entries({
      名称: route,
      出发港: "东港",
      到达港: "西港",
      "航程（分钟）": "55",
    }))
      await fillEditor(k, v);
    await saveEditor();
    await p.locator(".manage-filter").getByLabel("名称", { exact: true }).fill(route);
    await click("查询");
    await p.locator(".manage-table tbody tr").filter({ hasText: route }).waitFor();
    await click("船舶管理");
    await click("新增");
    await fillEditor("名称", ship);
    await fillEditor("座位数", "16");
    await editor.getByLabel("船型", { exact: true }).selectOption("STANDARD");
    await saveEditor();
    await p.locator(".manage-filter").getByLabel("名称", { exact: true }).fill(ship);
    await click("查询");
    await p.locator(".manage-table tbody tr").filter({ hasText: ship }).waitFor();
    await click("班次管理");
    await click("批量排班");
    await p.getByRole("dialog").getByLabel("航线", { exact: true }).selectOption({ label: route });
    await p.getByRole("dialog").getByLabel("船舶", { exact: true }).selectOption({ label: ship });
    const day = (i) =>
      new Date(Date.now() + 86400000 * i).toISOString().slice(0, 10);
    await fillEditor("起始日期", day(8));
    await fillEditor("结束日期", day(9));
    await fillEditor("每日发船时间", "10:00");
    await fillEditor("票价（元）", "88");
    await saveEditor();
    await p.locator(".manage-filter select").first().selectOption({ label: route });
    await click("查询");
    await p.locator(".manage-table tbody tr").filter({ hasText: route }).nth(1).waitFor();
    await click("发布");
    await p
      .getByText(/售票中/)
      .first()
      .waitFor();
    console.log("航线、船舶、批量生成两班、筛选与发布通过");
    await click("个人中心");
    await click("详情");
    await p.locator(".manage-facts dd").getByText("ferry_admin", { exact: true }).waitFor();
    console.log("个人资料通过");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
