import type { Component } from "vue";
import {
  Bell, Calendar, CircleCheck, Compass, DataAnalysis, List, Promotion,
  ShoppingCart, Tickets, User, UserFilled,
} from "@element-plus/icons-vue";

export type NavigationEntry = { path: string; label: string };

const icons: Record<string, Component> = {
  "/sailings": Calendar,
  "/orders": List,
  "/tickets": Tickets,
  "/notices": Bell,
  "/auth/me": User,
  "/check-ins": CircleCheck,
  "/admin/sailings": Calendar,
  "/admin/routes": Compass,
  "/admin/vessels": Promotion,
  "/admin/users": UserFilled,
  "/admin/reports": DataAnalysis,
  "/staff/reports/me": DataAnalysis,
};

const deskGroups = [
  { label: "航运调度", paths: ["/admin/sailings", "/admin/routes", "/admin/vessels"] },
  { label: "客运服务", paths: ["/sailings", "/check-ins", "/orders"] },
  { label: "运营管理", paths: ["/admin/users", "/admin/reports", "/staff/reports/me"] },
  { label: "个人服务", paths: ["/notices", "/auth/me"] },
];

export function navigationIcon(path: string, passenger: boolean) {
  return path === "/sailings" && !passenger ? ShoppingCart : icons[path] || Compass;
}

export function navigationGroups(entries: readonly NavigationEntry[], passenger: boolean) {
  if (passenger) return [{ label: "", entries }];
  const remaining = new Map(entries.map(entry => [entry.path, entry]));
  const groups = deskGroups.map(group => {
    const items = group.paths.flatMap(path => {
      const entry = remaining.get(path);
      remaining.delete(path);
      return entry ? [entry] : [];
    });
    return { label: group.label, entries: items };
  }).filter(group => group.entries.length);
  if (remaining.size) groups.push({ label: "", entries: [...remaining.values()] });
  return groups;
}
