<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from "vue";
import { defineAsyncComponent, onUnmounted } from "vue";
import OceanScene from "./design-system/OceanScene.vue";
import OceanOptics from "./design-system/OceanOptics.vue";
import AppShell from "./design-system/layout/AppShell.vue";
import PageContainer from "./design-system/layout/PageContainer.vue";
import OceanBrand from "./design-system/layout/OceanBrand.vue";
import AuthField from "./design-system/auth/AuthField.vue";
import GlassButton from "./design-system/GlassButton.vue";
import GlassPanel from "./design-system/GlassPanel.vue";
import GlassInput from "./design-system/GlassInput.vue";
import GlassDatePicker from "./design-system/GlassDatePicker.vue";
import GlassSkeleton from "./design-system/GlassSkeleton.vue";
import GlassEmptyState from "./design-system/GlassEmptyState.vue";
import SailingCard from "./design-system/sailings/SailingCard.vue";
import SailingTimeline from "./design-system/sailings/SailingTimeline.vue";
import GlassBadge from "./design-system/GlassBadge.vue";
import GlassTable from "./design-system/GlassTable.vue";
import BookingCabin from "./design-system/booking/BookingCabin.vue";
import BookingCountdown from "./design-system/booking/BookingCountdown.vue";
import GlassSelect from "./design-system/GlassSelect.vue";
import GlassConfirmDialog from "./design-system/GlassConfirmDialog.vue";
import TravelRecordCard from "./design-system/orders/TravelRecordCard.vue";
import TravelTicket from "./design-system/orders/TravelTicket.vue";
import { maskPhone, orderStatuses, statusTone } from "./design-system/orders/presentation";
import { ArrowRight, Bell, Calendar, EditPen, Iphone, Location, Lock, Postcard, Printer, Search, Ship, User, Warning } from "@element-plus/icons-vue";
import type { CabinSeat, BookingPassenger } from "./design-system/booking/types";
import { captureOceanView, showOceanView } from "./design-system/ocean-motion";
const Reports = defineAsyncComponent(() => import("./Reports.vue"));
import { api, query, download } from "./api";
import Manage from "./Manage.vue";
import CheckIn from "./CheckIn.vue";
const managed = (p) =>
  [
    "/admin/users",
    "/admin/routes",
    "/admin/vessels",
    "/admin/sailings",
    "/auth/me",
  ].includes(p);
import { ElMessage } from "element-plus";
import "element-plus/es/components/message/style/css";
const windowPrint = () => window.print();
const demo = import.meta.env.MODE === "demo";
const user = ref<any>(),
  login = ref<any>({}),
  register = ref(false),
  busy = ref(false),
  page = ref(""),
  rows = ref<any[]>([]),
  detail = ref<any>(),
  people = ref<any[]>([]),
  filters = ref<any>({}),
  exchange = ref<any>(),
  total = ref(0);
const pagePresented = ref(false);
const roles = { ADMIN: "运营管理", CLERK: "窗口服务", PASSENGER: "乘客中心" };
const menu = computed(
  () =>
    ({
      ADMIN: {
        "/admin/sailings": "班次管理",
        "/notices": "消息",
        "/sailings": "窗口售票",
        "/admin/routes": "航线管理",
        "/admin/vessels": "船舶管理",
        "/admin/users": "用户管理",
        "/orders": "全部订单",
        "/admin/reports": "运营报表",
      },
      CLERK: {
        "/sailings": "窗口售票",
        "/orders": "窗口订单",
        "/check-ins": "乘船检票",
        "/staff/reports/me": "我的业绩",
        "/notices": "消息",
      },
      PASSENGER: {
        "/sailings": "查询班次",
        "/orders": "我的订单",
        "/tickets": "我的船票",
        "/notices": "消息",
      },
    })[user.value?.role] || {},
);
async function run(fn) {
  if (busy.value) return;
  busy.value = true;
  try {
    await fn();
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    busy.value = false;
  }
}
function clear() {
  holdUntil.value = "";
  lookupError.value = "";
  lookup.value = { ticketNo: "", identityNo: "" };
  notice.value = null;
  delete sessionStorage.ferry;
  pagePresented.value = false;
  user.value = null;
  detail.value = null;
  rows.value = [];
  people.value = [];
  exchange.value = null;
  login.value = {};
}
window.addEventListener("expired", clear);
async function init() {
  user.value = await api("/auth/me");
  await go(Object.keys(menu.value)[0]);
}
onMounted(() => {
  if (sessionStorage.ferry) run(init);
});
async function sign() {
  if (register.value) {
    await api("/auth/register", "POST", login.value);
    login.value = { username: login.value.username };
    register.value = false;
    ElMessage.success("注册成功，请登录");
    return;
  }
  sessionStorage.ferry = (
    await api("/auth/login", "POST", {
      username: login.value.username,
      password: login.value.password,
    })
  ).token;
  login.value = {};
  await init();
}

const authError = ref("");
const authSubmitting = ref(false);
const sailingLoading = ref(false);
const sailingError = ref("");
const listingLoading = ref(false);
const listingError = ref("");
const lookupLoading = ref(false);
const lookupError = ref("");

function submitAuth() {
  return run(async () => {
    authError.value = "";
    authSubmitting.value = true;
    try {
      await sign();
    } catch (error) {
      authError.value = error instanceof Error ? error.message : String(error);
    } finally {
      authSubmitting.value = false;
    }
  });
}

