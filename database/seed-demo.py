#!/usr/bin/env python3
"""Create or extend the dedicated local MySQL course demo database."""

import argparse
import configparser
import datetime as dt
import gzip
import hashlib
from pathlib import Path
import re
import secrets
import shutil
import stat
import subprocess
import tempfile
import uuid
from base64 import b64encode
from decimal import Decimal
from zoneinfo import ZoneInfo

import pymysql


DATABASE = "ferry_demo"
ZONE = ZoneInfo("Asia/Shanghai")
MIGRATIONS = (1, 3, 4, 5, 6, 7)
SOURCE = Path(__file__).resolve().parents[1] / "backend/sky-server/src/main/resources/db/ferry"
# Each sequence alternates outbound and return trips so the vessel ends at its home port.
LOOPS = (
    ("东海岛", "霞山码头", "东海岛码头", 40, 36),
    ("硇洲岛", "东南码头", "硇洲岛码头", 45, 42),
    ("特呈岛", "霞山码头", "特呈岛码头", 25, 28),
    ("海湾观光", "海湾码头", "滨海码头", 30, 48),
)
FLEET = (
    ("海渡一号", "STANDARD", 64, 0, (800, 930, 1330, 1500)),
    ("海渡二号", "STANDARD", 48, 1, (930, 1100)),
    ("海鸥号", "HIGH_SPEED", 40, 2, (800, 930)),
    ("海风号", "STANDARD", 56, 2, (1500, 1630)),
    ("蓝湾号", "LUXURY", 48, 3, (1330, 1500)),
    ("海蓝之星", "HIGH_SPEED", 56, 0, (1630, 1800)),
)


def mysql_command(binary, config, *args):
    return [binary, f"--defaults-file={config}", "--protocol=TCP", "--host=127.0.0.1",
            "--default-character-set=utf8mb4", *args]


def initialize_schema(config):
    for version in MIGRATIONS:
        migration, = SOURCE.glob(f"{version:02d}-*.sql")
        sql = re.sub(r"\bferry_terminal\b", DATABASE, migration.read_text(encoding="utf-8"))
        subprocess.run(mysql_command("mysql", config), input=sql.encode(), check=True,
                       stdout=subprocess.DEVNULL)


def backup(config, directory):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    stamp = dt.datetime.now(ZONE).strftime("%Y%m%d-%H%M%S")
    with tempfile.NamedTemporaryFile(prefix=f"{DATABASE}-{stamp}-", suffix=".sql.gz",
                                     dir=directory, delete=False) as output:
        path = Path(output.name)
        try:
            with subprocess.Popen(mysql_command(
                "mysqldump", config, "--single-transaction", "--no-tablespaces",
                "--set-gtid-purged=OFF", "--column-statistics=0", DATABASE,
            ), stdout=subprocess.PIPE) as source:
                with gzip.GzipFile(fileobj=output, mode="wb") as compressed:
                    shutil.copyfileobj(source.stdout, compressed)
                if source.wait() != 0:
                    raise RuntimeError("数据库备份失败")
            output.flush()
            with gzip.open(path, "rb") as restored:
                while restored.read(131072):
                    pass
        except BaseException:
            path.unlink(missing_ok=True)
            raise
    with path.open("rb") as saved:
        digest = hashlib.file_digest(saved, "sha256").hexdigest()
    print(f"备份 {path}（gzip 校验通过，SHA256 {digest}）")


def password_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600_000)
    return "pbkdf2-sha256$" + b64encode(salt).decode() + "$" + b64encode(digest).decode()


def account(cursor, username, role, label, number):
    password = {"admin": "Admin@2026", "clerk": "Clerk@2026", "guest": "Guest@2026"}.get(username)
    cursor.execute("""INSERT INTO ferry_user
        (username,password_hash,real_name,mobile,identity_no,role)
        VALUES (%s,%s,%s,%s,%s,%s)""",
        (username, password_hash(password or secrets.token_urlsafe(24)), label,
         f"130000{number:05d}", f"00000020000101{number:04d}", role))
    return cursor.lastrowid


