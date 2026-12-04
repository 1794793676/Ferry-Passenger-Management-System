// Browser-only teaching sandbox. Never sends requests to the live service.
const date = (days, h) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return (
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-") +
    "T" +
    h +
    ":00:00"
  );
};
const fail = (m) => {
  throw Error(m);
};
const seed = () => ({
  users: ["PASSENGER", "CLERK", "ADMIN"].map((role, i) => ({
    id: i + 1,
    role,
    username: role.toLowerCase(),
    realName: ["林小舟", "陈海", "许岚"][i],
    enabled: true,
    mobile: "13800000000",
  })),
  routes: ["明珠岛", "白沙湾", "灯塔港"].map((destinationPort, i) => ({
    id: i + 1,
    name: "滨海港 → " + destinationPort,
    originPort: "滨海港",
    destinationPort,
    durationMinutes: 45 + i * 15,
  })),
  vessels: ["海星号", "云帆号", "潮汐号"].map((name, i) => ({
    id: i + 1,
    name,
    capacity: 32,
    vesselType: ["HIGH_SPEED", "STANDARD", "LUXURY"][i],
  })),
  sailings: Array.from({ length: 9 }, (_, i) => ({
    id: i + 1,
    routeId: (i % 3) + 1,
    vesselId: (i % 3) + 1,
    departureAt: date(1 + Math.floor(i / 3), ["09", "12", "16"][i % 3]),
    fare: [88, 65, 120][i % 3],
    status: "ON_SALE",
  })),
  orders: [],
  notices: [],
  next: 100,
});
const db = JSON.parse(sessionStorage.haiduDemo || "null") || seed();
const save = (x) => {
  sessionStorage.haiduDemo = JSON.stringify(db);
  return structuredClone(x);
};
const tickets = () => db.orders.flatMap((o) => o.tickets);
function state(o, status) {
  o.status = status;
  for (const t of o.tickets) t.status = t.travelStatus = status;
}
function sailing(s) {
  const r = db.routes.find((x) => x.id == s.routeId),
    v = db.vessels.find((x) => x.id == s.vesselId);
  const seats = Array.from({ length: +v.capacity }, (_, i) => {
    const t = tickets().find(
      (t) =>
        t.sailingId === s.id &&
        t.seatId === i + 1 &&
        ["PENDING", "PAID", "CHECKED_IN"].includes(t.status),
    );
    return {
      id: i + 1,
      seatNo: 1 + Math.floor(i / 4) + "ABCD"[i % 4],
      status: t ? (t.status === "PENDING" ? "HELD" : "SOLD") : "AVAILABLE",
    };
  });
  const count = (k) => seats.filter((x) => x.status === k).length;
  return {
    ...s,
    sailingNo: "HD" + s.id,
    routeName: r.name,
    originPort: r.originPort,
    destinationPort: r.destinationPort,
    vesselName: v.name,
    totalSeats: seats.length,
    availableSeats: count("AVAILABLE"),
    soldSeats: count("SOLD"),
    heldSeats: count("HELD"),
    occupancyPct: Math.round((count("SOLD") * 100) / seats.length),
    seats,
  };
}
function issue(s, people, paid) {
  if (
    !people.length ||
    people.length > 5 ||
    people.some(
      (p) => s.seats.find((x) => x.id === p.seatId)?.status !== "AVAILABLE",
    )
  )
    fail("座位不可用，请重新选择");
  const id = db.next++,
    orderNo = "HD-O" + id;
  const o = {
    ...s,
    id,
    sailingId: s.id,
    orderNo,
    totalAmount: s.fare * people.length,
    paymentDeadline: new Date(Date.now() + 300000).toISOString(),
    tickets: people.map((p) => ({
      passengerName: p.passengerName,
      seatId: p.seatId,
      seatNo: s.seats.find((x) => x.id === p.seatId).seatNo,
      ticketNo: "HD-T" + db.next++,
      sailingId: s.id,
      sailingNo: s.sailingNo,
      departureAt: s.departureAt,
      originPort: s.originPort,
      destinationPort: s.destinationPort,
      orderNo,
      fare: s.fare,
    })),
  };
  delete o.seats;
  state(o, paid ? "PAID" : "PENDING");
  db.orders.unshift(o);
  return o;
}
if (!sessionStorage.haiduDemo) {
  issue(
    sailing(db.sailings[0]),
    [{ seatId: 1, passengerName: "林小舟" }],
    true,
  );
  save(null);
}
export function demo(path, method, body = {}) {
  const u = new URL(path, "https://demo.invalid"),
    q = Object.fromEntries(u.searchParams),
    [k, id, op] = u.pathname.replace(/^\/(admin\/|counter\/)?/, "").split("/");
  const me = db.users.find((x) => x.username === sessionStorage.ferry);
  for (const o of db.orders)
    if (o.status === "PENDING" && Date.parse(o.paymentDeadline) < Date.now())
      state(o, "CANCELLED");
  const page = (rows) => ({
    total: rows.length,
    records: rows.slice(
      ((+q.page || 1) - 1) * (+q.pageSize || 10),
      (+q.page || 1) * (+q.pageSize || 10),
    ),
  });
  if (k === "auth") {
    if (id === "login") {
      if (!db.users.some((x) => x.username === body.username && x.enabled))
        fail("请选择演示角色");
      return { token: body.username };
    }
    if (id === "logout") return;
    if (id === "me" && me) {
      if (method === "PUT" && !op)
        Object.assign(me, { realName: body.realName, mobile: body.mobile });
      return save(me);
    }
    fail("演示版请使用角色快捷入口");
  }
  if (k === "reports" || k === "staff") {
    const orders = db.orders.filter(
      (o) =>
        ["PAID", "CHECKED_IN", "REFUNDED"].includes(o.status) &&
        (!q.routeId || o.routeId == q.routeId),
    );
    const sum = (os) => {
      const paid = os.reduce((a, o) => a + o.totalAmount, 0),
        refund = os.filter((o) => o.status === "REFUNDED");
      const refundAmount = refund.reduce((a, o) => a + o.totalAmount, 0);
      return {
        soldCount: os.flatMap((o) => o.tickets).length,
        refundCount: refund.flatMap((o) => o.tickets).length,
        saleAmount: paid,
        refundAmount,
        netIncome: paid - refundAmount,
      };
    };
    const totals = sum(orders),
      day = date(0, "00").slice(0, 10);
    if (k === "staff") return { totals };
    return {
      summary: [totals],
      dailySales: [{ day, ...totals }],
      incomeTrend: [{ periodStart: day, ...totals }],
      routes: db.routes.map((r) => ({
        routeName: r.name,
        ...sum(orders.filter((o) => o.routeId == r.id)),
      })),
      sailings: db.sailings.map((s) => ({
        sailingId: s.id,
        ...sum(orders.filter((o) => o.sailingId === s.id)),
      })),
      occupancy: db.sailings.map((s) => ({
        sailingId: s.id,
        occupancyPct: sailing(s).occupancyPct,
      })),
      staff: [{ realName: "演示合计", ...totals }],
    };
  }
  if (k === "check-ins") {
    const ts = tickets().filter(
        (t) => t.sailingId == (+q.sailingId || body.sailingId),
      ),
      checked = ts.filter((t) => t.status === "CHECKED_IN");
    if (id === "statistics")
      return {
        checkedCount: checked.length,
        soldCount: ts.filter((t) => ["PAID", "CHECKED_IN"].includes(t.status))
          .length,
        uncheckedCount: ts.filter((t) => t.status === "PAID").length,
      };
    if (id === "lookup")
      return ts
        .filter((t) => [t.ticketNo, t.orderNo].includes(q.number))
        .map((t) => ({
          ...t,
          eligible: t.status === "PAID",
          reason: t.status === "PAID" ? "" : "已检票或票已失效",
        }));
    if (method === "POST") {
      const t = ts.find((t) => t.ticketNo === body.ticketNo);
      if (t?.status !== "PAID") fail("此票不可检");
      t.travelStatus = t.status = "CHECKED_IN";
      t.inspectorName = me.realName;
      t.checkedAt = new Date().toLocaleString();
      const o = db.orders.find((o) => o.orderNo === t.orderNo);
      if (o.tickets.every((x) => x.status === "CHECKED_IN"))
        o.status = "CHECKED_IN";
      return save(t);
    }
    return page(checked);
  }
  if (k === "tickets")
    return id ? tickets().find((t) => t.ticketNo === id) : page(tickets());
  const rows = db[k];
  if (!rows) fail("该操作请使用本地联调版");
  const row = rows.find((x) => x.id == id);
  if (k === "orders" && method === "POST") {
    if (!id)
      return save(
        issue(
          sailing(db.sailings.find((s) => s.id == body.sailingId)),
          body.passengers,
          path.includes("counter"),
        ),
      );
    if (row.tickets.some((t) => t.status === "CHECKED_IN"))
      fail("已检票，不能再办理");
    if (op === "exchange") {
      if (body.seatIds.length !== row.tickets.length)
        fail("请选择相同数量的座位");
      const n = issue(
        sailing(db.sailings.find((s) => s.id == body.sailingId)),
        row.tickets.map((t, i) => ({ ...t, seatId: body.seatIds[i] })),
        true,
      );
      state(row, "EXCHANGED");
      return save(n);
    }
    state(row, { pay: "PAID", cancel: "CANCELLED", refund: "REFUNDED" }[op]);
    return save(row);
  }
  if (op === "hold")
    return { expiresAt: new Date(Date.now() + 300000).toISOString() };
  if (method === "GET") {
    const map = (x) => (k === "sailings" ? sailing(x) : x);
    if (id) return save(map(row));
    return page(
      rows
        .map(map)
        .filter(
          (x) =>
            (k !== "sailings" ||
              (path.includes("/admin/")
                ? !!x.archived === (q.archived === "true")
                : x.status === "ON_SALE")) &&
            Object.entries(q).every(
              ([key, v]) =>
                ["page", "pageSize", "archived"].includes(key) ||
                String(
                  key === "date"
                    ? x.departureAt
                    : key === "passengerName"
                      ? x.tickets.map((t) => t.passengerName)
                      : x[key],
                ).includes(v),
            ),
        ),
    );
  }
  if (method === "DELETE") {
    if (k === "sailings") row.archived = true;
    else {
      if (db.sailings.some((s) => s[k.slice(0, -1) + "Id"] == id))
        fail("已有关联班次");
      rows.splice(rows.indexOf(row), 1);
    }
    return save(null);
  }
  if (op === "publish") row.status = "ON_SALE";
  else if (op === "cancel") {
    row.status = "CANCELLED";
    for (const o of db.orders.filter(
      (o) => o.sailingId === row.id && o.status === "PAID",
    ))
      state(o, "REFUNDED");
  } else if (op === "read") row.readAt = new Date().toISOString();
  else if (op === "status") row.enabled = q.enabled === "true";
  else if (op === "password") fail("演示版不保存密码");
  else if (id === "batch") {
    let day = body.startDate;
    for (let i = 0; i < 366 && day <= body.endDate; i++) {
      rows.push({
        ...body,
        id: db.next++,
        status: "DRAFT",
        departureAt: day + "T" + body.departureTime,
      });
      day = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
    }
  } else {
    const { password, identityNo, ...safe } = body;
    if (row) Object.assign(row, safe);
    else rows.push({ ...safe, id: db.next++, enabled: true, status: "DRAFT" });
  }
  return save(row);
}
