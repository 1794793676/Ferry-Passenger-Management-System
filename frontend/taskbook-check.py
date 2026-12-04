"""Task-book acceptance against the local practice API through Vite.

Creates synthetic business records. Credentials are read from the environment.
Run with NO_PROXY=127.0.0.1,localhost; never use against production.
"""
import datetime as dt
import json
import os
import secrets
import io
import zipfile
import xml.etree.ElementTree as ET
from decimal import Decimal
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import requests

BASE = os.environ.get('FERRY_TEST_BASE', 'http://127.0.0.1:5173/api')
session = requests.Session()
session.trust_env = False
tag = secrets.token_hex(5)
password = 'Task!' + secrets.token_hex(12)
checks = []


def call(token, method, path, data=None, expected=200):
    r = session.request(method, BASE + path, json=data,
                        headers={'Authorization': 'Bearer ' + token} if token else {}, timeout=15)
    assert r.status_code == expected, (method, path, r.status_code, r.text[:180])
    if expected != 200:
        return r
    if 'json' not in r.headers.get('content-type', ''):
        return r.content
    body = r.json()
    assert body['code'] == 1, (path, body.get('msg'))
    return body['data']


def ok(name):
    checks.append(name)
    print('PASS', name, flush=True)


def ident(i):
    return '00000020000101' + str((int(tag, 16) + i) % 10000).zfill(4)


def profile(i):
    return dict(username='tb' + str(i) + tag, password=password, realName='任务书测试' + str(i),
                mobile='13900000001', identityNo=ident(i))


def login(name, pw=password):
    return call('', 'POST', '/auth/login', dict(username=name, password=pw))['token']


a = login('ferry_admin', os.environ['FERRY_ADMIN_PASSWORD'])
for i in (1, 2):
    call('', 'POST', '/auth/register', profile(i))
call('', 'POST', '/auth/register', profile(1), expected=409)
call('', 'POST', '/auth/register', dict(profile(3), mobile='123'), expected=400)
p, other = login(profile(1)['username']), login(profile(2)['username'])
for i in (4, 5):
    call(a, 'POST', '/admin/users', dict(profile(i), role='CLERK'))
c, c2 = login(profile(4)['username']), login(profile(5)['username'])
assert call(p, 'GET', '/auth/me')['role'] == 'PASSENGER'
for t in (p, c):
    call(t, 'GET', '/admin/users', expected=403)
    call(t, 'GET', '/admin/reports', expected=403)
call(p, 'GET', '/check-ins?sailingId=1', expected=403)
ok('1 注册唯一性、手机号验证、默认乘客和管理/检票权限')

route = dict(name='任务书航线' + tag, originPort='任务甲港' + tag, destinationPort='任务乙港' + tag, durationMinutes=40)
rid = call(a, 'POST', '/admin/routes', route)
call(a, 'POST', '/admin/routes', route, expected=409)
vid = call(a, 'POST', '/admin/vessels', dict(name='任务书船' + tag, capacity=12, vesselType='STANDARD'))
now = dt.datetime.now().replace(microsecond=0)


def sailing(hours, fare=100):
    data = dict(routeId=rid, vesselId=vid, departureAt=(now + dt.timedelta(hours=hours)).isoformat(), fare=fare)
    sid = call(a, 'POST', '/admin/sailings', data)
    call(a, 'POST', f'/admin/sailings/{sid}/publish')
    return sid, data


x, xd = sailing(24)
y, yd = sailing(27, 120)
near, _ = sailing(.5)
call(a, 'POST', '/admin/sailings', dict(xd, departureAt=(now + dt.timedelta(hours=24, minutes=10)).isoformat()), expected=409)
detail = call(a, 'GET', f'/admin/sailings/{x}')
assert len(detail['seats']) == detail['totalSeats'] == 12
assert (dt.datetime.fromisoformat(detail['arrivalAt']) - dt.datetime.fromisoformat(detail['departureAt'])).total_seconds() == 2400
for path in (f'/admin/routes/{rid}', f'/admin/vessels/{vid}', f'/admin/sailings/{x}'):
    call(a, 'DELETE', path, expected=409)