def create_reference_data(cursor):
    account(cursor, "admin", "ADMIN", "海渡管理员", 1)
    for number in range(3):
        account(cursor, "clerk" if number == 0 else f"clerk{number + 1}", "CLERK",
                f"海渡售票员{number + 1}", number + 2)
    for number in range(24):
        account(cursor, "guest" if number == 0 else f"guest{number + 1:02d}", "PASSENGER",
                f"演示旅客{number + 1:02d}", number + 5)
    for name, origin, destination, minutes, _ in LOOPS:
        for suffix, start, end in (("", origin, destination), ("返程", destination, origin)):
            cursor.execute("""INSERT INTO ferry_route
                (name,origin_port,destination_port,duration_minutes,description) VALUES (%s,%s,%s,%s,%s)""",
                (name + "航线" + suffix, start, end, minutes, "课程演示航线"))
    for name, kind, capacity, _, _ in FLEET:
        cursor.execute("INSERT INTO vessel (name,vessel_type,capacity,description) VALUES (%s,%s,%s,%s)",
                       (name, kind, capacity, "课程演示客船"))
        vessel = cursor.lastrowid
        cursor.executemany("INSERT INTO vessel_seat(vessel_id,seat_no) VALUES (%s,%s)",
                           [(vessel, f"{index // 4 + 1}{'ABCD'[index % 4]}") for index in range(capacity)])


def create_order(cursor, sailing, seat, passenger, clerk, fare, departure, outcome, cancellation_operator=None,
                 changed_at=None):
    buyer, label, mobile, identity = passenger
    created = changed_at or departure - dt.timedelta(hours=3, minutes=20)
    deadline = created + dt.timedelta(minutes=5)
    immediate = clerk is not None or changed_at is not None
    payment = created if immediate else created + dt.timedelta(minutes=1)
    cursor.execute("""INSERT INTO booking_order
        (order_no,sailing_id,buyer_id,seller_id,status,total_amount,created_at,payment_deadline,paid_at)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        ("O" + uuid.uuid4().hex, sailing, None if clerk else buyer, clerk,
         outcome, fare, created, created if immediate else deadline, payment))
    order = cursor.lastrowid
    state = "PAID" if outcome == "INCOMPLETE_TRAVEL" else outcome
    cursor.execute("""INSERT INTO ticket
        (ticket_no,order_id,sailing_id,sailing_seat_id,passenger_name,identity_no,mobile,fare,status)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        (uuid.uuid4().hex, order, sailing, seat, label, identity, mobile, fare, state))
    ticket = cursor.lastrowid
    if outcome in ("COMPLETED", "INCOMPLETE_TRAVEL"):
        cursor.execute("UPDATE sailing_seat SET status='SOLD',order_id=%s WHERE id=%s", (order, seat))
    if outcome == "REFUNDED":
        refunded = departure - dt.timedelta(minutes=90)
        fee = Decimal(0) if cancellation_operator else fare * Decimal(".20")
        cursor.execute("""INSERT INTO ticket_refund
            (ticket_id,operator_id,reason,refund_amount,fee,refunded_at,refund_type)
            VALUES (%s,%s,%s,%s,%s,%s,%s)""",
            (ticket, cancellation_operator or clerk or buyer, "班次取消，全额退款" if cancellation_operator else "行程调整",
             fare - fee, fee, refunded, "SAILING_CANCELLED" if cancellation_operator else "VOLUNTARY"))
    return order, ticket


def create_history(cursor, sailing, number, inventory, departure, fare, sequence, cancellation_operator, people, staff):
    for index, seat in enumerate(inventory[:3]):
        buyer = people[0] if index == 0 else people[1 + (sequence + index) % (len(people) - 2)]
        clerk = staff[sequence % len(staff)] if index == 1 else None
        if cancellation_operator or (index == 2 and sequence % 5 == 0):
            outcome = "REFUNDED"
        elif index == 2 and sequence % 7 == 0:
            outcome = "INCOMPLETE_TRAVEL"
        else:
            outcome = "COMPLETED"
        order, ticket = create_order(cursor, sailing, seat, buyer, clerk, fare, departure, outcome, cancellation_operator)
        if outcome == "COMPLETED":
            cursor.execute("INSERT INTO ticket_checkin(ticket_id,inspector_id,checked_at) VALUES (%s,%s,%s)",
                           (ticket, staff[(sequence + index) % len(staff)], departure - dt.timedelta(minutes=12)))
        if cancellation_operator:
            recipient = clerk or buyer[0]
            refunded = departure - dt.timedelta(minutes=90)
            cursor.execute("""INSERT INTO user_notice(user_id,order_id,message,created_at)
                VALUES (%s,%s,%s,%s)""", (recipient, order, f"班次 {number} 已取消，订单已全额退款", refunded))


