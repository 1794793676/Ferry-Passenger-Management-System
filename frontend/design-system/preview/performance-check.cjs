const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright-core");

const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const viewport = { width: 1440, height: 960 };

async function sample(page, scroll = false) {
  return page.evaluate(async scrollPage => {
    const frames = [];
    const tasks = [];
    let shifts = 0;
    const observe = (type, collect) => {
      const observer = new PerformanceObserver(list => list.getEntries().forEach(collect));
      observer.observe({ type });
      return observer;
    };
    const observers = [
      observe("longtask", entry => tasks.push(entry.duration)),
      observe("layout-shift", entry => { if (!entry.hadRecentInput) shifts += entry.value; }),
    ];
    const scrollArea = scrollPage ? document.querySelector("main .ocean-table-scroll") : null;
    let start;
    let previous;
    await new Promise(resolve => {
      function frame(now) {
        if (start === undefined) start = now;
        if (previous !== undefined) frames.push(now - previous);
        previous = now;
        if (scrollPage) {
          const progress = Math.min(1, (now - start) / 3000);
          window.scrollTo(0, progress * (document.documentElement.scrollHeight - innerHeight));
          if (scrollArea) scrollArea.scrollLeft = progress * scrollArea.scrollWidth;
        }
        if (now - start < 3000) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
    observers.forEach(observer => observer.disconnect());
    const total = frames.reduce((sum, value) => sum + value, 0);
    frames.sort((a, b) => a - b);
    const round = value => Math.round(value * 100) / 100;
    return {
      fps: round(frames.length * 1000 / total),
      p95FrameMs: round(frames[Math.floor(frames.length * .95)]),
      longestFrameMs: round(frames.at(-1)),
      framesOver25Ms: frames.filter(value => value > 25).length,
      longTasks: tasks.length,
      longestTaskMs: Math.max(0, ...tasks),
      layoutShift: round(shifts),
    };
  }, scroll);
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const system = await browser.newBrowserCDPSession();
    const { gpu } = await system.send("SystemInfo.getInfo");
    const page = await browser.newPage({ viewport });
    await page.addInitScript(() => {
      const paint = CanvasRenderingContext2D.prototype.putImageData;
      window.causticsPaints = 0;
      CanvasRenderingContext2D.prototype.putImageData = function (...args) {
        if (this.canvas.classList.contains("ocean-caustics")) window.causticsPaints++;
        return paint.apply(this, args);
      };
    });
    const cdp = await page.context().newCDPSession(page);
    let layers = [];
    cdp.on("LayerTree.layerTreeDidChange", data => { if (data.layers) layers = data.layers; });
    await cdp.send("LayerTree.enable");
    await cdp.send("Performance.enable");
    const counts = async () => {
      const { metrics } = await cdp.send("Performance.getMetrics");
      const lookup = Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
      return {
        taskSeconds: lookup.TaskDuration,
        scriptSeconds: lookup.ScriptDuration,
        layouts: lookup.LayoutCount,
      };
    };
    const measure = async (label, scroll = false) => {
      const before = await counts();
      const initialPaints = await page.evaluate(() => window.causticsPaints);
      const runs = [];
      for (let round = 0; round < 3; round++) runs.push(await sample(page, scroll));
      const after = await counts();
      return {
        label, runs, layers: layers.length || null, contentLayers: layers.length ? layers.filter(layer => layer.drawsContent).length : null,
        canvasCount: await page.locator("canvas").count(),
        causticsPaints: await page.evaluate(() => window.causticsPaints) - initialPaints,
        taskMs: Math.round((after.taskSeconds - before.taskSeconds) * 1000),
        scriptMs: Math.round((after.scriptSeconds - before.scriptSeconds) * 1000),
        layouts: after.layouts - before.layouts,
      };
    };
    const heap = async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      const { usedSize } = await cdp.send("Runtime.getHeapUsage");
      return { usedBytes: usedSize, ...await cdp.send("Memory.getDOMCounters") };
    };
    await page.goto(base);
    await page.locator(".welcome-auth").waitFor();
    const results = [await measure("login")];
    const navigator = page.getByRole("navigation", { name: "主要导航", exact: true });
    const navigate = async label => {
      await navigator.getByRole("button", { name: label, exact: true }).click();
      await page.getByRole("heading", { name: label, level: 1, exact: true }).waitFor();
    };
    await page.getByLabel("用户名", { exact: true }).fill("ferry_admin");
    await page.getByLabel("密码", { exact: true }).fill(process.env.FERRY_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await page.locator("main table").waitFor();
    results.push(await measure("sailing management scroll", true));
    await navigate("乘船检票");
    await page.locator(".ocean-scene[data-ocean-quiet]").waitFor();
    results.push(await measure("quiet check-in"));
    const visitReport = async () => {
      await navigate("运营报表");
      await page.locator(".report-details").waitFor();
    };
    await visitReport();
    results.push(await measure("report entry and scroll", true));
    await navigate("班次管理");
    await page.locator("main table").waitFor();
    const initial = await heap();
    const switchesMs = [];
    for (let index = 0; index < 6; index++) {
      const start = performance.now();
      await visitReport();
      await navigate("班次管理");
      await page.locator("main table").waitFor();
      switchesMs.push(Math.round(performance.now() - start));
      assert.equal(await page.locator("canvas").count(), 1);
    }
    const warmed = await heap();
    for (let index = 0; index < 6; index++) {
      await visitReport();
      await navigate("班次管理");
      await page.locator("main table").waitFor();
      assert.equal(await page.locator("canvas").count(), 1);
    }
    const final = await heap();
    const report = {
      chromium: browser.version(), viewport,
      renderer: gpu.auxAttributes?.glRenderer,
      compositing: gpu.featureStatus?.gpu_compositing,
      results, switchesMs, heapAfterGc: { initial, warmed, final },
    };
    const json = JSON.stringify(report, null, 2) + "\n";
    if (process.env.OCEAN_PERF_OUTPUT) fs.writeFileSync(process.env.OCEAN_PERF_OUTPUT, json);
    else process.stdout.write(json);
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error.message); process.exitCode = 1; });
