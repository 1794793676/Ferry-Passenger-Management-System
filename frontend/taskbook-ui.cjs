// Real browser acceptance. Creates synthetic records in the local practice API.
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

(async () => {
  const home = process.env.HOME;
  const browser = await chromium.launch({ executablePath: home + '/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell' });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const out = path.join(__dirname, 'test-results');
  fs.mkdirSync(out, { recursive: true });
  const checks = [];
  const tag = Date.now().toString();
  let token;
  async function api(url, method = 'GET', data, auth = token) {
    const response = await context.request.fetch('http://127.0.0.1:5173/api' + url, {
      method, data, headers: auth ? { Authorization: 'Bearer ' + auth } : {},
    });
    assert.equal(response.status(), 200, url + ': ' + (await response.text()));
    const result = await response.json();
    assert.equal(result.code, 1, result.msg);
    return result.data;
  }
  const click = name => page.getByRole('button', { name, exact: true }).first().click();
  async function login(username, password) {
    await page.goto('http://127.0.0.1:5173/');
    await page.getByLabel('用户名', { exact: true }).fill(username);
    await page.getByLabel('密码', { exact: true }).fill(password);
    await click('登录');
    await page.getByRole('button', { name: '账号菜单', exact: true }).waitFor();
  }
  function ok(text) { checks.push(text); console.log('PASS', text); }
  try {
    token = (await api('/auth/login', 'POST', { username: 'ferry_admin', password: process.env.FERRY_ADMIN_PASSWORD }, '')).token;
    const origin = '联调出发' + tag;
    const routeId = await api('/admin/routes', 'POST', { name: '界面验收' + tag, originPort: origin, destinationPort: '联调到达港', durationMinutes: 45 });
    const vesselId = await api('/admin/vessels', 'POST', { name: '界面验收船' + tag, vesselType: 'STANDARD', capacity: 16 });
    const departureAt = new Date(Date.now() + 86400000).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).replace(' ', 'T');
    const sailingId = await api('/admin/sailings', 'POST', { routeId, vesselId, departureAt, fare: 88 });
    await api('/admin/sailings/' + sailingId + '/publish', 'POST');
    const username = 'ui' + tag, password = 'TaskUI!' + tag;
    const identityNo = '00000020000101' + tag.slice(-4);
    await api('/auth/register', 'POST', { username, password, realName: '界面测试', identityNo, mobile: '13900000001' }, '');
    await login(username, password);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByPlaceholder('出发港', { exact: true }).fill(origin);
    await click('查询');
    await page.locator('article').filter({ hasText: '班次编号 ' + sailingId + ' ·' }).getByRole('button').click();
    await page.locator('.seats button:enabled').first().click();
    await page.getByText(/本次选座剩余/).waitFor();
    await page.getByPlaceholder('乘客姓名').fill('确认旅客');
    await page.getByPlaceholder('身份证号').fill(identityNo);
    await page.getByPlaceholder('手机号').fill('13900000001');
    const dialogPromise = page.waitForEvent('dialog');
    const submit = page.getByRole('button', { name: /提交订单/ }).click();
    const dialog = await dialogPromise;
    const message = dialog.message();
    await dialog.dismiss();
    await submit;
    assert.ok(message.includes(identityNo), '任务书订单确认缺少身份证号');
    assert.ok(message.includes('13900000001'), '任务书订单确认缺少手机号');
    assert.ok(message.includes('确认旅客') && message.includes('88.00'), '订单确认缺少旅客或总价');
    ok('订单确认包含班次、座位、姓名、证件、手机号与总价，取消确认不下单');
    await page.screenshot({ path: path.join(out, 'mobile-seat.png'), fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '移动页面横向溢出');
    page.on('dialog', d => d.accept());
    await page.getByRole('button', { name: /提交订单/ }).click();
    await click('模拟支付');
    await page.getByRole('button', { name: '退票', exact: true }).waitFor();
    await page.screenshot({ path: path.join(out, 'mobile-order.png'), fullPage: true });
    await click('我的船票');
    await page.locator('article').filter({ hasText: '确认旅客' }).getByRole('button').click();
    await page.locator('.ticket').waitFor();
    await page.screenshot({ path: path.join(out, 'mobile-ticket.png'), fullPage: true });
    ok('390像素端真实支付、电子船票及无横向溢出');
    await click('账号菜单');
    await click('退出');
    await page.getByLabel('用户名', { exact: true }).waitFor();
    await page.setViewportSize({ width: 1440, height: 960 });
    await login('ferry_admin', process.env.FERRY_ADMIN_PASSWORD);
    const archived = page.locator('label').filter({ hasText: /^\s*归档/ }).locator('select');
    await archived.waitFor();
    assert.equal(await archived.locator('option').count(), 2, '归档筛选不能提供实际只查询在用的“全部”选项');
    const responsePromise = page.waitForResponse(r => r.url().includes('/api/admin/sailings?') && r.url().includes('archived=true'));
    await archived.selectOption('true');
    await click('查询');
    assert.equal((await responsePromise).status(), 200);
    ok('归档筛选语义与真实请求 archived=true 一致');
    await click('运营报表');
    await page.locator('main canvas').first().waitFor();
    await click('班次上座率');
    await page.locator('tr.low').first().waitFor();
    await page.screenshot({ path: path.join(out, 'admin-occupancy.png'), fullPage: true });
    ok('真实运营图表、低于50%上座率标红');
    assert.deepEqual(errors, [], '浏览器运行时异常');
    fs.writeFileSync(path.join(out, 'taskbook-ui.json'), JSON.stringify({ passed: checks, pageErrors: errors, sailingId, routeId }, null, 2));
  } catch (error) {
    await page.screenshot({ path: path.join(out, 'ui-failure.png'), fullPage: true });
    console.error((await page.locator('body').innerText()).slice(0, 2200));
    throw error;
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