def create_history_change(cursor, original, replacement, passenger, inspector):
    old_sailing, old_seat, old_fare, old_departure = original
    new_sailing, new_seat, new_fare, new_departure = replacement
    changed = old_departure - dt.timedelta(hours=2)
    _, old_ticket = create_order(cursor, old_sailing, old_seat, passenger, None, old_fare,
                                 old_departure, "EXCHANGED")
    _, new_ticket = create_order(cursor, new_sailing, new_seat, passenger, None, new_fare,
                                 new_departure, "COMPLETED", changed_at=changed)
    cursor.execute("""INSERT INTO ticket_change(old_ticket_id,new_ticket_id,operator_id,fare_difference,changed_at)
        VALUES (%s,%s,%s,%s,%s)""", (old_ticket, new_ticket, passenger[0], new_fare - old_fare, changed))
    cursor.execute("INSERT INTO ticket_checkin(ticket_id,inspector_id,checked_at) VALUES (%s,%s,%s)",
                   (new_ticket, inspector, new_departure - dt.timedelta(minutes=12)))


def create_schedule(cursor, now, first_run):
    cursor.execute("""SELECT id,real_name,mobile,identity_no FROM ferry_user
        WHERE username='guest' OR username REGEXP '^guest[0-9]{2}$' ORDER BY id""")
    people = cursor.fetchall()
    cursor.execute("SELECT id FROM ferry_user WHERE username IN ('clerk','clerk2','clerk3') ORDER BY id")
    staff = [row[0] for row in cursor.fetchall()]
    cursor.execute("SELECT id FROM ferry_user WHERE username='admin' AND role='ADMIN'")
    admin = cursor.fetchone()[0]
    now_local = now.replace(tzinfo=None)
    added = history = 0
    for ship_index, (ship, _, capacity, loop, times) in enumerate(FLEET, start=1):
        previous_outbound = None
        change_added = False
        cursor.execute("SELECT id,capacity FROM vessel WHERE name=%s AND deleted=0 FOR UPDATE", (ship,))
        vessel = cursor.fetchone()
        if not vessel or vessel[1] != capacity:
            raise RuntimeError(f"演示船舶 {ship} 已更改，无法安全扩展排班")
        cursor.execute("SELECT id FROM vessel_seat WHERE vessel_id=%s AND enabled=1 ORDER BY id", (vessel[0],))
        seats = [row[0] for row in cursor.fetchall()]
        if len(seats) != capacity:
            raise RuntimeError(f"{ship} 的座位数量与容量不一致")
        name, origin, destination, minutes, price = LOOPS[loop]
        routes = []
        for suffix, start, end in (("", origin, destination), ("返程", destination, origin)):
            cursor.execute("""SELECT id FROM ferry_route WHERE name=%s AND origin_port=%s
                AND destination_port=%s AND duration_minutes=%s AND deleted=0""",
                (name + "航线" + suffix, start, end, minutes))
            route = cursor.fetchone()
            if not route:
                raise RuntimeError(f"演示航线 {name + suffix} 已更改，无法安全扩展排班")
            routes.append(route[0])
        for offset in range(-10 if first_run else 0, 14):
            date = now.date() + dt.timedelta(days=offset)
            day_departures = [dt.datetime.combine(date, dt.time(*divmod(value, 100))) for value in times]
            if not first_run and offset == 0:
                # Extend full round trips only. A later invocation must never add the
                # return leg of an outbound trip that was never seeded.
                cursor.execute("SELECT 1 FROM sailing WHERE sailing_no=%s", (f"HD{date:%Y%m%d}{ship_index}1",))
                if not cursor.fetchone() and day_departures[0] <= now_local:
                    continue
            for trip, departure in enumerate(day_departures):
                number = f"HD{date:%Y%m%d}{ship_index}{trip + 1}"
                cursor.execute("SELECT id FROM sailing WHERE sailing_no=%s", (number,))
                if cursor.fetchone():
                    continue
                if not first_run and departure <= now_local:
                    continue
                arrival = departure + dt.timedelta(minutes=minutes)
                historical = departure.date() < now.date()
                sequence = ship_index * 7 + trip + date.toordinal()
                cancelled = historical and (date.toordinal() + ship_index * 3) % 29 == 0
                status = ("CANCELLED" if cancelled else "COMPLETED" if arrival <= now_local
                          else "DEPARTED" if departure <= now_local else "ON_SALE")
                cursor.execute("""SELECT id FROM sailing WHERE vessel_id=%s AND
                    deleted=0 AND status<>'CANCELLED' AND departure_at<%s AND arrival_at>%s LIMIT 1""",
                    (vessel[0], arrival, departure))
                if cursor.fetchone():
                    raise RuntimeError(f"{ship} 在 {departure:%Y-%m-%d %H:%M} 已有重叠班次")
                fare = Decimal(price + (2 if date.weekday() >= 5 else 0))
                cursor.execute("""INSERT INTO sailing(sailing_no,route_id,vessel_id,departure_at,arrival_at,fare,status)
                    VALUES (%s,%s,%s,%s,%s,%s,%s)""", (number, routes[trip % 2], vessel[0], departure, arrival, fare, status))
                sailing = cursor.lastrowid
                cursor.executemany("""INSERT INTO sailing_seat(sailing_id,vessel_id,vessel_seat_id)
                    VALUES (%s,%s,%s)""", [(sailing, vessel[0], seat) for seat in seats])
                if historical:
                    cursor.execute("SELECT id FROM sailing_seat WHERE sailing_id=%s ORDER BY id LIMIT 4", (sailing,))
                    inventory = [row[0] for row in cursor.fetchall()]
                    create_history(cursor, sailing, number, inventory, departure, fare, sequence,
                                   admin if cancelled else None, people, staff)
                    if trip == 0 and not cancelled and not change_added:
                        outbound = sailing, inventory[3], fare, departure
                        if previous_outbound and previous_outbound[2] != fare:
                            create_history_change(cursor, previous_outbound, outbound, people[-1], staff[0])
                            change_added = True
                        previous_outbound = outbound
                    history += 1
                added += 1
    return added, history


