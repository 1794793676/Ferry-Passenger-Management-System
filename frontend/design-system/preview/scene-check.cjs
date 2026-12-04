const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(4500);
    const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
    await page.goto(base);
    const scene = page.locator(".ocean-scene");
    await scene.waitFor();
    assert.equal(await scene.getAttribute("data-scene"), "immersive");
    assert.equal(await scene.evaluate(el => getComputedStyle(el).pointerEvents), "none");
    const canvas = scene.locator("canvas");
    const ambient = scene.locator(".ocean-ambient i");
    assert.equal(await ambient.count(), 4);
    assert.equal(await ambient.first().evaluate(node => getComputedStyle(node).animationDuration), "29s");
    const frame = () => canvas.evaluate(el => el.toDataURL());
    const first = await frame();
    await page.waitForFunction(value => document.querySelector(".ocean-scene canvas").toDataURL() !== value, first);

    await page.mouse.move(260, 285);
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--ocean-parallax-x") !== "");
    const form = page.locator("form.welcome-auth");
    await form.evaluate(element => Promise.allSettled(element.getAnimations().map(animation => animation.finished)));
    await form.hover({ position: { x: 10, y: 16 } });
    await form.waitFor({ state: "visible" });
    await page.waitForFunction(() => document.querySelector("form.welcome-auth").hasAttribute("data-ocean-lit"));
    assert.match(await form.evaluate(el => getComputedStyle(el, "::after").filter), /ocean-surface-displacement/);
    assert.equal(await form.evaluate(el => getComputedStyle(el).filter), "none");
    const login = page.getByRole("button", { name: "登录", exact: true });
    const before = await login.boundingBox();
    await login.hover({ position: { x: 8, y: 10 } });
    await page.waitForFunction(() => document.querySelector(".welcome-auth [data-ocean-magnetic]").style.getPropertyValue("--ocean-pull-x") !== "");
    assert.deepEqual(await login.boundingBox(), before);
    await page.waitForFunction(() => document.querySelector(".welcome-auth").style.getPropertyValue("--ocean-light-x") !== "");

    const toggle = page.getByRole("button", { name: "注册乘客账号", exact: true });
    await toggle.click();
    await page.getByRole("heading", { name: "乘客注册" }).waitFor();
    await page.locator(".ocean-shared-outline").waitFor();
    assert.equal(await form.count(), 1);
    assert.equal(await scene.count(), 1);
    await page.getByRole("button", { name: "返回登录", exact: true }).click();

    await login.click();
    await page.locator(".ocean-ripple").waitFor();
    await page.locator(".ocean-ripple").waitFor({ state: "detached" });

    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(await ambient.first().evaluate(node => getComputedStyle(node).animationPlayState), "paused");
    const hiddenFrame = await frame();
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 260)));
    assert.equal(await frame(), hiddenFrame);
    await page.evaluate(() => {
      Reflect.deleteProperty(document, "hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });

    if (process.env.OCEAN_TEST_PASSENGER && process.env.OCEAN_TEST_PASSWORD) {
      await scene.evaluate(el => { el.dataset.testIdentity = "original"; });
      await page.getByLabel("用户名", { exact: true }).fill(process.env.OCEAN_TEST_PASSENGER);
      await page.getByLabel("密码", { exact: true }).fill(process.env.OCEAN_TEST_PASSWORD);
      await login.click();
      await page.waitForFunction(() => document.querySelector("main")?.getAnimations().some(anim => anim.id === "ocean-page"));
      await page.waitForFunction(() => [...document.querySelectorAll("article[data-ocean-stagger]")].some(el => el.getAnimations().some(anim => anim.effect.getTiming().delay === 56)));
      assert.equal(await scene.getAttribute("data-scene"), "immersive");
      const card = page.locator("article[data-ocean-light]").first();
      await card.hover();
      await page.waitForFunction(() => getComputedStyle(document.querySelector("article[data-ocean-light]")).translate !== "none");
      await page.mouse.move(1, 1);
      await page.waitForFunction(() => getComputedStyle(document.querySelector("article[data-ocean-light]")).translate === "none");
      await page.getByRole("button", { name: "查看座位", exact: true }).first().click();
      await page.locator(".ocean-shared-outline").waitFor();
      const seat = page.locator(".seats button:enabled").first();
      try {
        const held = page.waitForResponse(response => response.url().endsWith("/hold") && response.request().method() === "PUT");
        await seat.click();
        await seat.locator(".ocean-ripple").waitFor();
        assert.equal((await held).status(), 200);
        await page.waitForFunction(() => document.querySelector(".seats button.primary")?.getAnimations().some(anim => anim.animationName === "ocean-seat-spring"));
      } finally {
        const released = page.waitForResponse(response => response.url().endsWith("/hold") && response.request().method() === "PUT"
          && response.request().postDataJSON()?.seatIds?.length === 0);
        await page.getByRole("button", { name: "← 返回列表", exact: true }).click();
        assert.equal((await released).status(), 200);
      }
      const navigator = page.getByRole("navigation", { name: "主要导航", exact: true });
      const initialMarker = await navigator.evaluate(el => el.style.getPropertyValue("--ocean-nav-rect"));
      await page.getByRole("button", { name: "我的订单", exact: true }).click();
      await page.waitForFunction(value => document.querySelector(".app-passenger-bar [data-ocean-nav]").style.getPropertyValue("--ocean-nav-rect") !== value, initialMarker);
      assert.equal(await scene.getAttribute("data-scene"), "abstract");
      assert.equal(await scene.getAttribute("data-test-identity"), "original");
      await navigator.evaluate(el => Promise.allSettled(el.querySelector(".ocean-nav-marker").getAnimations().map(animation => animation.finished)));
      assert.ok(Number(await canvas.evaluate(el => getComputedStyle(el).opacity)) < .25);
      await page.getByRole("button", { name: "详情", exact: true }).first().click();
      await page.locator(".ocean-shared-outline").waitFor();
      await page.getByRole("button", { name: "我的船票", exact: true }).click();
      await page.getByRole("button", { name: "详情", exact: true }).first().click();
      await page.locator(".ticket").waitFor();
      await page.locator(".ocean-shared-outline").waitFor();
      await page.getByRole("button", { name: "账号菜单", exact: true }).click();
      await page.getByRole("button", { name: "退出", exact: true }).click();
      console.log("PASS 真实乘客页面切换、错峰卡片、班次/订单/船票形变、选座水波与回弹、导航滑块和场景复用");
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => document.documentElement.dataset.oceanMotion === "reduced");
    const reducedFrame = await frame();
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 350)));
    assert.equal(await frame(), reducedFrame);
    assert.equal(await scene.locator(".ocean-ambient i").first().evaluate(node => getComputedStyle(node).animationName), "none");
    console.log("PASS 连续 Canvas 帧、四层环境光、装饰折射、共享指针、点击热区、注册形变、水波、后台暂停和减少动效");

    const fallback = await browser.newPage();
    await fallback.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (...args) {
        if (this.classList.contains("ocean-caustics")) return null;
        return getContext.apply(this, args);
      };
    });
    await fallback.goto(base);
    const surface = await fallback.locator(".welcome-auth").evaluate(panel => {
      // Simulate a browser omitting the progressive enhancement rules.
      let disabled = 0;
      for (const sheet of document.styleSheets) {
        for (let index = sheet.cssRules.length - 1; index >= 0; index--) {
          const rule = sheet.cssRules[index];
          if (rule instanceof CSSSupportsRule && /backdrop-filter|mask-composite/.test(rule.conditionText)) {
            sheet.deleteRule(index);
            disabled++;
          }
        }
      }
      return {
        disabled,
        fill: getComputedStyle(panel).backgroundColor,
        blur: getComputedStyle(panel).backdropFilter,
        displacement: getComputedStyle(panel, "::after").filter,
      };
    });
    assert.ok(surface.disabled >= 2);
    assert.equal(surface.fill, "rgb(240, 247, 252)");
    assert.equal(surface.blur, "none");
    assert.equal(surface.displacement, "none");
    await fallback.getByRole("button", { name: "注册乘客账号", exact: true }).click();
    await fallback.getByRole("heading", { name: "乘客注册" }).waitFor();
    await fallback.close();
    console.log("PASS Canvas 初始化失败和高级滤镜不可用的模拟降级");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
