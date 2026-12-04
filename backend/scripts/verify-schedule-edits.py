"""Regression checks for route and vessel edits against a practice instance."""
import os, secrets, datetime, requests

base = os.environ.get('FERRY_TEST_BASE', 'http://127.0.0.1:8083/api')
def call(method, path, data=None, status=200):
    response = requests.request(method, base+path, json=data, headers=headers, timeout=10)
    assert response.status_code == status, (path,response.status_code,response.text[:200])
    return response.json().get('data')

headers = {}
token = call('POST','/auth/login',dict(username='ferry_admin',password=os.environ['FERRY_ADMIN_PASSWORD']))['token']
headers = {'Authorization':'Bearer '+token}
try:
    tag=secrets.token_hex(4)
    route=dict(name='编辑回归'+tag,originPort='甲港',destinationPort='乙港',durationMinutes=60)
    vessel=dict(name='编辑回归船'+tag,vesselType='STANDARD',capacity=100)
    r=call('POST','/admin/routes',route)
    v=call('POST','/admin/vessels',vessel)
    # No referenced sailings: both changes remain possible.
    route['durationMinutes']=90
    call('PUT',f'/admin/routes/{r}',route)
    vessel['capacity']=80
    call('PUT',f'/admin/vessels/{v}',vessel)
    departure=(datetime.datetime.now()+datetime.timedelta(days=3)).replace(microsecond=0)
    s=call('POST','/admin/sailings',dict(routeId=r,vesselId=v,departureAt=departure.isoformat(),fare=100))
    call('POST',f'/admin/sailings/{s}/publish')
    before=call('GET',f'/admin/sailings/{s}')
    assert len(before['seats'])==80
    for key,value in [('originPort','丙港'),('destinationPort','丙港'),('durationMinutes',120)]:
        call('PUT',f'/admin/routes/{r}',dict(route,**{key:value}),409)
    for capacity in (50,120):
        call('PUT',f'/admin/vessels/{v}',dict(vessel,capacity=capacity),409)
    route['description']='可以更新说明'
    vessel['description']='可以更新说明'
    call('PUT',f'/admin/routes/{r}',route)
    call('PUT',f'/admin/vessels/{v}',vessel)
    after=call('GET',f'/admin/sailings/{s}')
    assert after['seats']==before['seats']
    assert after['arrivalAt']==before['arrivalAt']
    assert after['originPort']=='甲港' and after['destinationPort']=='乙港'
    assert call('GET',f'/admin/vessels/{v}')['capacity']==80
    # Once the only sailing is cancelled, capacity may change.
    call('POST',f'/admin/sailings/{s}/cancel')
    vessel['capacity']=50
    call('PUT',f'/admin/vessels/{v}',vessel)
    assert len(call('GET',f'/admin/vessels/{v}')['seats'])==50
    assert len(call('GET',f'/admin/sailings/{s}')['seats'])==80
    # Archiving must not make old route information mutable.
    call('DELETE',f'/admin/sailings/{s}')
    call('PUT',f'/admin/routes/{r}',dict(route,destinationPort='丙港'),409)
    print('PASS route edit guards, vessel shrink/expansion guards, unchanged inventory and arrival, allowed description edits, cancelled capacity change, archived route protection')
finally:
    call('POST','/auth/logout')