def validate(cursor):
    checks = {
        "班次座位数量": """SELECT COUNT(*) FROM sailing s JOIN vessel v ON v.id=s.vessel_id
            LEFT JOIN v_sailing_inventory i ON i.sailing_id=s.id
            WHERE s.sailing_no REGEXP '^HD[0-9]{10}$' AND COALESCE(i.total_seats,0)<>v.capacity""",
        "状态对应库存": """SELECT COUNT(*) FROM sailing_seat ss LEFT JOIN ticket t
            ON t.sailing_seat_id=ss.id AND t.order_id=ss.order_id AND t.active_flag=1
            WHERE ss.status='SOLD' AND (t.id IS NULL OR t.status='PENDING')""",
        "订单票面金额": """SELECT COUNT(*) FROM booking_order o LEFT JOIN
            (SELECT order_id,SUM(fare) AS fare FROM ticket GROUP BY order_id) t ON t.order_id=o.id
            WHERE t.fare IS NULL OR o.total_amount<>t.fare""",
        "退款检票对应状态": """SELECT COUNT(*) FROM ticket t
            LEFT JOIN ticket_checkin c ON c.ticket_id=t.id LEFT JOIN ticket_refund r ON r.ticket_id=t.id
            WHERE (t.status IN ('CHECKED_IN','COMPLETED'))<>(c.id IS NOT NULL)
            OR (t.status='REFUNDED')<>(r.id IS NOT NULL) OR (r.id IS NOT NULL AND t.fare<>r.refund_amount+r.fee)""",
    }
    for name, sql in checks.items():
        cursor.execute(sql)
        if cursor.fetchone()[0]:
            raise RuntimeError(f"完整性检查失败，已回滚演示数据：{name}")
    for table in ("ferry_user", "ferry_route", "vessel", "vessel_seat", "sailing", "sailing_seat",
                  "booking_order", "ticket", "ticket_checkin", "ticket_refund", "ticket_change", "user_notice"):
        cursor.execute(f"SELECT COUNT(*) FROM {table}")
        print(f"{table}: {cursor.fetchone()[0]}")
    cursor.execute("SELECT status, COUNT(*) FROM sailing GROUP BY status ORDER BY status")
    print("班次状态:", dict(cursor.fetchall()))