function toggleAuthMode() {
  register.value = !register.value;
  login.value = {};
  authError.value = "";
}
async function load() {
  const sailing = page.value === "/sailings";
  const listing = ["/orders", "/tickets", "/notices"].includes(page.value);
  if (sailing) {
    sailingLoading.value = true;
    sailingError.value = "";
  }
  if (listing) {
    listingLoading.value = true;
    listingError.value = "";
  }
  try {
    const data = await api(page.value + query(filters.value));
    rows.value = data.records ?? (Array.isArray(data) ? data : [data]);
    total.value = data.total ?? rows.value.length;
  } catch (error) {
    if (sailing) sailingError.value = error instanceof Error ? error.message : String(error);
    if (listing) listingError.value = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    if (sailing) sailingLoading.value = false;
    if (listing) listingLoading.value = false;
  }
}
function search() {
  return run(() => {
    filters.value.page = 1;
    return load();
  });
}
function moveListPage(step: number) {
  return run(() => {
    filters.value.page += step;
    return load();
  });
}
async function go(p) {
  await release();
  page.value = p;
  filters.value = { page: 1, pageSize: 10 };
  detail.value = null;
  people.value = [];
  exchange.value = null;
  rows.value = [];
  pagePresented.value = true;
  if (!managed(p) && p !== "/check-ins" && !p.includes("reports")) await load();
}
async function open(row) {
  if (page.value === "/notices") {
    await api("/notices/" + row.id + "/read", "PUT");
    await load();
    return;
  }
  detail.value = await api(
    page.value + "/" + (page.value === "/tickets" ? row.ticketNo : row.id),
  );
  people.value = [];
}
function toggle(s) {
  const i = people.value.findIndex((p) => p.seatId === s.id);
  if (i >= 0) people.value.splice(i, 1);
  else if (people.value.length < 5)
    people.value.push({ seatId: s.id, seatNo: s.seatNo });
}
const lookup = ref({ ticketNo: "", identityNo: "" }),
  notice = ref<any>();
async function findNotice() {
  notice.value = null;
  notice.value = await api("/notices/ticket-lookup", "POST", lookup.value);
  lookup.value.identityNo = "";
}
function submitLookup() {
  return run(async () => {
    lookupLoading.value = true;
    lookupError.value = "";
    try { await findNotice(); }
    catch (error) {
      lookupError.value = error instanceof Error ? error.message : String(error);
      throw error;
    } finally { lookupLoading.value = false; }
  });
}
function logout() {
  return run(async () => {
    await release();
    await api("/auth/logout", "POST");
    clear();
  });
}
const holdUntil = ref(""),
  reasonChoice = ref("行程变化");
const heldSeconds = computed(() =>
  holdUntil.value
    ? Math.max(
        0,
        Math.ceil(
          (Date.parse(
            holdUntil.value + (holdUntil.value.endsWith("Z") ? "" : "+08:00"),
          ) -
            now.value) /
            1000,
        ),
      )
    : 0,
);
async function seat(s) {
  const old = people.value.slice();
  if (old.length === 5 && !old.some((p) => p.seatId === s.id))
    throw Error("每单最多选择五张票");
  toggle(s);
  if (exchange.value || user.value.role !== "PASSENGER") return;
  try {
    const result = await api("/sailings/" + detail.value.id + "/hold", "PUT", {
      seatIds: people.value.map((p) => p.seatId),
    });
    holdUntil.value = people.value.length ? result.expiresAt : "";
  } catch (e) {
    people.value = old;
    if (detail.value) {
      const fresh = await api("/sailings/" + detail.value.id);
      detail.value = {
        ...fresh,
        seats: fresh.seats.map((x) =>
          old.some((p) => p.seatId === x.id) && x.status === "HELD"
            ? { ...x, status: "AVAILABLE" }
            : x,
        ),
      };
    }
    throw e;
  }
}
async function release() {
  if (page.value === "/sailings" && detail.value && heldSeconds.value)
    try {
      await api("/sailings/" + detail.value.id + "/hold", "PUT", {
        seatIds: [],
      });
    } catch {
      ElMessage.warning("未能提前释放座位，未下单的锁座将在到期后释放");
    }
  holdUntil.value = "";
  people.value = [];
}
async function book() {
  const sum = Number(detail.value.fare) * people.value.length;
  const delta = exchange.value ? sum - Number(exchange.value.totalAmount) : 0;
  if (exchange.value && people.value.length !== exchange.value.tickets.length)
    throw Error("请按原票顺序为每位乘客选择一个座位");
  const review = [
        detail.value.routeName,
        time(detail.value.departureAt),
        ...people.value.map((p, i) => {
          const passenger = exchange.value?.tickets[i] || p;
          return [
            "座位 " + p.seatNo,
            "姓名 " + passenger.passengerName,
            "身份证号 " + passenger.identityNo,
            "手机号 " + (passenger.mobile || "未填写（窗口购票）"),
          ].join("　");
        }),
        "合计 ¥" + sum.toFixed(2),
        exchange.value
          ? (delta < 0 ? "退回" : "补付") + " ¥" + Math.abs(delta).toFixed(2)
          : "确认提交？",
      ].join("\n");
  if (!(exchange.value ? await confirmOrderOperation("exchange", review) : confirm(review))) return;
  const sailingId = detail.value.id,
    seatIds = people.value.map((p) => p.seatId),
    counter = user.value.role !== "PASSENGER";
  let order;
  if (exchange.value)
    order = await api("/orders/" + exchange.value.id + "/exchange", "POST", {
      sailingId,
      seatIds,
    });
  else {
    if (!counter && !heldSeconds.value)
      holdUntil.value = (
        await api("/sailings/" + sailingId + "/hold", "PUT", { seatIds })
      ).expiresAt;
    order = await api(counter ? "/counter/orders" : "/orders", "POST", {
      sailingId,
      passengers: people.value.map(({ seatNo, ...p }) => p),
    });
  }
  holdUntil.value = "";
  await go("/orders");
  await open(order);
}

const bookingPending = ref<{ seatId: number; previous: BookingPassenger[] }>();
const bookingSubmitting = ref(false);
const bookingPeople = computed(() => bookingPending.value?.previous ?? people.value);
const bookingTotal = computed(() => (Number(detail.value?.fare) * bookingPeople.value.length).toFixed(2));
const exchangeDifference = computed(() => Number(detail.value?.fare) * bookingPeople.value.length - Number(exchange.value?.totalAmount));
const confirming = ref(false);
const reviewOrder = ref<{ kind: "refund" | "exchange"; message: string; reason?: string }>();
let resolveOrderReview: ((value: boolean) => void) | undefined;

