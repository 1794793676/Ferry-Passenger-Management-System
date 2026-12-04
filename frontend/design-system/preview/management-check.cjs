const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const base = process.env.OCEAN_APP_URL || "http://127.0.0.1:5173";
const output = process.env.OCEAN_MANAGE_OUTPUT;
const baseline = process.env.OCEAN_MANAGE_BASELINE === "1";
const writes = process.env.OCEAN_MANAGE_WRITE === "1";
const ready = page => page.waitForFunction(() => !document.querySelector("main > fieldset")?.disabled);
const button = (scope, label) => scope.getByRole("button", { name: label, exact: true });
const field = (scope, label) => scope.getByLabel(label, { exact: true });
const request = (page, target, method = "GET") => page.waitForResponse(r =>
  new URL(r.url()).pathname === "/api" + target && r.request().method() === method);
const navigation = page => page.getByRole("navigation", { name: "主要导航" });
const rows = page => page.locator(baseline ? "main article" : "main .manage-table tbody tr");
const editor = page => baseline ? page.locator("main .panel") : page.locator("dialog.manage-drawer");

async function screenshot(page, name, sensitive = false) {
  if (!output) return;
  await page.evaluate(() => Promise.allSettled(document.querySelector(".manage-drawer[open]")?.getAnimations()
    .filter(animation => Number.isFinite(animation.effect?.getTiming().iterations)).map(animation => animation.finished) || []));
  const mask = [page.locator("[data-account-private], [data-manage-private], [data-order-private]")];
  if (sensitive) mask.push(page.locator("input"));
  if (sensitive && baseline) mask.push(page.locator("main article, main .panel p"));
  await page.screenshot({
    path: path.join(output, (baseline ? "before-" : "") + name + ".png"), mask, maskColor: "#d4edf7",
  });
}

async function login(page, username, password, endpoint) {
  await page.goto(base);
  await field(page, "用户名").fill(username);
  await field(page, "密码").fill(password);
  const incoming = request(page, endpoint);
  await button(page, "登录").click();
  const result = (await (await incoming).json()).data;
  await ready(page);
  return result;
}

async function nav(page, label, target) {
  const incoming = request(page, target);
  await button(navigation(page), label).click();
  const result = await incoming;
  assert.equal(result.status(), 200);
  await ready(page);
  return (await result.json()).data;
}

async function search(page, target, predicate) {
  const result = request(page, target);
  await button(page.locator("main"), "查询").click();
  const response = await result;
  assert.equal(response.status(), 200);
  if (predicate) predicate(new URL(response.url()).searchParams);
  await ready(page);
  return (await response.json()).data;
}

async function detail(page, row, target, action = "详情") {
  const incoming = request(page, target);
  await button(row, action).click();
  const result = await incoming;
  assert.equal(result.status(), 200);
  await editor(page).waitFor();
  await ready(page);
  return (await result.json()).data;
}

async function closeEditor(page, expectFocus) {
  if (baseline) await button(editor(page), "← 返回").click();
  else await page.keyboard.press("Escape");
  await editor(page).waitFor({ state: "hidden" });
  if (expectFocus && !baseline) await page.waitForFunction(label =>
    document.activeElement?.tagName === "BUTTON" && document.activeElement.textContent.trim() === label, expectFocus);
}

async function permission(page, endpoint, status) {
  const token = await page.evaluate(() => sessionStorage.ferry);
  const response = await page.request.get(base + "/api" + endpoint, { headers: { Authorization: "Bearer " + token } });
  assert.equal(response.status(), status);
}

