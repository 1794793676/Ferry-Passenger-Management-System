export const manageDescriptions: Record<string, string> = {
  sailings: "维护班次、票价与发布状态，查询在用及已归档记录。",
  routes: "维护航线、往返港口及航行时间。",
  vessels: "维护船型与核定座位数，查看船舶座位清单。",
  users: "查询账号与权限，维护资料及账号状态。",
};

export const manageTitles: Record<string, string> = {
  sailings: "班次", routes: "航线", vessels: "船舶", users: "用户", me: "个人资料",
};

export function manageTone(status: unknown) {
  switch (status) {
    case "ON_SALE":
    case "PUBLISHED":
    case "AVAILABLE":
    case true: return "success";
    case "DRAFT":
    case "HELD":
    case "LOCKED": return "warning";
    case "CANCELLED":
    case "SOLD":
    case false: return "unavailable";
    default: return "info";
  }
}

export function archivedLabel(value: unknown) {
  if (value === true || value === 1 || value === "1") return "已归档";
  if (value === false || value === 0 || value === "0") return "在用";
}

export function maskIdentity(value: string) {
  return value.length > 7 ? value.slice(0, 3) + "***********" + value.slice(-4) : "****";
}