function confirmOrderOperation(kind: "refund" | "exchange", message: string, reason?: string) {
  reviewOrder.value = { kind, message, reason };
  confirming.value = true;
  return new Promise<boolean>(resolve => { resolveOrderReview = resolve; });
}

function finishOrderReview(result: boolean) {
  resolveOrderReview?.(result);
  resolveOrderReview = undefined;
  reviewOrder.value = undefined;
}

const orderPending = ref("");
const paidOrder = ref<number>();
const refundTickets = computed(() => (detail.value?.tickets ?? []).filter(ticket => ticket.refundAmount != null));
const recordedRefund = (field: "fee" | "refundAmount") =>
  (refundTickets.value.reduce((sum, ticket) => sum + Math.round(Number(ticket[field] ?? 0) * 100), 0) / 100).toFixed(2);

function selectBookingSeat(target: CabinSeat) {
  return run(async () => {
    bookingPending.value = { seatId: target.id, previous: people.value.slice() };
    try {
      await seat(target);
    } finally {
      bookingPending.value = undefined;
    }
  });
}

function submitBooking() {
  return run(async () => {
    bookingSubmitting.value = true;
    try {
      await book();
    } finally {
      bookingSubmitting.value = false;
    }
  });
}

function disableLeavingPassenger(element: Element) {
  if (element instanceof HTMLFieldSetElement) element.disabled = true;
}

function restoreEnteringPassenger(element: Element) {
  if (element instanceof HTMLFieldSetElement) element.disabled = false;
}
async function action(op) {
  const reason =
    op === "refund"
      ? reasonChoice.value === "其他"
        ? prompt("请填写退票原因")
        : reasonChoice.value
      : undefined;
  if (op === "refund" && !reason?.trim()) return;
  if (!(op === "refund"
    ? await confirmOrderOperation("refund", "确认整单退票？发船前不足两小时收取 20% 手续费，发船后不可退。", reason)
    : confirm("确认办理此操作？"))) return;
  const base =
    user.value.role === "CLERK" && op === "refund"
      ? "/counter/orders"
      : "/orders";
  await api(
    base + "/" + detail.value.id + "/" + op,
    "POST",
    reason ? { reason } : undefined,
  );
  await open(detail.value);
  await load();
  if (op === "pay" && detail.value?.status === "PAID" && detail.value.paidAt) paidOrder.value = detail.value.id;
}
function submitOrderAction(op: "pay" | "cancel" | "refund") {
  return run(async () => {
    orderPending.value = op;
    try { await action(op); }
    finally { orderPending.value = ""; }
  });
}
const time = (v) =>
  String(v || "")
    .replace("T", " ")
    .slice(0, 16);
const now = ref(Date.now()),
  timer = setInterval(() => (now.value = Date.now()), 1000);
onUnmounted(() => clearInterval(timer));
const left = computed(() => {
  const d = detail.value?.paymentDeadline;
  if (!d) return 0;
  return Math.max(
    0,
    Math.ceil(
      (Date.parse(d + (/Z|[+-]\d\d:\d\d$/.test(d) ? "" : "+08:00")) -
        now.value) /
        1000,
    ),
  );
});
watch(left, (n, old) => {
  if (
    old > 0 &&
    n === 0 &&
    page.value === "/orders" &&
    detail.value?.status === "PENDING"
  ) {
    const id = detail.value.id;
    const refresh = async () => {
      if (page.value !== "/orders" || detail.value?.id !== id) return;
      await open({ id });
      await load();
    };
    setTimeout(() => run(refresh), 1200);
    setTimeout(() => run(refresh), 6500);
  }
});
const status = (v) =>
  ({
    PENDING: "待支付",
    PAID: "已支付",
    CHECKED_IN: "已检票",
    COMPLETED: "已完成",
    CANCELLED: "已取消",
    REFUNDED: "已退款",
    EXCHANGED: "已改签",
    ON_SALE: "售票中",
    DEPARTED: "已发船",
    NOT_CHECKED_IN: "未检票",
    WAITING_CHECK_IN: "待检票",
    EXPIRED: "已过期",
    INCOMPLETE_TRAVEL: "未全部乘船",
  })[v] || v;

const presentingApp = computed(() => Boolean(user.value && pagePresented.value));
const sceneMode = computed(() => !presentingApp.value || (user.value?.role === "PASSENGER" && page.value === "/sailings")
  ? "immersive" : "abstract");
