const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

async function check() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (["warning", "error"].includes(message.type())) errors.push(message.text());
  });
  page.setDefaultTimeout(4000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const previewUrl = process.env.GLASS_PREVIEW_URL || "http://127.0.0.1:5173/design-system/preview/";

  try {
    await page.goto(previewUrl);
    await page.getByRole("heading", { name: "海洋液态玻璃" }).waitFor();

    const submitForm = button("提交预览表单");
    const field = page.getByLabel("显示名称");
    await submitForm.click();
    assert.equal(await field.evaluate((input) => input.validity.valueMissing), true);
    await field.fill("体验访客");
    await page.getByLabel("显示密度").selectOption("compact");
    await page.getByLabel("预览日期").fill("2026-12-03");
    await submitForm.click();
    await page.getByText("体验访客 · 紧凑 · 2026-12-03", { exact: true }).waitFor();
    assert.equal(await button("不可用").isDisabled(), true);
    assert.equal(await button("处理中").getAttribute("aria-busy"), "true");
    assert.equal(await button("处理中").isDisabled(), true);
    assert.equal(await page.getByLabel("错误输入示例").getAttribute("aria-invalid"), "true");

    const primary = button("主操作");
    await primary.hover({ position: { x: 12, y: 14 } });
    await page.waitForFunction(() => document.querySelector(".ocean-button--primary").style.getPropertyValue("--ocean-light-x") !== "");
    await primary.click();
    const message = page.getByText("已触发主操作", { exact: true });
    await message.waitFor();
    await page.waitForFunction(() => document.querySelector(".el-message")?.getAnimations().some(animation => animation.playState === "running"));
    await page.waitForFunction(() => document.querySelector(".el-message")?.className.includes("leave-active"));
    await page.locator(".el-message").waitFor({ state: "hidden" });
    assert.notEqual(await page.locator(".ocean-skeleton span").first().evaluate(el => getComputedStyle(el).animationName), "none");
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await page.locator(".ocean-skeleton span").first().evaluate((el) => getComputedStyle(el).animationName), "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });

    await page.getByRole("tab", { name: "概览" }).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.getByRole("tab", { name: "详情" }).getAttribute("aria-selected"), "true");
    await page.getByRole("tabpanel", { name: "详情" }).waitFor();

    const modalTrigger = button("打开弹窗");
    await modalTrigger.click();
    await page.getByRole("dialog", { name: "空间弹窗" }).waitFor();
    await page.waitForFunction(() => document.querySelector("dialog[open]")?.getAnimations().some(animation => animation.animationName === "ocean-dialog-in"));
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(await modalTrigger.evaluate((el) => el === document.activeElement), true);

    await button("打开抽屉").click();
    const drawer = page.getByRole("dialog", { name: "侧边抽屉" });
    await drawer.waitFor();
    await page.waitForFunction(() => document.querySelector("dialog[open]")?.getAnimations().some(animation => animation.animationName === "ocean-drawer-in"));
    await drawer.getByRole("button", { name: "关闭" }).click();
    await drawer.waitFor({ state: "hidden" });

    const confirmTrigger = button("打开确认");
    await confirmTrigger.click();
    const confirmation = page.getByRole("dialog", { name: "确认操作" });
    await confirmation.waitFor();
    const cancel = confirmation.getByRole("button", { name: "取消" });
    assert.equal(await cancel.evaluate((el) => el === document.activeElement), true);
    await cancel.click();
    await page.getByText("已取消确认", { exact: true }).waitFor();
    await confirmTrigger.click();
    await confirmation.getByRole("button", { name: "确认" }).click();
    await page.getByText("已确认操作", { exact: true }).waitFor();

    const hint = button("查看提示");
    await hint.focus();
    const tooltip = page.getByRole("tooltip");
    await tooltip.waitFor();
    assert.equal(await hint.getAttribute("aria-describedby"), await tooltip.getAttribute("id"));
    await page.keyboard.press("Escape");
    await tooltip.waitFor({ state: "hidden" });

    const pager = page.getByRole("navigation", { name: "分页" });
    assert.equal(await pager.getByRole("button", { name: "上一页" }).isDisabled(), true);
    await pager.getByRole("button", { name: "下一页" }).click();
    await pager.getByText("第 2 / 3 页").waitFor();
    await pager.getByRole("button", { name: "下一页" }).click();
    assert.equal(await pager.getByRole("button", { name: "下一页" }).isDisabled(), true);

    for (const [width, height] of [[1440, 960], [390, 844]]) {
      await page.setViewportSize({ width, height });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    assert.deepEqual(errors, []);
    console.log("PASS 组件预览、原生表单、按钮状态、键盘标签、弹层与焦点、提示、分页和响应式");
  } finally {
    await browser.close();
  }
}

check().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
