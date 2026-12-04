export type ReportRow = Record<string, unknown>;

export const reportTabs = {
  dailySales: "每日销售",
  incomeTrend: "收入趋势",
  routes: "航线收入",
  sailings: "班次销售",
  vesselTypes: "船型收入",
  occupancy: "班次上座率",
  routeOccupancy: "航线上座率",
  timeOccupancy: "时段上座率",
  refundReasons: "退票原因",
  refundRate: "退票率",
  staff: "员工业绩",
} as const;

export const reportLabels: Record<string, string> = {
  soldCount: "售票数", refundCount: "退票数", saleAmount: "销售额", refundAmount: "退款额",
  changeAmount: "改签差额", netIncome: "净收入", grossIncome: "实收总额",
  day: "日期", periodStart: "起始日", routeId: "航线编号", routeName: "航线",
  incomeSharePct: "收入占比 %", sailingId: "班次编号", sailingNo: "班次",
  departureAt: "出发", arrivalAt: "到达", exchangeInCount: "改入", exchangeOutCount: "改出",
  vesselType: "船型", vesselId: "船舶编号", fare: "票价", totalSeats: "总座位",
  availableSeats: "可售", heldSeats: "锁定", soldSeats: "已售", occupancyPct: "上座率 %",
  lowOccupancy: "低上座率", timeBand: "时段", sailingCount: "班次数", reason: "原因",
  cohortSold: "原售票数", cohortRefunded: "已退款", refundRatePct: "退票率 %", staffId: "员工编号", realName: "姓名",
};

export const metricUnits: Record<string, string> = {
  soldCount: "张", refundCount: "张", saleAmount: "元", refundAmount: "元", changeAmount: "元", netIncome: "元", grossIncome: "元",
};

export const graphDefinitions = [
  { id: "income", title: "净收入趋势", source: "incomeTrend", kind: "area", category: "periodStart", unit: "元", fields: ["netIncome"] },
  { id: "daily", title: "每日售票与退票", source: "dailySales", kind: "columns", category: "day", unit: "张", fields: ["soldCount", "refundCount"] },
  { id: "routes", title: "航线售票对比", source: "routes", kind: "bars", category: "routeName", unit: "张", fields: ["soldCount"] },
  { id: "revenue", title: "航线实收构成", source: "routes", kind: "donut", category: "routeName", unit: "元", fields: ["grossIncome"] },
  { id: "refunds", title: "退票原因分布", source: "refundReasons", kind: "donut", category: "reason", unit: "张", fields: ["refundCount"] },
  { id: "occupancy", title: "航线上座率", source: "routeOccupancy", kind: "bars", category: "routeName", unit: "%", fields: ["occupancyPct"] },
] as const;

export type ReportGraph = typeof graphDefinitions[number];
export type ReportPayload = Partial<Record<keyof typeof reportTabs | "summary", ReportRow[]>> & { totals?: ReportRow };

export function reportNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || value.trim() === "")) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export function graphData(definition: ReportGraph, rows: ReportRow[]) {
  const eligible = rows.filter(row =>
    row[definition.category] != null && definition.fields.some(field => reportNumber(row[field]) != null),
  );
  const selected = definition.kind === "bars" ? eligible.slice(0, 8) : eligible;
  const categories = selected.map(row => String(row[definition.category]));
  const values = definition.fields.map(field => selected.map(row => reportNumber(row[field])));
  return { categories, values, omitted: eligible.length - selected.length };
}

export function reportCell(value: unknown) {
  const display: Record<string, string> = { true: "是", false: "否", STANDARD: "普通船", HIGH_SPEED: "高速船", LUXURY: "豪华船" };
  return display[String(value)] ?? value;
}