const sailingList = computed(() => page.value === "/sailings" && !detail.value);
const counterList = computed(() => sailingList.value && user.value?.role !== "PASSENGER");
const quietWorkspace = computed(() => Boolean(user.value && user.value.role !== "PASSENGER" && ["/sailings", "/check-ins"].includes(page.value)));
const journeyHome = computed(() => sailingList.value && user.value?.role === "PASSENGER" && !exchange.value);
const adminOrders = computed(() => user.value?.role === "ADMIN" && page.value === "/orders");
const orderPassengerSummary = computed(() => rows.value.some(row => row.passengerName || row.tickets?.length));
const shellTitle = computed(() => menu.value[page.value] || { "/auth/me": "个人中心", "/check-ins": "乘船检票" }[page.value] || "");
const shellEntries = computed(() => [
  ...Object.entries(menu.value as Record<string, string>).map(([path, label]) => ({ path, label })),
  { path: "/auth/me", label: "个人中心" },
  ...(user.value?.role === "ADMIN" ? [{ path: "/check-ins", label: "乘船检票" }] : []),
]);
const pageLayout = computed(() => {
  if (page.value === "/sailings" && detail.value) return "booking";
  if (page.value.includes("reports")) return "bento";
  if (user.value?.role === "PASSENGER") return "immersive";
  if (page.value.startsWith("/admin/") || page.value === "/orders" || page.value === "/check-ins") return "wide";
  return "standard";
});
const oceanRoute = computed(() => presentingApp.value ? page.value : "public");
const sharedCard = (row: { id?: number; ticketNo?: string }) => {
  if (page.value === "/tickets") return row.ticketNo ? `ticket:${row.ticketNo}` : undefined;
  if (["/sailings", "/orders"].includes(page.value) && row.id != null) return `${page.value}:${row.id}`;
};
let motionRevision = 0;
watch([oceanRoute, register, () => detail.value?.id, () => detail.value?.ticketNo], ([route, , id], [previous, , previousId]) => {
  if (route !== previous || id !== previousId) paidOrder.value = undefined;
  const snapshot = captureOceanView(previous);
  const revision = ++motionRevision;
  void nextTick(() => {
    if (revision !== motionRevision) return;
    if ((route === "/sailings" || route === "/orders" || route === "/tickets") && previous === route && id != null && previousId == null) window.scrollTo(0, 0);
    showOceanView(snapshot, route);
  });
});
</script>
<template>
  <OceanScene :mode="sceneMode" :composition="!presentingApp ? 'auth' : journeyHome ? 'journey' : undefined" :quiet="presentingApp && quietWorkspace" />
  <OceanOptics />
  <GlassConfirmDialog v-model="confirming" :title="reviewOrder?.kind === 'exchange' ? '确认改签' : '确认退票'"
    :danger="reviewOrder?.kind === 'refund'" @confirm="finishOrderReview(true)" @cancel="finishOrderReview(false)">
    <template v-if="reviewOrder?.kind === 'refund'">
      <p>{{ reviewOrder.message }}</p>
      <dl class="travel-facts">
        <div><dt>原订单金额</dt><dd>¥ {{ detail?.totalAmount }}</dd></div>
        <div><dt>退票原因</dt><dd>{{ reviewOrder.reason }}</dd></div>
      </dl>
      <p>手续费和实际退款金额以退票结果为准。</p>
    </template>
    <template v-else-if="reviewOrder?.kind === 'exchange'">
      <dl class="travel-facts">
        <div><dt>原订单金额</dt><dd>¥ {{ exchange?.totalAmount }}</dd></div>
        <div><dt>新班次金额</dt><dd>¥ {{ bookingTotal }}</dd></div>
        <div><dt>{{ exchangeDifference < 0 ? "退回差价" : "补付差价" }}</dt><dd>¥ {{ Math.abs(exchangeDifference).toFixed(2) }}</dd></div>
      </dl>
      <details class="travel-confirm__review"><summary>核对乘客和座位</summary><pre>{{ reviewOrder.message }}</pre></details>
    </template>
  </GlassConfirmDialog>
  <div v-if="demo" class="demo">
    教学演示 ·
    数据仅在当前标签页模拟，三角色共享示例订单。请只填虚构信息，完整报表和权限验证请使用本地版。
  </div>
  <PageContainer v-if="!presentingApp" variant="login" class="auth-layout">
    <section class="auth-intro">
      <OceanBrand class="auth-brand" />
      <div class="auth-story">
        <h1><span>连接海岛，</span><span>让出行更简单。</span></h1>
        <p>轮渡码头客运管理平台。</p>
      </div>
    </section>

    <div class="auth-entry">
      <section v-if="demo" class="welcome-auth ocean-glass ocean-glass--float" data-ocean-light data-ocean-refraction>
        <h2>选择你的角色</h2>
        <p>先以乘客身份购票，再退出并切换到售票员核验同一张票。</p>
        <GlassButton v-for="(label, key) in {
          passenger: '乘客 · 选座购票',
          clerk: '售票员 · 窗口与检票',
          admin: '管理员 · 调度与报表',
        }" :key="key" class="auth-demo-role" @click="run(() => { login.username = key; return sign(); })">
          {{ label }}<ArrowRight class="ocean-icon" aria-hidden="true" />
        </GlassButton>
      </section>

      <form v-else class="welcome-auth ocean-glass ocean-glass--float" data-ocean-light data-ocean-refraction
        data-ocean-shared="auth" @submit.prevent="submitAuth">
        <h2>{{ register ? "乘客注册" : "登录海渡" }}</h2>
        <div class="auth-fields">
          <AuthField v-model="login.username" label="用户名" name="username" :icon="User" autocomplete="username" />
          <AuthField v-model="login.password" label="密码" name="password" :icon="Lock" password
            :autocomplete="register ? 'new-password' : 'current-password'" />
          <template v-if="register">
            <AuthField v-model="login.realName" label="姓名" name="realName" :icon="EditPen" autocomplete="name" data-ocean-stagger />
            <AuthField v-model="login.mobile" label="手机号" name="mobile" :icon="Iphone" inputmode="tel" autocomplete="tel" data-ocean-stagger />
            <AuthField v-model="login.identityNo" label="身份证号" name="identityNo" :icon="Postcard" autocomplete="off" data-ocean-stagger />
          </template>
        </div>
        <p v-if="authError" class="auth-form-feedback" role="alert"><Warning class="ocean-icon" aria-hidden="true" />{{ authError }}</p>
        <GlassButton class="auth-submit" type="submit" variant="primary" :disabled="busy" :loading="authSubmitting" data-ocean-magnetic>
          {{ authSubmitting ? (register ? "注册中…" : "登录中…") : (register ? "注册" : "登录") }}
          <ArrowRight v-if="!authSubmitting" class="ocean-icon" aria-hidden="true" />
        </GlassButton>
        <div class="auth-alternative">
          <button type="button" class="auth-mode" @click="toggleAuthMode">{{ register ? "返回登录" : "注册乘客账号" }}</button>
        </div>
      </form>

      <details v-if="!demo" class="auth-refund ocean-glass ocean-glass--dense" data-ocean-light>
        <summary>窗口乘客查询停航退款</summary>
        <form @submit.prevent="submitLookup">
          <label>船票编号<GlassInput required v-model="lookup.ticketNo" /></label>
          <label>乘客身份证号<GlassInput required v-model="lookup.identityNo" /></label>
          <GlassButton type="submit" :loading="lookupLoading" :disabled="busy">查询退款</GlassButton>
          <p v-if="lookupError" role="alert" class="auth-form-feedback"><Warning class="ocean-icon" aria-hidden="true" />{{ lookupError }}</p>
          <p v-if="notice">
            {{ notice.message }}　退款 ¥{{ notice.refundAmount }}　{{ time(notice.refundedAt) }}
          </p>
        </form>
      </details>
    </div>
  </PageContainer>
  <AppShell v-else :entries="shellEntries" :active="page" :title="shellTitle" :name="user.realName"
    :role-label="roles[user.role]" :passenger="user.role === 'PASSENGER'" @select="run(() => go($event))"
    @logout="logout">
    <PageContainer :variant="pageLayout" :title="sailingList ? undefined : page === '/sailings' && detail
      ? (exchange ? '班次改签' : user.role === 'PASSENGER' ? '购票选座' : '窗口出票') : shellTitle">
    <Reports v-if="page.includes('reports')" :key="page" :path="page" /><Manage
      v-else-if="managed(page)"
      :key="page"
      :path="page"
      @logout="logout"
    />
    <CheckIn v-else-if="page === '/check-ins'" />
    <fieldset v-else :disabled="busy" :class="{ 'counter-list': counterList }">
      <template v-if="!detail"
        ><p v-if="exchange">
          正在改签 {{ exchange.orderNo }}，请选择同航线的新班次。<button
            @click="run(() => go('/orders'))"
          >
            放弃改签
          </button>
        </p>
        <template v-if="sailingList">
          <section v-if="journeyHome" class="journey-hero" aria-labelledby="journey-hero-title">
            <div class="journey-hero__copy">
              <p data-ocean-stagger>OCEAN JOURNEY</p>
              <h2 id="journey-hero-title" data-ocean-stagger>发现海洋的另一边。</h2>
              <p data-ocean-stagger>从这里，开启下一段海上旅程。</p>
            </div>
          </section>
          <GlassPanel as="form" material="float" class="journey-search" data-ocean-light data-ocean-refraction
            aria-labelledby="journey-search-title" @submit.prevent="search">
            <h1 id="journey-search-title">{{ shellTitle }}</h1>
            <div class="journey-search__controls">
              <label>
                <span><Location class="ocean-icon" aria-hidden="true" />出发港口</span>
                <GlassInput v-model="filters.originPort" placeholder="出发港" />
              </label>
              <label>
                <span><Location class="ocean-icon" aria-hidden="true" />到达港口</span>
                <GlassInput v-model="filters.destinationPort" placeholder="到达港" />
              </label>
              <label>
                <span><Calendar class="ocean-icon" aria-hidden="true" />出发日期</span>
                <GlassDatePicker v-model="filters.date" />
              </label>
              <GlassButton type="submit" variant="primary" :loading="sailingLoading">
                <template #icon><Search class="ocean-icon" aria-hidden="true" /></template>
                {{ sailingLoading ? "查询中…" : "查询" }}
              </GlassButton>
            </div>
          </GlassPanel>
          <section class="journey-results" aria-labelledby="journey-results-title">
            <div class="journey-results__heading">
              <h2 id="journey-results-title">班次结果</h2>
              <span v-if="sailingLoading" role="status">正在查询</span>
              <span v-else-if="!sailingError || rows.length" role="status">共 {{ total }} 条</span>
            </div>
            <p v-if="sailingError" class="journey-results__error ocean-glass ocean-glass--dense">
              <Warning class="ocean-icon" aria-hidden="true" />{{ sailingError }}
            </p>
            <div class="journey-results__body" :aria-busy="sailingLoading">
              <div v-if="sailingLoading" class="journey-grid journey-grid--loading">
                <GlassPanel v-for="slot in 2" :key="slot" material="dense" class="journey-placeholder">
                  <GlassSkeleton :lines="4" label="正在查询班次" />
                </GlassPanel>
              </div>
              <TransitionGroup name="journey-grid" tag="div" class="journey-grid" :class="{ 'journey-grid--waiting': sailingLoading }"
                :aria-hidden="sailingLoading || undefined">
                <SailingCard v-for="r in rows" :key="r.id" :sailing="r" :status-label="status(r.travelStatus || r.status)"
                  :shared="sharedCard(r)" @open="run(() => open(r))" />
              </TransitionGroup>
              <GlassEmptyState v-if="!rows.length && !busy && !sailingError" class="ocean-glass ocean-glass--dense journey-empty"
                title="暂无班次" description="暂无记录，请调整查询条件。" />
            </div>
          </section>
        </template>
        <template v-else-if="page === '/orders' || page === '/tickets'">
          <GlassPanel as="form" class="travel-filter" material="float" @submit.prevent="search" aria-label="查询条件">
            <template v-if="page === '/orders'">
              <p v-if="adminOrders" class="manage-order-copy">按乘客、班次、状态或订单日期筛选全量订单。乘客与座位明细可在详情中查看。</p>
              <div class="travel-filter__scroll">
                <div class="travel-filter__states" role="group" aria-label="订单状态" data-ocean-nav>
                  <span class="ocean-nav-marker" aria-hidden="true"></span>
                  <button v-for="key in ['', ...orderStatuses]" :key="key" type="button"
                    :aria-pressed="(filters.status || '') === key" :class="{ primary: (filters.status || '') === key }"
                    @click="filters.status = key">{{ key ? status(key) : "全部状态" }}</button>
                </div>
              </div>
              <div class="travel-filter__fields">
                <label>乘客姓名<GlassInput placeholder="乘客姓名" v-model="filters.passengerName" /></label>
                <label>班次编号<GlassInput placeholder="班次编号" v-model="filters.sailingId" /></label>
                <label>订单日期<GlassDatePicker v-model="filters.date" /></label>
                <GlassButton type="submit" variant="primary"><Search class="ocean-icon" aria-hidden="true" />查询</GlassButton>
              </div>
            </template>
            <GlassButton v-else type="submit" variant="primary"><Search class="ocean-icon" aria-hidden="true" />查询</GlassButton>
            <span class="travel-filter__count" role="status">共 {{ total }} 条</span>
          </GlassPanel>
          <GlassTable v-if="adminOrders && rows.length" label="全部订单列表" class="manage-table manage-table--orders">
            <thead><tr><th scope="col">订单编号</th><th scope="col">关联班次</th>
              <th v-if="orderPassengerSummary" scope="col">乘客摘要</th>
              <th scope="col">订单金额</th><th scope="col">订单状态</th><th scope="col">时间</th><th scope="col">操作</th></tr></thead>
            <tbody>
              <tr v-for="r in rows" :key="r.id" data-ocean-light :data-ocean-shared="sharedCard(r)">
                <th scope="row"><strong class="manage-code">{{ r.orderNo }}</strong></th>
                <td><strong :data-ocean-shared-text="r.routeName && sharedCard(r) ? sharedCard(r) + ':title' : undefined">{{ r.routeName }}</strong>
                  <span v-if="r.sailingNo || r.sailingId" class="manage-sub">{{ r.sailingNo || r.sailingId }}</span>
                  <span v-if="r.vesselName" class="manage-sub">{{ r.vesselName }}</span>
                </td>
                <td v-if="orderPassengerSummary" data-manage-private>{{ r.passengerName || r.tickets?.map(t => [t.passengerName, t.seatNo].filter(Boolean).join(' ')).join('、') || "—" }}</td>
                <td class="manage-nowrap">{{ r.totalAmount == null ? "—" : "¥ " + r.totalAmount }}</td>
                <td><GlassBadge :tone="statusTone(r.status)">{{ status(r.status) }}</GlassBadge></td>
                <td class="manage-time">
                  <span v-if="r.createdAt">下单 {{ time(r.createdAt) }}</span>
                  <span v-if="r.departureAt" class="manage-sub">发船 {{ time(r.departureAt) }}</span>
                  <span v-if="r.arrivalAt" class="manage-sub">到达 {{ time(r.arrivalAt) }}</span>
                </td>
                <td><GlassButton @click="run(() => open(r))">详情</GlassButton></td>
              </tr>
            </tbody>
          </GlassTable>
          <TransitionGroup v-else-if="!adminOrders" tag="div" name="travel-list" class="travel-list">
            <TravelRecordCard v-for="r in rows" :key="page === '/tickets' ? r.ticketNo : r.id" :record="r"
              :ticket="page === '/tickets'" :label="status(r.travelStatus || r.status)" :shared="sharedCard(r)"
              @open="run(() => open(r))" />
          </TransitionGroup>
          <GlassPanel v-if="listingLoading" class="service-loading" material="dense">
            <GlassSkeleton :lines="rows.length ? 1 : 3" :label="rows.length ? '正在更新列表' : '正在加载列表'" />
          </GlassPanel>
          <p v-if="listingError" class="service-error ocean-glass ocean-glass--dense" role="alert"><Warning class="ocean-icon" aria-hidden="true" />{{ listingError }}</p>
          <GlassEmptyState v-else-if="!rows.length && !busy" title="暂无记录" description="暂无记录，请调整查询条件。" />
        </template>
        <template v-else-if="page === '/notices'">
          <GlassPanel as="form" material="float" class="notice-toolbar" @submit.prevent="search">
            <span class="ocean-numeric">共 {{ total }} 条</span>
            <GlassButton type="submit" variant="primary" :loading="listingLoading"><Search class="ocean-icon" aria-hidden="true" />查询</GlassButton>
          </GlassPanel>
          <GlassPanel v-if="listingLoading" material="dense" class="service-loading">
            <GlassSkeleton :lines="rows.length ? 1 : 3" :label="rows.length ? '正在更新消息' : '正在加载消息'" />
          </GlassPanel>
          <p v-if="listingError" class="service-error ocean-glass ocean-glass--dense" role="alert"><Warning class="ocean-icon" aria-hidden="true" />{{ listingError }}</p>
          <TransitionGroup tag="div" name="notice" class="notice-list" aria-label="消息列表">
            <GlassPanel v-for="r in rows" :key="r.id" as="article" material="dense" class="notice-card"
              :class="{ 'notice-card--read': r.readAt }" data-ocean-light data-ocean-refraction data-ocean-stagger>
              <div class="notice-card__icon" aria-hidden="true"><Bell class="ocean-icon" /></div>
              <div class="notice-card__body">
                <div class="notice-card__header"><h2>{{ r.title || "通知" }}</h2>
                  <GlassBadge :tone="r.readAt ? 'unavailable' : 'info'">{{ r.readAt ? "已读" : "未读" }}</GlassBadge>
                </div>
                <p data-notice-private>{{ r.message }}</p>
                <time v-if="r.createdAt" :datetime="r.createdAt" class="ocean-numeric">{{ time(r.createdAt) }}</time>
              </div>
              <GlassButton :variant="r.readAt ? 'transparent' : 'secondary'" @click="run(() => open(r))">{{ r.readAt ? "已读" : "标记已读" }}</GlassButton>
            </GlassPanel>
          </TransitionGroup>
          <GlassEmptyState v-if="!rows.length && !busy && !listingError" class="service-empty ocean-glass ocean-glass--dense" title="暂无消息" />
        </template>
        <footer v-if="sailingList || ['/orders', '/tickets', '/notices'].includes(page)" class="journey-pages" aria-label="分页">
          <GlassButton :disabled="filters.page <= 1" @click="moveListPage(-1)">上一页</GlassButton>
          <span class="ocean-numeric">第 {{ filters.page }} 页</span>
          <GlassButton :disabled="filters.page * 10 >= total" @click="moveListPage(1)">下一页</GlassButton>
        </footer>
      </template>
      <section v-else class="ocean-detail" :class="page === '/sailings' ? 'booking-workspace' : ['/orders', '/tickets'].includes(page) ? 'travel-workspace' : 'panel'" data-ocean-light data-ocean-refraction
        :data-ocean-shared="page === '/tickets' ? undefined : sharedCard(detail)">
        <button
          @click="
            run(async () => {
              await release();
              detail = null;
              await load();
            })
          "
        >
          ← 返回列表
        </button>
        <h2 v-if="!['/sailings', '/orders', '/tickets'].includes(page)">
          {{
            detail.routeName || detail.name || detail.orderNo || detail.ticketNo
          }}
        </h2>
        <p v-if="!['/sailings', '/orders', '/tickets'].includes(page)">
          {{ time(detail.departureAt) }}
          {{ detail.arrivalAt ? " → " + time(detail.arrivalAt) : "" }}　{{
            detail.vesselName
          }}　{{ status(detail.travelStatus || detail.status) }}
        </p>
        <TravelTicket v-if="page === '/tickets'" :record="detail" :label="status(detail.travelStatus || detail.status)"
          :shared="sharedCard(detail)" @print="run(() => download('/tickets/' + detail.ticketNo + '/print'))" />
        <form v-if="page === '/sailings'" class="booking-form" @submit.prevent="submitBooking">
          <ol class="booking-steps" aria-label="购票进度">
            <li :aria-current="!bookingPeople.length ? 'step' : undefined" :data-complete="bookingPeople.length ? '' : undefined">
              <span aria-hidden="true">1</span>{{ exchange ? "选择改签座位" : "选择座位" }}
            </li>
            <li v-if="!exchange" :aria-current="bookingPeople.length && !bookingSubmitting ? 'step' : undefined">
              <span aria-hidden="true">2</span>填写乘客信息
            </li>
            <li :aria-current="bookingSubmitting || (exchange && bookingPeople.length) ? 'step' : undefined">
              <span aria-hidden="true">{{ exchange ? 2 : 3 }}</span>{{ exchange ? "确认改签" : "确认提交" }}
            </li>
          </ol>
          <GlassPanel class="booking-trip" material="float" data-ocean-light data-ocean-refraction aria-labelledby="booking-trip-title">
            <div class="booking-trip__header">
              <h2 id="booking-trip-title" :data-ocean-shared-text="sharedCard(detail) + ':title'">{{ detail.routeName || detail.name }}</h2>
              <GlassBadge v-if="detail.travelStatus || detail.status" :tone="detail.status === 'ON_SALE' ? 'success' : 'info'">
                {{ status(detail.travelStatus || detail.status) }}
              </GlassBadge>
            </div>
            <SailingTimeline :sailing="detail" :shared="sharedCard(detail)" class="journey-detail-times" />
            <div class="booking-trip__footer">
              <span v-if="detail.vesselName"><Ship class="ocean-icon" aria-hidden="true" />{{ detail.vesselName }}</span>
              <span>按班次当地时间显示</span>
              <strong v-if="detail.fare != null" class="ocean-numeric">¥ {{ detail.fare }} / 人</strong>
            </div>
          </GlassPanel>
          <BookingCountdown v-if="holdUntil || (user.role === 'PASSENGER' && !exchange)" :deadline="holdUntil" :remaining="heldSeconds" />
          <p v-if="exchange">
            按原票顺序选座。发船前至少一小时可办理，差价多退少补。{{
              exchange.tickets.map((t) => t.passengerName).join("、")
            }}
          </p>
          <div v-if="exchange" class="travel-exchange">
            <GlassPanel material="dense">
              <h3>原班次</h3><strong>{{ exchange.routeName }}</strong>
              <SailingTimeline :sailing="exchange" />
              <p>原座位 {{ exchange.tickets.map(ticket => ticket.seatNo).join("、") }}</p>
            </GlassPanel>
            <GlassPanel material="dense">
              <h3>新班次</h3><strong>{{ detail.routeName }}</strong>
              <SailingTimeline :sailing="detail" />
              <p v-if="bookingPeople.length">新座位 {{ bookingPeople.map(passenger => passenger.seatNo).join("、") }}</p>
            </GlassPanel>
          </div>
          <div class="booking-columns booking-workspace__columns">
            <BookingCabin :seats="detail.seats" :people="bookingPeople" :pending-id="bookingPending?.seatId"
              @select="selectBookingSeat" />
            <GlassPanel class="booking-people" material="dense" aria-labelledby="booking-people-title">
              <div class="booking-heading">
                <h3 id="booking-people-title">{{ exchange ? "改签座位" : "乘客信息" }}</h3>
                <GlassBadge>已选 {{ bookingPeople.length }} 座</GlassBadge>
              </div>
              <p v-if="!bookingPeople.length" class="booking-people__help">选择座位后填写对应乘客信息。</p>
              <TransitionGroup tag="div" class="booking-passengers" name="booking-passenger"
                @before-leave="disableLeavingPassenger" @before-enter="restoreEnteringPassenger"
                @leave-cancelled="restoreEnteringPassenger">
              <fieldset v-for="p in bookingPeople" :key="p.seatId" class="booking-passenger ocean-glass ocean-glass--dense">
                <legend><User class="ocean-icon" aria-hidden="true" />座位 {{ p.seatNo }}</legend>
                <template v-if="!exchange">
                  <div class="booking-passenger__fields">
                    <label>乘客姓名<GlassInput required placeholder="乘客姓名" v-model="p.passengerName" /></label>
                    <label>身份证号<GlassInput required placeholder="身份证号" v-model="p.identityNo" /></label>
                    <label>手机号<GlassInput :required="user.role === 'PASSENGER'" placeholder="手机号" v-model="p.mobile" /></label>
                  </div>
                </template>
              </fieldset>
              </TransitionGroup>
              <dl class="booking-totals ocean-numeric">
                <div><dt>单张票价</dt><dd>¥ {{ detail.fare }}</dd></div>
                <div><dt>已选数量</dt><dd>{{ bookingPeople.length }} 张</dd></div>
                <div class="booking-totals__sum"><dt>订单合计</dt><dd>¥ <span :key="bookingTotal" class="booking-total-value">{{ bookingTotal }}</span></dd></div>
                <div v-if="exchange && bookingPeople.length === exchange.tickets.length">
                  <dt>{{ exchangeDifference < 0 ? "退回差价" : "补付差价" }}</dt>
                  <dd>¥ <span :key="exchangeDifference" class="booking-total-value">{{ Math.abs(exchangeDifference).toFixed(2) }}</span></dd>
                </div>
              </dl>
              <GlassButton class="booking-submit" variant="primary" type="submit" :disabled="!people.length" :loading="bookingSubmitting">
                {{ exchange ? "确认改签" : user.role !== "PASSENGER" ? "窗口出票" : "提交订单" }}
                <ArrowRight v-if="!bookingSubmitting" class="ocean-icon" aria-hidden="true" />
              </GlassButton>
            </GlassPanel>
          </div>
        </form>
        <template v-if="page === '/orders'">
          <div class="travel-order">
            <div class="travel-order__main">
              <GlassPanel class="travel-itinerary" material="float" data-ocean-light data-ocean-refraction>
                <div class="travel-heading">
                  <h2 :data-ocean-shared-text="sharedCard(detail) + ':title'">{{ detail.routeName || detail.orderNo }}</h2>
                  <GlassBadge :tone="statusTone(detail.status)">{{ status(detail.status) }}</GlassBadge>
                </div>
                <SailingTimeline :sailing="detail" />
                <div class="travel-itinerary__ship">
                  <span v-if="detail.vesselName"><Ship class="ocean-icon" aria-hidden="true" /> {{ detail.vesselName }}</span>
                  <span v-if="detail.sailingNo">班次 {{ detail.sailingNo }}</span>
                </div>
              </GlassPanel>
              <GlassPanel class="travel-people" material="dense">
                <h3>乘客与座位</h3>
                <section v-for="t in detail.tickets" :key="t.ticketNo" class="travel-person">
                  <div class="travel-heading">
                    <h4><span data-order-private>{{ t.passengerName }}</span> · 座位 {{ t.seatNo }}</h4>
                    <GlassBadge :tone="statusTone(t.travelStatus || t.status)">{{ status(t.travelStatus || t.status) }}</GlassBadge>
                  </div>
                  <p>票号 <span data-order-ticket-number>{{ t.ticketNo }}</span></p>
                  <p v-if="t.mobile || t.identityNo">
                    <span v-if="t.mobile">手机 {{ maskPhone(t.mobile) }}</span>
                    <span v-if="t.identityNo">证件 {{ t.identityNo.replace(/^(.{3}).*(.{4})$/, "$1***********$2") }}</span>
                  </p>
                  <p v-if="t.refundAmount != null">退款 ¥{{ t.refundAmount }} · 手续费 ¥{{ t.fee }} · {{ t.refundReason }} · {{ time(t.refundedAt) }}</p>
                  <GlassButton v-if="['PAID', 'CHECKED_IN', 'COMPLETED'].includes(t.status)"
                    @click="run(() => demo ? windowPrint() : download('/tickets/' + t.ticketNo + '/print'))">
                    <Printer class="ocean-icon" aria-hidden="true" />打印船票
                  </GlassButton>
                </section>
              </GlassPanel>
            </div>
            <GlassPanel class="travel-payment" :class="{ 'travel-payment--pending': detail.status?.includes('PENDING') }" material="float"
              data-ocean-light data-ocean-refraction>
              <div class="travel-heading">
                <h3>{{ detail.status?.includes('PENDING') ? "待支付金额" : "订单金额" }}</h3>
                <GlassBadge :tone="statusTone(detail.status)">{{ status(detail.status) }}</GlassBadge>
              </div>
              <strong class="travel-payment__amount ocean-numeric">¥ {{ detail.totalAmount }}</strong>
              <dl class="travel-facts">
                <div><dt>订单号</dt><dd>{{ detail.orderNo }}</dd></div>
                <div v-if="detail.createdAt"><dt>创建时间</dt><dd>{{ time(detail.createdAt) }}</dd></div>
                <div v-if="detail.paidAt"><dt>支付时间</dt><dd>{{ time(detail.paidAt) }}</dd></div>
                <template v-if="refundTickets.length">
                  <div><dt>手续费</dt><dd>¥ <span :key="recordedRefund('fee')" class="booking-total-value">{{ recordedRefund('fee') }}</span></dd></div>
                  <div><dt>实际退款</dt><dd>¥ <span :key="recordedRefund('refundAmount')" class="booking-total-value">{{ recordedRefund('refundAmount') }}</span></dd></div>
                </template>
              </dl>
              <template v-if="user.role !== 'CLERK' && detail.status?.includes('PENDING')">
                <div class="travel-payment__clock"><span>剩余支付时间</span><strong class="ocean-numeric">{{ String(Math.floor(left / 60)).padStart(2, "0") }}:{{ String(left % 60).padStart(2, "0") }}</strong></div>
                <div class="travel-actions">
                  <GlassButton variant="primary" :disabled="!left" :loading="orderPending === 'pay'" @click="submitOrderAction('pay')">模拟支付</GlassButton>
                  <GlassButton :loading="orderPending === 'cancel'" @click="submitOrderAction('cancel')">取消订单</GlassButton>
                </div>
              </template>
              <template v-if="detail.status === 'PAID' && !detail.tickets.some((t) => t.status === 'CHECKED_IN')">
                <label class="travel-payment__reason">退票原因
                  <GlassSelect aria-label="退票原因" v-model="reasonChoice">
                    <option>行程变化</option>
                    <option>天气原因</option>
                    <option>重复购票</option>
                    <option>其他</option>
                  </GlassSelect>
                </label>
                <div class="travel-actions">
                  <GlassButton variant="danger" :loading="orderPending === 'refund'" @click="submitOrderAction('refund')">退票</GlassButton>
                  <GlassButton v-if="user.role !== 'CLERK'" @click="run(async () => {
                    const old = detail;
                    await go('/sailings');
                    exchange = old;
                  })">改签</GlassButton>
                </div>
              </template>
            </GlassPanel>
          </div>
          <section v-if="paidOrder === detail.id && detail.status === 'PAID'" class="travel-success" aria-label="支付完成">
            <div class="travel-success__notice ocean-glass ocean-glass--dense" role="status">
              <svg class="travel-success__check" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <path d="m8 16 5 5 11-11" pathLength="1" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <div><strong>支付成功</strong><p>电子船票</p></div>
            </div>
            <TravelTicket v-for="t in detail.tickets" :key="t.ticketNo" :record="{ ...detail, ...t }" :label="status(t.travelStatus || t.status)" hide-print />
          </section>
        </template>
      </section>
    </fieldset>
    </PageContainer>
  </AppShell>
</template>
