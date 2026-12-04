"""Exercise account maintenance against the isolated practice database."""
import os, secrets, requests

url = os.environ.get('FERRY_TEST_BASE', 'http://127.0.0.1:8082/api')
suffix = secrets.token_hex(4)
password = 'Practice!' + secrets.token_hex(12)


def call(method, path, data=None, token=None):
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    result = requests.request(method, url + path, json=data, headers=headers, timeout=10)
    assert result.status_code == 200, (path, result.status_code, result.json().get('msg'))
    return result.json()['data']


admin = call('POST', '/auth/login', dict(username='ferry_admin', password=os.environ['FERRY_ADMIN_PASSWORD']))['token']
name = 'team' + suffix
profile = dict(realName='资料验证', mobile='13900000002', identityNo='00000019990101' + str(secrets.randbelow(10000)).zfill(4))
uid = call('POST', '/admin/users', dict(**profile, username=name, password=password, role='CLERK'), admin)
path = '/admin/users/' + str(uid)
assert call('GET', '/admin/users?username=' + name + '&role=CLERK', token=admin)['total'] == 1
profile['realName'] = '资料更新'
call('PUT', path, profile, admin)
assert call('GET', path, token=admin)['realName'] == profile['realName']
for enabled in (False, True):
    call('PUT', path + '/status?enabled=' + str(enabled).lower(), token=admin)
    assert call('GET', path, token=admin)['enabled'] == enabled
new_password = 'Practice!' + secrets.token_hex(12)
call('PUT', path + '/password', dict(newPassword=new_password), admin)
clerk = call('POST', '/auth/login', dict(username=name, password=new_password))['token']
call('PUT', '/auth/me', dict(realName='窗口验证', mobile='13900000003'), clerk)
assert call('GET', '/auth/me', token=clerk)['realName'] == '窗口验证'
call('PUT', '/auth/me/password', dict(currentPassword=new_password, newPassword=password), clerk)
assert call('GET', '/admin/users?username='+name+'&role=CLERK&realName=窗口', token=admin)['total'] == 1
assert call('GET', '/admin/users?username='+name+'&role=CLERK&realName=不存在', token=admin)['total'] == 0
r = requests.put(url+'/auth/me/password', json=dict(currentPassword='wrong',newPassword=new_password), headers={'Authorization':'Bearer '+clerk})
assert r.status_code in (400,401,403)
for i in range(5):
    r = requests.post(url+'/auth/login', json=dict(username=name,password='wrong-password'))
    assert r.status_code == (429 if i==4 else 401), (i,r.status_code,r.text)
r = requests.post(url+'/auth/login', json=dict(username=name,password=password))
assert r.status_code == 429
call('PUT',path+'/password',dict(newPassword=new_password),admin)
assert call('POST','/auth/login',dict(username=name,password=new_password))['token']
print('姓名组合筛选、错误原密码拒绝、五次失败锁定、锁定中正确密码拒绝、重置解锁通过')
call('DELETE', path, token=admin)
assert call('GET', '/admin/users?username=' + name, token=admin)['total'] == 0
call('POST', '/auth/logout', token=admin)
print('账号新增、查询、修改、启停、重置密码、个人资料与密码修改、删除通过')


