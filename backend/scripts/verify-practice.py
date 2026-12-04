"""Run only against the local practice database. Creates synthetic records."""
import requests,os,secrets,datetime as dt,json
base=os.environ.get('FERRY_TEST_BASE', 'http://127.0.0.1:8082/api')
tag=secrets.token_hex(3)
pw='Demo!'+secrets.token_hex(10)
def call(t,p,b=None,m=None,status=200):
 r=requests.request(m or ('POST' if b is not None else 'GET'),base+p,json=b,headers={'Authorization':'Bearer '+t} if t else {},timeout=15)
 assert r.status_code==status,(p,r.status_code,r.text[:180])
 if status!=200:return
 if 'json' not in r.headers.get('Content-Type',''):return r.content
 j=r.json();assert j['code']==1,(p,j['msg'])
 return j['data']
def login(n,p):return call('','/auth/login',dict(username=n,password=p))['token']
a=login('ferry_admin',os.environ['FERRY_ADMIN_PASSWORD'])
def identity(i):return '00000020000101%04d'%((int(tag,16)+i)%10000)
def reg(n,i):return dict(username=n+tag,password=pw,realName='联调'+n,mobile='13800000001',identityNo=identity(i))
call('','/auth/register',reg('guest',0))
call(a,'/admin/users',dict(**reg('clerk',1),role='CLERK'))
p=login('guest'+tag,pw);c=login('clerk'+tag,pw)
call(p,'/admin/users',status=403)
route=call(a,'/admin/routes',dict(name='海湾快线'+tag,originPort='滨海港',destinationPort='明珠岛',durationMinutes=45))
ship=call(a,'/admin/vessels',dict(name='海星'+tag,vesselType='HIGH_SPEED',capacity=32))
ids=[]
for i in range(2):
 d=dt.datetime.now()+dt.timedelta(hours=4+i*3)
 s=call(a,'/admin/sailings',dict(routeId=route,vesselId=ship,departureAt=d.strftime('%Y-%m-%dT%H:%M:%S'),fare=80+i*10))
 call(a,f'/admin/sailings/{s}/publish',{})
 ids.append(s)
x,y=ids
fixture=os.environ.get('FERRY_TEST_FIXTURE')
if fixture:
 with os.fdopen(os.open(fixture, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as output:
  json.dump(dict(tag=tag,password=pw,ids=ids),output)
def seats(s):return call(p,f'/sailings/{s}')['seats']
print('班次',list(call(p,f'/sailings/{x}')))
def buy(i,counter=False):
 seat=seats(x)[i]['id']
 if not counter:call(p,f'/sailings/{x}/hold',dict(seatIds=[seat]),'PUT')
 o=call(c if counter else p,('/counter' if counter else '')+'/orders',dict(sailingId=x,passengers=[dict(seatId=seat,passengerName='测试旅客',identityNo=identity(10+i),mobile='13900000001')]))
 if counter:return o
 assert o['status']=='PENDING'
 print('订单',list(o))
 return call(p,f"/orders/{o['id']}/pay",{})
o=buy(0)
assert o['status']=='PAID'
v=call(p,f"/orders/{o['id']}/exchange",dict(sailingId=y,seatIds=[seats(y)[0]['id']]))
assert call(p,f"/orders/{v['id']}/refund",dict(reason='行程变化'))['status']=='REFUNDED'
print('支付、改签、退款通过')
o=buy(1)
t=call(c,f"/check-ins/lookup?sailingId={x}&number="+o['orderNo'])[0]['ticketNo']
b=dict(sailingId=x,ticketNo=t)
call(c,'/check-ins',b);call(c,'/check-ins',b,status=409)
ticket=call(p,'/tickets/'+t)
assert ticket['travelStatus']=='CHECKED_IN'
print('船票',list(ticket))
assert '二维码占位'.encode() in call(p,'/tickets/'+t+'/print')
g=buy(2,True)
call(c,f"/counter/orders/{g['id']}/refund",dict(reason='窗口退票'))
print('检票、重复拦截、打印、窗口售退通过')
for role,url in [(a,'/admin/reports'),(c,'/staff/reports/me')]:
 d=call(role,url);print({k:list(v[0]) if isinstance(v,list) and v else type(v).__name__ for k,v in d.items()} if isinstance(d,dict) else list(d[0]))
assert call(a,'/admin/reports/export').startswith(b'PK')
assert call(a,'/admin/reports/print')
from concurrent.futures import ThreadPoolExecutor
import time
call('','/auth/register',reg('other',2))
other=login('other'+tag,pw)
target=seats(y)[4]['id']
def race(t):
 return requests.put(base+f'/sailings/{y}/hold',json=dict(seatIds=[target]),headers={'Authorization':'Bearer '+t},timeout=10).status_code
with ThreadPoolExecutor(2) as pool:codes=list(pool.map(race,[p,other]))
assert sorted(codes)==[200,409],codes
winner=[p,other][codes.index(200)]
pending=call(winner,'/orders',dict(sailingId=y,passengers=[dict(seatId=target,passengerName='超时验证',identityNo=identity(24),mobile='13800000001')]))
assert (dt.datetime.fromisoformat(pending['paymentDeadline'])-dt.datetime.fromisoformat(pending['createdAt'])).total_seconds()==300
print('并发锁座通过，开始等待真实支付超时',flush=True)
near=call(a,'/admin/sailings',dict(routeId=route,vesselId=ship,departureAt=(dt.datetime.now()+dt.timedelta(minutes=80)).strftime('%Y-%m-%dT%H:%M:%S'),fare=100))
call(a,f'/admin/sailings/{near}/publish',{})
def counter(i):
 return call(c,'/counter/orders',dict(sailingId=near,passengers=[dict(seatId=seats(near)[i]['id'],passengerName='窗口验证',identityNo=identity(30+i))]))
g=counter(0)
refund=call(c,f"/counter/orders/{g['id']}/refund",dict(reason='临时调整'))
assert refund['tickets'][0]['refundAmount']==80
g=counter(1)
call(a,f'/admin/sailings/{near}/cancel',{})
assert call(c,f"/orders/{g['id']}")['tickets'][0]['refundAmount']==100
notice=call(c,'/notices')['records'][0]
call(c,f"/notices/{notice['id']}/read",None,'PUT')
assert call(c,'/notices')['records'][0]['readAt']
print('临近发船扣费、停航全退和通知已读通过',flush=True)
for _ in range(68):
 if call(winner,f"/orders/{pending['id']}")['status']=='CANCELLED':break
 time.sleep(5)
else:raise AssertionError('订单未自动取消')
assert race(other)==200
call(other,f'/sailings/{y}/hold',dict(seatIds=[]),'PUT')
print('真实超时取消及重新锁座通过')
for t in [a,p,c,other]:call(t,'/auth/logout',{})
print('PASS')

