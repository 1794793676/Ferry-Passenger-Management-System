"""Read-only schema and data invariants for the configured local practice DB."""
import json
import os
from pathlib import Path
import subprocess

env = dict(os.environ, MYSQL_PWD=os.environ['FERRY_DB_PASSWORD'])
db = os.environ.get('FERRY_DB_NAME', 'ferry_terminal')
args = ['mysql', '--no-defaults', '--protocol=TCP', '-h', os.environ.get('FERRY_DB_HOST', '127.0.0.1'),
        '-P', os.environ.get('FERRY_DB_PORT', '33316'), '-u', os.environ.get('FERRY_DB_USER', 'ferry_local'),
        '--batch', '--skip-column-names', db]


def query(sql):
    r = subprocess.run(args, input=sql, text=True, capture_output=True, env=env, check=True)
    return [row.split('\t') for row in r.stdout.strip().splitlines()]


policy = query('SELECT selection_minutes,payment_minutes,max_tickets FROM booking_policy WHERE id=1;')[0]
assert policy == ['5', '5', '5'], policy
constraints = dict((k, int(v)) for k, v in query("SELECT constraint_type,COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() GROUP BY constraint_type;"))
assert all(constraints.get(k, 0) > 0 for k in ('PRIMARY KEY', 'FOREIGN KEY', 'UNIQUE', 'CHECK'))
tables = int(query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE';")[0][0])
views = int(query('SELECT COUNT(*) FROM information_schema.views WHERE table_schema=DATABASE();')[0][0])
assert tables == 14 and views >= 2, (tables, views)
invariants = {
    'duplicate_active_identity': "SELECT COUNT(*) FROM (SELECT sailing_id,identity_no FROM ticket WHERE active_flag=1 GROUP BY sailing_id,identity_no HAVING COUNT(*)>1) d;",
    'duplicate_active_seat': "SELECT COUNT(*) FROM (SELECT sailing_seat_id FROM ticket WHERE active_flag=1 GROUP BY sailing_seat_id HAVING COUNT(*)>1) d;",
    'ticket_seat_state_mismatch': "SELECT COUNT(*) FROM ticket t JOIN sailing_seat ss ON ss.id=t.sailing_seat_id WHERE t.active_flag=1 AND ((t.status='PENDING' AND ss.status<>'HELD') OR (t.status IN ('PAID','CHECKED_IN','COMPLETED') AND ss.status<>'SOLD'));",
    # 02-demo.sql seeds disabled accounts with SHA2(random bytes), not real passwords.
    'password_format_mismatch': "SELECT COUNT(*) FROM ferry_user WHERE password_hash NOT LIKE 'pbkdf2-sha256$%' AND NOT (enabled=0 AND password_hash REGEXP '^[0-9a-f]{64}$');",
    'duplicate_checkin': "SELECT COUNT(*) FROM (SELECT ticket_id FROM ticket_checkin GROUP BY ticket_id HAVING COUNT(*)>1) d;",
}
results = {name: int(query(sql)[0][0]) for name, sql in invariants.items()}
assert all(value == 0 for value in results.values()), results
result = dict(tables=tables, views=views, constraints=constraints, policy=policy, violations=results)
out = Path(__file__).parent/'test-results'
out.mkdir(exist_ok=True)
(out/'database.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(result, ensure_ascii=False))
print('PASS database schema, policy, active-ticket uniqueness, inventory, password format and check-in invariants')