searched = call(p, 'GET', '/sailings?originPort=' + route['originPort'] + '&destinationPort=' + route['destinationPort'] + '&date=' + xd['departureAt'][:10])
assert x in [s['id'] for s in searched['records']]
assert call(a, 'GET', f'/admin/routes/{rid}')['sailings']
ok('2 航线去重、船舶时间冲突、座位初始化、到达时间、搜索及删除保护')


def seats(sid):
    return call(p, 'GET', f'/sailings/{sid}')['seats']


def order(t, sid, indexes, person, counter=False):
    selected = [seats(sid)[i]['id'] for i in indexes]
    if not counter:
        hold = call(t, 'PUT', f'/sailings/{sid}/hold', dict(seatIds=selected))
        ttl = (dt.datetime.fromisoformat(hold['expiresAt']) - dt.datetime.now()).total_seconds()
        assert 290 < ttl <= 301, ttl
    return call(t, 'POST', '/counter/orders' if counter else '/orders', dict(sailingId=sid, passengers=[
        dict(seatId=seat, passengerName='任务旅客' + str(person + i), identityNo=ident(person + i), mobile='13900000001')
        for i, seat in enumerate(selected)]))


call(p, 'PUT', f'/sailings/{x}/hold', dict(seatIds=[s['id'] for s in seats(x)[:6]]), expected=400)
o = order(p, x, [0, 1], 20)
assert o['status'] == 'PENDING' and o['totalAmount'] == 200
call(c, 'POST', '/check-ins', dict(sailingId=x, ticketNo=o['tickets'][0]['ticketNo']), expected=409)
call(other, 'GET', f"/orders/{o['id']}", expected=404)
call(c2, 'GET', f"/orders/{o['id']}", expected=404)
call(p, 'POST', f"/orders/{o['id']}/cancel")
assert seats(x)[0]['status'] == 'AVAILABLE'
ok('3 五张限制、五分钟选座、多人金额、未支付拒绝检票、跨账号隔离及主动取消释放')

o = order(p, x, [0, 1], 30)
paid = call(p, 'POST', f"/orders/{o['id']}/pay")
assert paid['status'] == 'PAID'
call(a, 'PUT', f'/admin/sailings/{x}', dict(xd, fare=101), expected=409)
duplicate = seats(x)[2]['id']
call(other, 'PUT', f'/sailings/{x}/hold', dict(seatIds=[duplicate]))
call(other, 'POST', '/orders', dict(sailingId=x, passengers=[dict(seatId=duplicate, passengerName='重复身份', identityNo=ident(30), mobile='13900000001')]), expected=409)
assert call(other, 'GET', f'/orders?sailingId={x}')['total'] == 0
call(other, 'PUT', f'/sailings/{x}/hold', dict(seatIds=[]))
assert seats(x)[2]['status'] == 'AVAILABLE'
changed = call(p, 'POST', f"/orders/{o['id']}/exchange", dict(sailingId=y, seatIds=[s['id'] for s in seats(y)[:2]]))
assert changed['totalAmount'] == 240 and changed['fareDifference'] == 40
assert call(p, 'GET', f"/orders/{o['id']}")['status'] == 'EXCHANGED'
assert all(s['status'] == 'AVAILABLE' for s in seats(x)[:2])
refunded = call(p, 'POST', f"/orders/{changed['id']}/refund", dict(reason='任务书回归'))
assert all(t['refundAmount'] == 120 and t['fee'] == 0 for t in refunded['tickets'])
assert all(s['status'] == 'AVAILABLE' for s in seats(y)[:2])
call(c, 'POST', '/check-ins', dict(sailingId=y, ticketNo=refunded['tickets'][0]['ticketNo']), expected=409)
ok('3 一人一班一票、失败回滚、有效订单禁改、多人改签差价及全退释放')