def run(args):
    config = args.mysql_config.expanduser().resolve(strict=True)
    if stat.S_IMODE(config.stat().st_mode) & 0o077:
        raise ValueError("请将 MySQL 配置文件权限设为 0600")
    settings = configparser.RawConfigParser()
    settings.read(config, encoding="utf-8")
    if (settings.sections() != ["client"] or settings.defaults()
            or not set(settings["client"]) <= {"user", "password", "host", "port", "protocol"}
            or settings["client"].get("host", "127.0.0.1") != "127.0.0.1"
            or settings["client"].get("protocol", "tcp").lower() != "tcp"):
        raise ValueError("演示工具只接受本机 127.0.0.1 上专用实例的 [client] 连接配置")
    with pymysql.connect(read_default_file=str(config), read_default_group="client",
                         host="127.0.0.1", unix_socket=None, charset="utf8mb4", autocommit=True) as connection:
        with connection.cursor() as cursor:
            cursor.execute("SELECT GET_LOCK('ferry_demo_seed_v1', 5)")
            if cursor.fetchone()[0] != 1:
                raise RuntimeError("另一项演示初始化正在运行")
            cursor.execute("SELECT 1 FROM information_schema.schemata WHERE schema_name=%s", (DATABASE,))
            if not cursor.fetchone():
                initialize_schema(config)
            connection.select_db(DATABASE)
            cursor.execute("SET SESSION time_zone = '+08:00'")
            cursor.execute("""SELECT 1 FROM information_schema.tables
                WHERE table_schema=DATABASE() AND table_name='ferry_demo_seed'""")
            marker_exists = cursor.fetchone() is not None
            if marker_exists:
                cursor.execute("SELECT version FROM ferry_demo_seed WHERE id=1")
                marker = cursor.fetchone()
                if marker and marker[0] != 1:
                    raise RuntimeError("演示库初始化版本不匹配")
            else:
                marker = None
            first_run = marker is None
            if first_run:
                tracked = ("ferry_user", "ferry_route", "vessel", "sailing", "booking_order")
                for table in tracked:
                    cursor.execute(f"SELECT 1 FROM {table} LIMIT 1")
                    if cursor.fetchone():
                        raise RuntimeError("ferry_demo 中已有来源未确认的数据；请使用专用本机实例或空闲演示库")
            backup(config, args.backup_dir.expanduser().resolve())
            cursor.execute("""CREATE TABLE IF NOT EXISTS ferry_demo_seed (
                id TINYINT UNSIGNED PRIMARY KEY, version SMALLINT UNSIGNED NOT NULL
            ) ENGINE=InnoDB""")
            connection.begin()
            if first_run:
                create_reference_data(cursor)
                cursor.execute("INSERT INTO ferry_demo_seed(id,version) VALUES (1,1)")
            added, historical = create_schedule(cursor, dt.datetime.now(ZONE), first_run)
            validate(cursor)
            connection.commit()
            print(f"已提交。新增班次 {added}，其中新增历史班次 {historical}。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--environment", required=True, choices=["demo"], help="确认仅用于课程演示")
    parser.add_argument("--mysql-config", type=Path, required=True, help="本机 MySQL [client] 配置文件")
    parser.add_argument("--backup-dir", type=Path, required=True, help="私有备份目录")
    try:
        run(parser.parse_args())
    except configparser.Error:
        parser.exit(1, "演示初始化失败：无法读取 [client] 配置文件\n")
    except (OSError, ValueError, RuntimeError, pymysql.MySQLError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"演示初始化失败：{error}\n")


if __name__ == "__main__":
    main()
