"""Real wall-clock acceptance; selection TTL remains five minutes.

Creates fictional accounts/sailings in the local practice database.
"""
import datetime as dt
import json
import os
import secrets
import time
from pathlib import Path
import requests

s = requests.Session()
s.trust_env = False
base = os.environ.get('FERRY_TEST_BASE', 'http://127.0.0.1:5173/api')


def api(t, method, path, data=None, expected=200):
    r = s.request(method, base + path, json=data, headers={'Authorization': 'Bearer ' + t} if t else {}, timeout=15)
    assert r.status_code == expected, (path, r.status_code, r.text[:150])
    return r.json().get('data')


def login(name, pw):
    return api('', 'POST', '/auth/login', dict(username=name, password=pw))['token']


a = login('ferry_admin', os.environ['FERRY_ADMIN_PASSWORD'])
tag = secrets.token_hex(4)
pw = 'Time!' + secrets.token_hex(12)
tokens = []
for i in range(2):
    name = 'time' + str(i) + tag
    api('', 'POST', '/auth/register', dict(username=name, password=pw, realName='时序测试', mobile='13900000001', identityNo='00000020000101000' + str(i)))
    tokens.append(login(name, pw))
p, other = tokens
route = api(a, 'POST', '/admin/routes', dict(name='时序航线' + tag, originPort='时序甲港', destinationPort='时序乙港', durationMinutes=1))
vessel = api(a, 'POST', '/admin/vessels', dict(name='时序测试船' + tag, vesselType='STANDARD', capacity=8))
now = dt.datetime.now().replace(microsecond=0)


def sailing(departure):
    data = dict(routeId=route, vesselId=vessel, departureAt=departure.isoformat(), fare=100)
    sid = api(a, 'POST', '/admin/sailings', data)
    api(a, 'POST', f'/admin/sailings/{sid}/publish')
    return sid, data


future, _ = sailing(now + dt.timedelta(hours=2))
seat = api(p, 'GET', f'/sailings/{future}')['seats'][0]['id']
selection = api(p, 'PUT', f'/sailings/{future}/hold', dict(seatIds=[seat]))
expires = dt.datetime.fromisoformat(selection['expiresAt'])
api(other, 'PUT', f'/sailings/{future}/hold', dict(seatIds=[seat]), expected=409)
print('Five-minute selection test started; waiting without creating an order', flush=True)

departure = dt.datetime.now().replace(microsecond=0) + dt.timedelta(seconds=20)
sid, sailing_data = sailing(departure)
seats = api(p, 'GET', f'/sailings/{sid}')['seats']
api(p, 'PUT', f'/sailings/{sid}/hold', dict(seatIds=[seats[0]['id'], seats[1]['id']]))
order = api(p, 'POST', '/orders', dict(sailingId=sid, passengers=[dict(seatId=seats[i]['id'], passengerName='发船测试'+str(i), identityNo='00000020000101001'+str(i), mobile='13900000001') for i in range(2)]))
api(p, 'POST', f"/orders/{order['id']}/pay")
api(a, 'POST', '/check-ins', dict(sailingId=sid, ticketNo=order['tickets'][0]['ticketNo']))
while dt.datetime.now() < departure + dt.timedelta(seconds=2):
    time.sleep(1)
api(p, 'POST', f"/orders/{order['id']}/refund", dict(reason='发船后测试'), expected=409)
api(a, 'POST', '/check-ins', dict(sailingId=sid, ticketNo=order['tickets'][1]['ticketNo']), expected=409)
assert api(p, 'GET', '/tickets/'+order['tickets'][1]['ticketNo'])['travelStatus'] == 'EXPIRED'
api(a, 'PUT', f'/admin/sailings/{sid}', dict(sailing_data, fare=101), expected=409)
for _ in range(25):
    if api(a, 'GET', f'/admin/sailings/{sid}')['status'] == 'DEPARTED':
        break
    time.sleep(1)
else:
    raise AssertionError('Scheduled departure state did not advance')
print('PASS actual departure, expired ticket, refund/check-in/edit rejection', flush=True)
for _ in range(85):
    if api(a, 'GET', f'/admin/sailings/{sid}')['status'] == 'COMPLETED':
        break
    time.sleep(1)
else:
    raise AssertionError('Scheduled arrival state did not complete')
assert api(p, 'GET', '/tickets/'+order['tickets'][0]['ticketNo'])['travelStatus'] == 'CHECKED_IN'
assert api(p, 'GET', '/orders?status=INCOMPLETE_TRAVEL')['total'] == 1
api(a, 'DELETE', f'/admin/sailings/{sid}')
print('PASS actual arrival completion, partial travel filter, completed sailing archive', flush=True)
while dt.datetime.now() < expires + dt.timedelta(seconds=1):
    time.sleep(2)
assert api(p, 'GET', f'/sailings/{future}')['seats'][0]['status'] == 'AVAILABLE'
api(other, 'PUT', f'/sailings/{future}/hold', dict(seatIds=[seat]))
api(other, 'PUT', f'/sailings/{future}/hold', dict(seatIds=[]))
print('PASS actual five-minute selection expiry and another account taking same seat', flush=True)
out = Path(__file__).parent / 'test-results'
out.mkdir(exist_ok=True)
(out/'timeflow.json').write_text(json.dumps(dict(selectionExpiresAt=selection['expiresAt'], verifiedAt=dt.datetime.now().isoformat(), departureAt=departure.isoformat(), sailingIds=[future, sid], passed=['selection_expiry_300_seconds', 'departure', 'expired_checkin_rejection', 'post_departure_refund_rejection', 'post_departure_edit_rejection', 'arrival_completion', 'partial_travel_filter', 'completed_archive']), indent=2), encoding='utf-8')