o = order(p, x, [0, 1], 40)
paid = call(p, 'POST', f"/orders/{o['id']}/pay")
tno = paid['tickets'][0]['ticketNo']
call(c, 'POST', '/check-ins', dict(sailingId=y, ticketNo=tno), expected=409)
preview = call(c, 'GET', f"/check-ins/lookup?sailingId={x}&number={o['orderNo']}")
assert len(preview) == 2 and all(t['eligible'] for t in preview)
call(c, 'POST', '/check-ins', dict(sailingId=x, ticketNo=tno))
call(c, 'POST', '/check-ins', dict(sailingId=x, ticketNo=tno), expected=409)
call(p, 'POST', f"/orders/{o['id']}/exchange", dict(sailingId=y, seatIds=[s['id'] for s in seats(y)[:2]]), expected=409)
stats = call(c, 'GET', f'/check-ins/statistics?sailingId={x}')
assert stats['soldCount'] == 2 and stats['checkedCount'] == 1 and stats['uncheckedCount'] == 1
assert call(c, 'GET', f'/check-ins?sailingId={x}')['records'][0]['inspectorName']
assert call(p, 'GET', '/tickets/' + tno)['travelStatus'] == 'CHECKED_IN'
call(other, 'GET', '/tickets/' + tno, expected=404)
assert '二维码占位'.encode() in call(p, 'GET', '/tickets/' + tno + '/print')
ok('4 非本班次/重复检票拒绝、订单查票、逐票状态、统计、记录和票面')

cw = order(c, near, [0], 50, True)
call(c2, 'GET', f"/orders/{cw['id']}", expected=404)
call(p, 'GET', f"/orders/{cw['id']}", expected=404)
call(a, 'GET', f"/orders/{cw['id']}")
call(c, 'POST', f"/orders/{cw['id']}/exchange", dict(sailingId=y, seatIds=[seats(y)[0]['id']]), expected=403)
refund = call(c, 'POST', f"/counter/orders/{cw['id']}/refund", dict(reason='临近发船'))
assert refund['tickets'][0]['refundAmount'] == 80 and refund['tickets'][0]['fee'] == 20
near_order = order(p, near, [0], 51)
call(p, 'POST', f"/orders/{near_order['id']}/pay")
call(p, 'POST', f"/orders/{near_order['id']}/exchange", dict(sailingId=y, seatIds=[seats(y)[0]['id']]), expected=409)
guest = order(c, near, [1], 52, True)
call(a, 'POST', f'/admin/sailings/{near}/cancel')
assert call(c, 'GET', f"/orders/{guest['id']}")['tickets'][0]['refundAmount'] == 100
notice = call('', 'POST', '/notices/ticket-lookup', dict(ticketNo=guest['tickets'][0]['ticketNo'], identityNo=ident(52)))
assert notice['refundAmount'] == 100
call(a, 'DELETE', f'/admin/sailings/{near}')
assert near in [s['id'] for s in call(a, 'GET', f'/admin/sailings?archived=true&routeId={rid}')['records']]
ok('3/4 售票员本人订单隔离、两小时内扣费、一小时内禁改签、停航全退通知及归档')

today = now.date().isoformat()
report = call(a, 'GET', f'/admin/reports?routeId={rid}&startDate={today}&endDate={today}')
summary = report['summary'][0]
# 2x100 sale -> +40 change -> 240 refund; 2x100 sale kept;
# counter 100 -> 80 refund; passenger 100 + counter 100 -> cancellation refunds 200.
assert summary['saleAmount'] == 700, summary
assert summary['refundAmount'] == 520 and summary['changeAmount'] == 40, summary
assert summary['netIncome'] == 220, summary
assert sum(Decimal(str(r['netIncome'])) for r in report['dailySales']) == 220
assert sum(Decimal(str(r['netIncome'])) for r in report['routes']) == 220
departure_day = xd['departureAt'][:10]
occupancy = call(a, 'GET', f'/admin/reports?routeId={rid}&startDate={departure_day}&endDate={departure_day}')
assert occupancy['occupancy'] and all(r['lowOccupancy'] for r in occupancy['occupancy'])
row = next(r for r in occupancy['occupancy'] if r['sailingId'] == x)
assert row['soldSeats'] == 2 and abs(float(row['occupancyPct']) - 100 * 2 / 12) < .01
for period in ('WEEK', 'MONTH'):
    assert call(a, 'GET', f'/admin/reports?routeId={rid}&period={period}&startDate={today}&endDate={today}')['summary'][0]['netIncome'] == 220
