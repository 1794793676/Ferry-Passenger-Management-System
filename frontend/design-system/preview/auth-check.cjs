const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { chromium } = require("playwright-core");

async function check() {
  const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on("pageerror", error => errors.push(error.name));
    const button = name => page.getByRole("button", { name, exact: true });
    const field = name => page.getByLabel(name, { exact: true });
    const heading = name => page.getByRole("heading", { name, exact: true });
    const request = (method, path) => page.waitForResponse(response => response.request().method() === method && new URL(response.url()).pathname === path);
    const form = page.locator("form.welcome-auth");

    await page.goto(base);
    await page.getByRole("heading", { name: /连接海岛，\s*让出行更简单。/ }).waitFor();
    assert.equal(await field("用户名").inputValue(), "");
    assert.equal(await field("密码").inputValue(), "");
    await button("登录").click();
    assert.equal(await field("用户名").evaluate(input => input.validity.valueMissing), true);
    assert.equal(await page.locator(".ocean-auth-exit").count(), 0);

    await button("注册乘客账号").click();
    await heading("乘客注册").waitFor();
    await page.locator(".ocean-shared-outline").waitFor();
    for (const label of ["用户名", "密码", "姓名", "手机号", "身份证号"]) {
      assert.equal(await field(label).getAttribute("required"), "");
      assert.equal(await field(label).inputValue(), "");
    }
    assert.equal(await form.count(), 1);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await button("返回登录").click();
    await heading("登录海渡").waitFor();
    assert.equal(await field("姓名").count(), 0);
    await page.setViewportSize({ width: 1440, height: 960 });

    async function login(username, password, destination) {
      await field("用户名").fill(username);
      await field("密码").fill(password);
      const pending = request("POST", "/api/auth/login");
      await button("登录").click();
      const response = await pending;
      assert.equal(response.status(), 200);
      assert.deepEqual(Object.keys(response.request().postDataJSON()).sort(), ["password", "username"]);
      await heading(destination).waitFor();
      await page.locator(".app-brand__mark svg").first().waitFor();
    }

    async function logout() {
      const pending = request("POST", "/api/auth/logout");
      await button("账号菜单").click();
      await button("退出").click();
      assert.equal((await pending).status(), 200);
      await heading("登录海渡").waitFor();
      assert.equal(await field("密码").inputValue(), "");
    }

    if (process.env.OCEAN_AUTH_ALLOW_REGISTRATION === "1") {
      assert.ok(new URL(base).hostname === "127.0.0.1", "注册测试仅限本机隔离练习服务");
      const username = "auth_ui_" + randomUUID().replaceAll("-", "").slice(0, 20);
      const password = "Ui#" + randomUUID();
      const identity = "00000020000101" + Date.now().toString().slice(-4);
      await button("注册乘客账号").click();
      await field("用户名").fill(username);
      await field("密码").fill(password);
      await field("姓名").fill("认证界面测试");
      await field("手机号").fill("12");
      await field("身份证号").fill(identity);

      async function register() {
        const pending = request("POST", "/api/auth/register");
        await button("注册").click();
        return await pending;
      }

      const invalid = await register();
      assert.equal(invalid.status(), 400);
      const registerMessage = (await invalid.json()).msg;
      await page.locator(".auth-form-feedback").filter({ hasText: registerMessage }).waitFor();
      assert.equal(await field("密码").evaluate((input, value) => input.value === value, password), true);
      await field("手机号").fill("13900000001");
      const created = await register();
      assert.equal(created.status(), 200);
      assert.equal((await created.json()).code, 1);
      assert.deepEqual(Object.keys(created.request().postDataJSON()).sort(), ["identityNo", "mobile", "password", "realName", "username"]);
      await heading("登录海渡").waitFor();
      assert.equal(await field("用户名").evaluate((input, value) => input.value === value, username), true);
      assert.equal(await field("密码").inputValue(), "");

      await field("密码").fill("incorrect-password");
      await button("显示密码").click();
      assert.equal(await field("密码").getAttribute("type"), "text");
      assert.equal(await field("密码").inputValue(), "incorrect-password");
      await button("隐藏密码").click();
      assert.equal(await field("密码").getAttribute("type"), "password");

      let continueRequest;
      const deferred = new Promise(resolve => { continueRequest = resolve; });
      await page.route("**/api/auth/login", async route => { await deferred; await route.continue(); }, { times: 1 });
      const rejected = request("POST", "/api/auth/login");
      await button("登录").click();
      try {
        const loading = button("登录中…");
        await loading.waitFor();
        assert.equal(await loading.isDisabled(), true);
        assert.equal(await loading.getAttribute("aria-busy"), "true");
        assert.equal(await page.locator(".ocean-auth-exit").count(), 0);
      } finally {
        continueRequest();
      }
      const failure = await rejected;
      assert.equal(failure.status(), 401);
      const message = (await failure.json()).msg;
      await page.locator(".auth-form-feedback").filter({ hasText: message }).waitFor();
      assert.equal(await page.locator(".ocean-auth-exit").count(), 0);

      await login(username, password, "查询班次");
      await page.locator(".ocean-auth-exit").waitFor();
      await logout();
      console.log("PASS 真实注册、原生必填、后端格式验证、错误密码、加载、密码可见性、乘客跳转和退出");
    }

    for (const [username, password, destination] of [
      [process.env.OCEAN_TEST_PASSENGER, process.env.OCEAN_TEST_PASSWORD, "查询班次"],
      [process.env.OCEAN_TEST_CLERK, process.env.OCEAN_TEST_PASSWORD, "窗口售票"],
      ["ferry_admin", process.env.FERRY_ADMIN_PASSWORD, "班次管理"],
    ]) {
      if (!username || !password) continue;
      await login(username, password, destination);
      await logout();
      console.log(`PASS 登录 → ${destination} → 退出`);
    }
    await page.getByText("窗口乘客查询停航退款", { exact: true }).click();
    await field("船票编号").fill(randomUUID().replaceAll("-", ""));
    await field("乘客身份证号").fill("000000200001010000");
    const lookup = request("POST", "/api/notices/ticket-lookup");
    await button("查询退款").click();
    const result = await lookup;
    assert.equal(result.status(), 404);
    assert.deepEqual(Object.keys(result.request().postDataJSON()).sort(), ["identityNo", "ticketNo"]);
    await page.locator(".el-message--error").filter({ hasText: (await result.json()).msg }).waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS 认证页面结构、桌面/移动、注册切换、公开退款查询、浏览器运行时");
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error.message); process.exitCode = 1; });