async function readSuite(page, browser) {
  const traffic = [];
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    const url = new URL(response.url());
    if (!/^\/api\/(admin\/(sailings|routes|vessels|users)|orders)(\/|$)/.test(url.pathname)) return;
    const params = Object.fromEntries(url.searchParams);
    for (const key of ["username", "realName", "passengerName"]) if (key in params) params[key] = ":redacted";
    traffic.push({ path: url.pathname, method: response.request().method(), params, status: response.status() });
  });
  const active = await login(page, "ferry_admin", process.env.FERRY_ADMIN_PASSWORD, "/admin/sailings");
  assert.ok(active.records.length);
  const archive = baseline ? page.locator("main label").filter({ hasText: /^\s*归档/ }).locator("select") : field(page.locator("main"), "归档");
  assert.equal(await archive.inputValue(), "false");
  assert.deepEqual(await archive.locator("option").evaluateAll(options => options.map(option => option.value)), ["false", "true"]);
  if (!baseline) {
    assert.equal(await rows(page).count(), active.records.length);
    const first = await rows(page).first().innerText();
    for (const key of ["sailingNo", "routeName", "vesselName", "departureAt", "arrivalAt", "fare", "totalSeats", "availableSeats", "occupancyPct"]) {
      const value = active.records[0][key];
      if (value != null) assert.ok(first.includes(String(value).replace("T", " ").replace(/(:\d{2})\.\d+$/, "$1")), key);
    }
  }
  await screenshot(page, "sailings");
  const current = active.records[0];
  const oldDetail = await detail(page, rows(page).first(), "/admin/sailings/" + current.id);
  assert.equal(oldDetail.id, current.id);
  await screenshot(page, "sailing-detail");
  await closeEditor(page, "详情");
  if (active.total > 10) {
    const next = request(page, "/admin/sailings");
    await button(page, "下一页").click();
    assert.equal(new URL((await next).url()).searchParams.get("page"), "2");
    await ready(page);
  }
  await archive.selectOption("true");
  await search(page, "/admin/sailings", params => {
    assert.equal(params.get("archived"), "true");
    assert.equal(params.get("page"), "1");
  });
  await screenshot(page, "archived");
  for (const [label, target, file, filter, key] of [
    ["航线管理", "/admin/routes", "routes", "名称", "name"],
    ["船舶管理", "/admin/vessels", "vessels", "名称", "name"],
    ["用户管理", "/admin/users", "users", "用户名", "username"],
  ]) {
    const loaded = await nav(page, label, target);
    await screenshot(page, file, file === "users");
    const item = loaded.records[0];
    await field(page.locator("main"), filter).fill(item[key]);
    const filtered = await search(page, target, params => assert.equal(params.get(key), item[key]));
    const selected = rows(page).filter({ hasText: item[key] }).first();
    assert.equal(filtered.records[0].id, item.id);
    await detail(page, selected, target + "/" + item.id);
    await closeEditor(page, "详情");
  }
  const orders = await nav(page, "全部订单", "/orders");
  await screenshot(page, "orders");
  await detailOrder(page, orders.records[0]);
  const reload = request(page, "/orders");
  await button(page, "← 返回列表").click();
  await reload;
  await ready(page);
  await button(page, "已取消").click();
  await search(page, "/orders", params => assert.equal(params.get("status"), "CANCELLED"));
  const desktopTraffic = traffic.slice();
  if (!baseline) {
    const editable = await nav(page, "班次管理", "/admin/sailings");
    await detail(page, rows(page).first(), "/admin/sailings/" + editable.records[0].id, "编辑");
    await screenshot(page, "sailing-edit");
    await closeEditor(page, "编辑");
    await nav(page, "全部订单", "/orders");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await screenshot(page, "mobile-orders");
    await button(page, "打开导航").click();
    await nav(page, "班次管理", "/admin/sailings");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await screenshot(page, "mobile-sailings");
    await button(page, "批量排班").click();
    await screenshot(page, "mobile-batch");
    await closeEditor(page, "批量排班");
    await page.setViewportSize({ width: 1440, height: 960 });
    await nav(page, "航线管理", "/admin/routes");
    await button(page, "新增").click();
    await fillEditor(page, { 名称: "失联保留验证", 出发港: "验收甲港", 到达港: "验收乙港", "航程（分钟）": "35" });
    let abort;
    const pending = new Promise(resolve => { abort = resolve; });
    await page.route("**/api/admin/routes", async route => {
      await pending;
      await route.abort("failed");
    }, { times: 1 });
    await button(editor(page), "保存").click();
    try {
      const dismiss = button(editor(page), "关闭");
      await page.waitForFunction(() => document.querySelector("dialog.manage-drawer button[aria-label='关闭']")?.disabled);
      assert.equal(await dismiss.isDisabled(), true);
      await page.keyboard.press("Escape");
      assert.equal(await editor(page).isVisible(), true);
    } finally { abort(); }
    await page.locator(".el-message--error").waitFor();
    assert.equal(await field(editor(page), "名称").inputValue(), "失联保留验证");
    await closeEditor(page, "新增");
  }
  assert.deepEqual(errors, []);

  const clerk = await browser.newPage();
  try {
    await login(clerk, process.env.OCEAN_TEST_CLERK, process.env.OCEAN_TEST_PASSWORD, "/sailings");
    assert.equal(await button(navigation(clerk), "班次管理").count(), 0);
    for (const target of ["/admin/sailings", "/admin/routes", "/admin/vessels", "/admin/users"])
      await permission(clerk, target, 403);
  } finally { await clerk.close(); }
  if (output) fs.writeFileSync(path.join(output, (baseline ? "before-" : "") + "requests.json"), JSON.stringify(desktopTraffic, null, 2) + "\n");
  console.log("PASS 班次列表/归档/分页与详情、航线、船舶、用户、全部订单及售票员 403" + (baseline ? "（基线）" : ""));
}