personal = call(c2, 'GET', '/staff/reports/me')
assert personal['totals']['saleAmount'] == 0
staff_totals = call(c, 'GET', '/staff/reports/me')['totals']
assert staff_totals['saleAmount'] == 200 and staff_totals['refundAmount'] == 180 and staff_totals['netIncome'] == 20, staff_totals
export = call(a, 'GET', f'/admin/reports/export?routeId={rid}&startDate={today}&endDate={today}')
with zipfile.ZipFile(io.BytesIO(export)) as workbook:
    ns = {'x': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    strings = [''.join(si.itertext()) for si in ET.fromstring(workbook.read('xl/sharedStrings.xml')).findall('x:si', ns)]
    rows = ET.fromstring(workbook.read('xl/worksheets/sheet1.xml')).findall('x:sheetData/x:row', ns)
    def values(row):
        return [strings[int(cell.find('x:v', ns).text)] if cell.get('t') == 's' else Decimal(cell.find('x:v', ns).text) for cell in row]
    exported_summary = dict(zip(values(rows[0]), values(rows[1])))
    assert exported_summary['saleAmount'] == 700 and exported_summary['netIncome'] == 220, exported_summary
assert b'<table' in call(a, 'GET', '/admin/reports/print')
ok('5 独立航线销售700/退款520/改签40/净收入220核账、日周月、低上座率、个人业绩和导出打印')

race_route = call(a, 'POST', '/admin/routes', dict(route, name='并发出票' + tag))
race_ship = call(a, 'POST', '/admin/vessels', dict(name='并发出票船' + tag, vesselType='STANDARD', capacity=4))
race_sailing = call(a, 'POST', '/admin/sailings', dict(routeId=race_route, vesselId=race_ship,
    departureAt=(now + dt.timedelta(days=2)).isoformat(), fare=100))
call(a, 'POST', f'/admin/sailings/{race_sailing}/publish')
race_seat = seats(race_sailing)[0]['id']


def simultaneous_sale(pair):
    t, person = pair
    with requests.Session() as client:
        client.trust_env = False
        return client.post(BASE + '/counter/orders', headers={'Authorization': 'Bearer ' + t}, json=dict(
            sailingId=race_sailing, passengers=[dict(seatId=race_seat, passengerName='并发旅客', identityNo=ident(person))]), timeout=15).status_code


with ThreadPoolExecutor(max_workers=2) as pool:
    codes = list(pool.map(simultaneous_sale, [(c, 70), (c2, 71)]))
assert sorted(codes) == [200, 409], codes
assert call(a, 'GET', f'/admin/sailings/{race_sailing}')['soldSeats'] == 1
assert call(a, 'GET', f'/orders?sailingId={race_sailing}')['total'] == 1
ok('3 两售票员同时向同一座位出票，仅一单成功，库存与订单均只有一份')

call(p, 'POST', '/auth/logout')
call(p, 'GET', '/auth/me', expected=401)
ok('1 退出后原令牌失效')
out = Path(__file__).parent / 'test-results'
out.mkdir(exist_ok=True)
(out / 'taskbook-api.json').write_text(json.dumps(dict(base=BASE, tag=tag, routeId=rid,
    sailingIds=[x, y, near], passed=checks, totals=summary), ensure_ascii=False, indent=2), encoding='utf-8')
print('ALL PASS', len(checks))