async function detailOrder(page, order) {
  const response = request(page, "/orders/" + order.id);
  await button(rows(page).filter({ hasText: order.orderNo }), "详情").click();
  assert.equal((await response).status(), 200);
  await page.locator(".travel-order").waitFor();
}

async function saveForm(page, target, method, code = 200) {
  const result = request(page, target, method);
  await button(editor(page), "保存").click();
  const response = await result;
  assert.equal(response.status(), code, target.replace(/\d+/g, ":id"));
  const body = await response.json();
  if (code === 200) await editor(page).waitFor({ state: "hidden" });
  else {
    await page.locator(".el-message--error").filter({ hasText: body.msg }).waitFor();
    assert.equal(await editor(page).isVisible(), true);
  }
  await ready(page);
  return { data: body.data, sent: response.request().postDataJSON() };
}

async function mutate(page, row, label, target, method, code = 200, decline = false) {
  const dialog = page.waitForEvent("dialog").then(prompt => decline ? prompt.dismiss() : prompt.accept());
  const response = !decline && request(page, target, method);
  await button(row, label).click();
  await dialog;
  if (response) assert.equal((await response).status(), code);
  await ready(page);
}

async function fillEditor(page, fields) {
  for (const [key, value] of Object.entries(fields)) await field(editor(page), key).fill(value);
}

async function writeSuite(page) {
  const stamp = Date.now().toString(36);
  const routeName = "管理验收航线" + stamp;
  const shipName = "管理验收船" + stamp;
  const account = "manage" + stamp;
  const evidence = { route: [], vessel: [], sailing: [], user: [] };
  await login(page, "ferry_admin", process.env.FERRY_ADMIN_PASSWORD, "/admin/sailings");
  await nav(page, "航线管理", "/admin/routes");
  await button(page, "新增").click();
  await button(editor(page), "保存").click();
  assert.equal(await field(editor(page), "名称").evaluate(input => input.validity.valueMissing), true);
  await closeEditor(page, "新增");

  await button(page, "新增").click();
  await fillEditor(page, { 名称: routeName, 出发港: "验收东港", 到达港: "验收西港", "航程（分钟）": "40" });
  const route = await saveForm(page, "/admin/routes", "POST");
  assert.deepEqual(route.sent, { name: routeName, originPort: "验收东港", destinationPort: "验收西港", durationMinutes: 40 });
  const routeId = route.data;
  const routeRow = rows(page).filter({ hasText: routeName });
  await detail(page, routeRow, "/admin/routes/" + routeId, "编辑");
  await fillEditor(page, { 描述: "真实新增、编辑和批量排班回归" });
  await saveForm(page, "/admin/routes/" + routeId, "PUT");
  evidence.route.push("required", "cancel", "create", "edit");

  await nav(page, "船舶管理", "/admin/vessels");
  await button(page, "新增").click();
  await fillEditor(page, { 名称: shipName, 座位数: "12" });
  await field(editor(page), "船型").selectOption("STANDARD");
  const vessel = await saveForm(page, "/admin/vessels", "POST");
  assert.equal(vessel.sent.capacity, 12);
  const vesselId = vessel.data;
  const vesselRow = rows(page).filter({ hasText: shipName });
  await detail(page, vesselRow, "/admin/vessels/" + vesselId, "编辑");
  await fillEditor(page, { 座位数: "14" });
  await saveForm(page, "/admin/vessels/" + vesselId, "PUT");
  const equipped = await detail(page, vesselRow, "/admin/vessels/" + vesselId);
  assert.equal(equipped.seats.length, 14);
  assert.equal(await editor(page).locator(".manage-seat-map li").count(), 14);
  await screenshot(page, "vessel-seats");
  await closeEditor(page, "详情");
  evidence.vessel.push("create", "edit", "seat-detail");

  await nav(page, "班次管理", "/admin/sailings");
  const day = offset => new Date(Date.now() + 86400_000 * offset + 8 * 3600_000).toISOString().slice(0, 10);
  const choose = async () => {
    await field(editor(page), "航线").selectOption(String(routeId));
    await field(editor(page), "船舶").selectOption(String(vesselId));
  };
  await button(page, "新增").click();
  await choose();
  await fillEditor(page, { 发船时间: day(6) + "T10:00", "票价（元）": "88.5" });
  const single = await saveForm(page, "/admin/sailings", "POST");
  assert.equal(single.sent.departureAt, day(6) + "T10:00:00");
  assert.equal(single.sent.fare, 88.5);
  const singleId = single.data;
  const runBatch = async () => {
    await button(page, "批量排班").click();
    await choose();
    await fillEditor(page, { 起始日期: day(8), 结束日期: day(9), 每日发船时间: "10:30", "票价（元）": "90" });
  };
  await runBatch();
  await screenshot(page, "batch");
  const batch = await saveForm(page, "/admin/sailings/batch", "POST");
  assert.deepEqual(batch.sent, { routeId: String(routeId), vesselId: String(vesselId), startDate: day(8), endDate: day(9), departureTime: "10:30:00", fare: 90 });
  assert.equal(batch.data.length, 2);
  await runBatch();
  await saveForm(page, "/admin/sailings/batch", "POST", 409);
  assert.equal(await field(editor(page), "起始日期").inputValue(), day(8));
  await closeEditor(page, "批量排班");
  await field(page.locator("main"), "航线").selectOption(String(routeId));
  await field(page.locator("main"), "船舶").selectOption(String(vesselId));
  const sailingDate = field(page.locator("main"), "日期");
  await sailingDate.fill(day(6));
  const dated = await search(page, "/admin/sailings", params => {
    assert.equal(params.get("routeId"), String(routeId));
    assert.equal(params.get("vesselId"), String(vesselId));
    assert.equal(params.get("date"), day(6));
  });
  assert.deepEqual(dated.records.map(record => record.id), [singleId]);
  await sailingDate.fill("");
  const members = await search(page, "/admin/sailings");
  assert.equal(members.records.length, 3);
  const sailingRow = id => rows(page).filter({ has: page.getByText("编号 " + id, { exact: true }) });
  await detail(page, sailingRow(singleId), "/admin/sailings/" + singleId, "编辑");
  await fillEditor(page, { "票价（元）": "93.25" });
  await saveForm(page, "/admin/sailings/" + singleId, "PUT");
  await mutate(page, sailingRow(singleId), "发布", "/admin/sailings/" + singleId + "/publish", "POST");
  assert.match(await sailingRow(singleId).innerText(), /售票中/);
  await mutate(page, sailingRow(singleId), "取消班次", "/admin/sailings/" + singleId + "/cancel", "POST", 200, true);
  assert.match(await sailingRow(singleId).innerText(), /售票中/);
  evidence.sailing.push("single-create", "batch-create", "batch-conflict", "combined-filters", "edit", "publish", "dismiss-confirmation");

  await nav(page, "航线管理", "/admin/routes");
  await mutate(page, routeRow, "删除", "/admin/routes/" + routeId, "DELETE", 409);
  evidence.route.push("active-sailings-delete-rejected");
  await nav(page, "班次管理", "/admin/sailings");
  await field(page.locator("main"), "航线").selectOption(String(routeId));
  await search(page, "/admin/sailings");
  for (const id of [singleId, ...batch.data]) {
    await mutate(page, sailingRow(id), "取消班次", "/admin/sailings/" + id + "/cancel", "POST");
    await mutate(page, sailingRow(id), "归档", "/admin/sailings/" + id, "DELETE");
  }
  await field(page.locator("main"), "归档").selectOption("true");
  const archived = await search(page, "/admin/sailings");
  assert.ok(archived.records.some(row => row.id === singleId));
  evidence.sailing.push("cancel", "archive", "archived-filter");
  await nav(page, "航线管理", "/admin/routes");
  await mutate(page, routeRow, "删除", "/admin/routes/" + routeId, "DELETE");
  evidence.route.push("delete");
  await nav(page, "船舶管理", "/admin/vessels");
  await mutate(page, vesselRow, "删除", "/admin/vessels/" + vesselId, "DELETE");
  evidence.vessel.push("delete");

  await nav(page, "用户管理", "/admin/users");
  await button(page, "新增").click();
  assert.equal(await field(editor(page), "角色").locator('option[value="PASSENGER"]').isDisabled(), true);
  await fillEditor(page, { 用户名: account, 初始密码: "Cabin!" + stamp, 姓名: "验收账号", 手机号: "13900000001", 身份证号: "000000200001011234" });
  await field(editor(page), "角色").selectOption("CLERK");
  const user = await saveForm(page, "/admin/users", "POST");
  const userId = user.data;
  const userRow = rows(page).filter({ hasText: account });
  assert.match(await userRow.innerText(), /139\*\*\*\*0001/);
  await detail(page, userRow, "/admin/users/" + userId, "编辑");
  assert.equal(await field(editor(page), "角色").count(), 0);
  await fillEditor(page, { 姓名: "验收账号修改" });
  await saveForm(page, "/admin/users/" + userId, "PUT");
  await button(userRow, "修改密码").click();
  await fillEditor(page, { 新密码: "NewCabin!" + stamp });
  await saveForm(page, "/admin/users/" + userId + "/password", "PUT");
  await mutate(page, userRow, "禁用", "/admin/users/" + userId + "/status", "PUT");
  assert.match(await userRow.innerText(), /已禁用/);
  await mutate(page, userRow, "启用", "/admin/users/" + userId + "/status", "PUT");
  assert.match(await userRow.innerText(), /已启用/);
  await mutate(page, userRow, "删除", "/admin/users/" + userId, "DELETE");
  evidence.user.push("create-disabled-passenger-role", "edit", "reset-password", "disable", "enable", "delete");
  if (output) fs.writeFileSync(path.join(output, "write-evidence.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log("PASS 航线、船舶、班次、用户真实新增/编辑/删除，排班冲突及归档，账号密码与启禁用");
}

async function main() {
  if (output) fs.mkdirSync(output, { recursive: true });
  if (writes) assert.equal(new URL(base).hostname, "127.0.0.1");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(13000);
    if (writes) await writeSuite(page);
    else await readSuite(page, browser);
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; });
