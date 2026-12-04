<script setup lang="ts">
import { ref, computed, nextTick, onMounted, useId, watch } from "vue";
import { api, query } from "./api";
import { ElMessage } from "element-plus";
import { Calendar, Lock, Plus, Search, SwitchButton, User } from "@element-plus/icons-vue";
import GlassButton from "./design-system/GlassButton.vue";
import GlassDrawer from "./design-system/GlassDrawer.vue";
import GlassEmptyState from "./design-system/GlassEmptyState.vue";
import GlassPanel from "./design-system/GlassPanel.vue";
import GlassBadge from "./design-system/GlassBadge.vue";
import GlassSkeleton from "./design-system/GlassSkeleton.vue";
import { maskPhone } from "./design-system/orders/presentation";
import ManageEditor from "./design-system/management/ManageEditor.vue";
import ManageTable from "./design-system/management/ManageTable.vue";
import { manageDescriptions, manageTitles } from "./design-system/management/management";
import "./design-system/management/management.css";
const props = defineProps<{ path: string }>();
defineEmits<{ logout: [] }>();
const kind = props.path.split("/").pop() || "",
  labels: Record<string, string> = {
    name: "名称",
    originPort: "出发港",
    destinationPort: "到达港",
    durationMinutes: "航程（分钟）",
    description: "描述",
    capacity: "座位数",
    vesselType: "船型",
    routeId: "航线",
    vesselId: "船舶",
    departureAt: "发船时间",
    fare: "票价（元）",
    startDate: "起始日期",
    endDate: "结束日期",
    departureTime: "每日发船时间",
    username: "用户名",
    password: "初始密码",
    role: "角色",
    realName: "姓名",
    mobile: "手机号",
    identityNo: "身份证号",
    date: "日期",
    archived: "归档",
    newPassword: "新密码",
    currentPassword: "原密码",
    enabled: "启用",
    status: "状态",
    arrivalAt: "到达时间",
    soldSeats: "已售",
    availableSeats: "剩余座位",
    heldSeats: "锁定座位",
    totalSeats: "总座位",
    soldCount: "已售",
    availableCount: "余座",
    routeName: "航线",
    vesselName: "船舶",
    id: "编号",
    seatNo: "座位",
    sailingNo: "班次号",
    createdAt: "创建时间",
    deleted: "归档状态",
    occupancyPct: "上座率",
  };
const types: Record<string, string> = {
  password: "password",
  currentPassword: "password",
  newPassword: "password",
  date: "date",
  startDate: "date",
  endDate: "date",
  departureTime: "time",
  departureAt: "datetime-local",
  durationMinutes: "number",
  capacity: "number",
  fare: "number",
};
const choices = ref<any>({
  role: { ADMIN: "管理员", CLERK: "售票员", PASSENGER: "乘客" },
  vesselType: { STANDARD: "普通船", HIGH_SPEED: "高速船", LUXURY: "豪华船" },
  archived: { false: "在用", true: "已归档" },
});
const search = {
  routes: "name originPort destinationPort",
  vessels: "name",
  sailings: "routeId vesselId date archived",
  users: "username role realName",
  me: "",
}[kind]
  .split(" ")
  .filter(Boolean);
const mode = ref(""),
  form = ref<any>({}),
  selected = ref<any>(),
  filters = ref<any>({
    page: 1,
    pageSize: 10,
    ...(kind === "sailings" ? { archived: "false" } : {}),
  }),
  rows = ref<any[]>([]),
  total = ref(0),
  busy = ref(false);
const fields = computed(() =>
  (
    (mode.value === "密码"
      ? kind === "me"
        ? "currentPassword newPassword"
        : "newPassword"
      : mode.value === "批量"
        ? "routeId vesselId startDate endDate departureTime fare"
        : {
            routes:
              "name originPort destinationPort durationMinutes description",
            vessels: "name vesselType capacity description",
            sailings: "routeId vesselId departureAt fare",
            users:
              mode.value === "新增"
                ? "username password role realName mobile identityNo"
                : "realName mobile identityNo",
            me: "realName mobile",
          }[kind]) || ""
  ).split(" "),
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
async function load() {
  const d = await api(props.path + query(filters.value));
  rows.value = d.records || [d];
  total.value = d.total ?? 1;
}
onMounted(() =>
  run(async () => {
    await load();
    if (kind === "sailings")
      for (const k of ["route", "vessel"]) {
        let page = 1,
          all = [],
          d;
        do {
          d = await api("/admin/" + k + "s?pageSize=50&page=" + page++);
          all.push(...d.records);
        } while (d.records.length && all.length < d.total);
        choices.value[k + "Id"] = Object.fromEntries(
          all.map((r) => [r.id, r.name]),
        );
      }
  }),
);
const base = () => props.path + (kind === "me" ? "" : "/" + selected.value.id);
async function edit(m, r) {
  selected.value = r;
  form.value = r && m !== "密码" ? await api(base()) : {};
  mode.value = m;
}
async function save() {
  const data = Object.fromEntries(
    fields.value
      .filter((k) => form.value[k] != null)
      .map((k) => [k, form.value[k]]),
  );
  for (const k of ["departureTime", "departureAt"])
    if (data[k]?.match(/(^|T)\d\d:\d\d$/)) data[k] += ":00";
  const create = ["新增", "批量"].includes(mode.value);
  await api(
    (create ? props.path : base()) +
      ({ 批量: "/batch", 密码: "/password" }[mode.value] || ""),
    create ? "POST" : "PUT",
    data,
  );
  mode.value = "";
  form.value = {};
  ElMessage.success("已保存");
  await load();
}
async function act(r, op, title) {
  if (
    !confirm(
      "确认" +
        title +
        "「" +
        (r.name || r.username || r.routeName || r.id) +
        "」？" +
        (op === "cancel" ? "已售船票将自动退款。" : ""),
    )
  )
    return;
  selected.value = r;
  await api(
    base() + (op ? "/" + op : ""),
    !op ? "DELETE" : op.startsWith("status") ? "PUT" : "POST",
  );
  await load();
  ElMessage.success("操作成功");
}
const show = (v) =>
  ({
    true: "是",
    false: "否",
    ON_SALE: "售票中",
    HELD: "锁定",
    PUBLISHED: "售票中",
    DRAFT: "待发布",
    CANCELLED: "已取消",
    COMPLETED: "已完成",
    DEPARTED: "已发船",
    AVAILABLE: "可售",
    SOLD: "已售",
    LOCKED: "锁定",
    ...choices.value.role,
    ...choices.value.vesselType,
  })[String(v)] ?? String(v ?? "—").replace(/(\d)T(\d)/, "$1 $2");

const editorFormId = useId();
const drawerTitle = computed(() => mode.value === "批量" ? "批量排班" :
  mode.value === "密码" ? "修改密码" : mode.value === "详情" ? manageTitles[kind] + "详情" : mode.value + manageTitles[kind]);
function closeEditor() {
  mode.value = "";
  form.value = {};
}
const drawerOpen = computed({
  get: () => Boolean(mode.value),
  set: (open: boolean) => { if (!open && !busy.value) closeEditor(); },
});
let editorTrigger: HTMLElement | null = null;
function startEditor(nextMode: string, row: unknown, event: MouseEvent) {
  editorTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  if (nextMode === "详情" || nextMode === "编辑") return run(() => edit(nextMode, row));
  return edit(nextMode, row);
}
watch([mode, busy], async ([currentMode, working]) => {
  if (currentMode || working || !editorTrigger) return;
  const trigger = editorTrigger;
  editorTrigger = null;
  await nextTick();
  if (trigger.isConnected) trigger.focus();
});
</script>
<template>
  <fieldset :disabled="busy" class="manage-page">
    <template v-if="kind !== 'me' || !mode">
      <form v-if="kind !== 'me'" class="manage-filter ocean-glass ocean-glass--float" data-ocean-light data-ocean-refraction
        @submit.prevent="run(() => { filters.page = 1; return load(); })">
        <div class="manage-filter__heading">
          <p>{{ manageDescriptions[kind] }}</p>
          <div class="manage-actions">
            <GlassButton variant="primary" @click="startEditor('新增', null, $event)"><Plus class="ocean-icon" aria-hidden="true" />新增</GlassButton>
            <GlassButton v-if="kind === 'sailings'" @click="startEditor('批量', null, $event)"><Calendar class="ocean-icon" aria-hidden="true" />批量排班</GlassButton>
          </div>
        </div>
        <div class="manage-filter__fields">
        <label v-for="k in search" :key="k">
            {{ labels[k] }}
            <select v-if="choices[k]" :value="filters[k] ?? ''" class="ocean-control" :aria-label="labels[k]"
              @change="filters[k] = ($event.target as HTMLSelectElement).value">
              <option v-if="k !== 'archived'" value="">全部</option>
              <option v-for="(v, id) in choices[k]" :key="id" :value="id">{{ v }}</option>
            </select>
            <input v-else v-model="filters[k]" :type="types[k] || 'text'" class="ocean-control" />
          </label>
          <GlassButton variant="primary" type="submit"><Search class="ocean-icon" aria-hidden="true" />查询</GlassButton>
        </div>
      </form>
      <template v-if="kind === 'me' && rows.length">
        <div v-for="r in rows" :key="r.id" class="profile-workspace">
          <GlassPanel class="profile-identity" material="float" data-ocean-light data-ocean-refraction>
            <div class="profile-identity__hero">
              <span class="profile-avatar" aria-hidden="true" data-manage-private>{{ [...(r.realName || r.username || "客")][0] }}</span>
              <div><h2 data-manage-private>{{ r.realName || r.username }}</h2><GlassBadge>{{ show(r.role) }}</GlassBadge></div>
            </div>
            <dl class="manage-facts profile-facts">
              <div><dt>用户名</dt><dd data-manage-private>{{ show(r.username) }}</dd></div>
              <div><dt>手机号</dt><dd data-manage-private>{{ r.mobile ? maskPhone(r.mobile) : "—" }}</dd></div>
              <div v-if="r.enabled != null"><dt>账号状态</dt><dd>{{ r.enabled ? "已启用" : "已禁用" }}</dd></div>
            </dl>
            <GlassButton @click="startEditor('详情', r, $event)">详情</GlassButton>
          </GlassPanel>
          <GlassPanel class="profile-settings" material="dense">
            <h2>账号设置</h2>
            <div class="profile-setting">
              <User class="ocean-icon" aria-hidden="true" /><span>姓名和手机号</span>
              <GlassButton @click="startEditor('编辑', r, $event)">编辑</GlassButton>
            </div>
            <div class="profile-setting">
              <Lock class="ocean-icon" aria-hidden="true" /><span>登录密码</span>
              <GlassButton @click="startEditor('密码', r, $event)">修改密码</GlassButton>
            </div>
            <div class="profile-setting">
              <SwitchButton class="ocean-icon" aria-hidden="true" /><span>当前会话</span>
              <GlassButton variant="transparent" @click="$emit('logout')">退出登录</GlassButton>
            </div>
          </GlassPanel>
        </div>
      </template>
      <ManageTable v-else-if="rows.length" :kind="kind" :rows="rows" :show="show">
        <template #actions="{ row: r }">
          <GlassButton @click="startEditor('详情', r, $event)">详情</GlassButton>
          <GlassButton @click="startEditor('编辑', r, $event)">编辑</GlassButton>
          <GlassButton v-if="['users', 'me'].includes(kind)" @click="startEditor('密码', r, $event)">修改密码</GlassButton>
          <GlassButton v-if="kind === 'users'" :variant="r.enabled ? 'danger' : 'secondary'"
            @click="run(() => act(r, 'status?enabled=' + !r.enabled, r.enabled ? '禁用' : '启用'))">
            {{ r.enabled ? "禁用" : "启用" }}
          </GlassButton>
          <template v-if="kind === 'sailings'">
            <GlassButton v-if="r.status === 'DRAFT'" @click="run(() => act(r, 'publish', '发布'))">发布</GlassButton>
            <GlassButton v-if="['DRAFT', 'PUBLISHED', 'ON_SALE'].includes(r.status)" variant="danger"
              @click="run(() => act(r, 'cancel', '取消班次'))">取消班次</GlassButton>
          </template>
          <GlassButton v-if="kind !== 'me'" variant="danger"
            @click="run(() => act(r, '', kind === 'sailings' ? '归档' : '删除'))">
            {{ kind === "sailings" ? "归档" : "删除" }}
          </GlassButton>
        </template>
      </ManageTable>
      <GlassPanel v-else-if="busy" class="service-loading" material="dense">
        <GlassSkeleton :lines="3" :label="kind === 'me' ? '正在加载个人资料' : '正在加载管理列表'" />
      </GlassPanel>
      <GlassEmptyState v-else-if="!busy" class="manage-empty ocean-glass ocean-glass--dense" title="暂无记录" description="请调整查询条件。" />
      <footer v-if="kind !== 'me'" class="manage-pages" aria-label="管理列表分页">
        <span class="ocean-numeric">第 {{ filters.page }} 页 · 共 {{ total }} 条</span>
        <div class="manage-actions">
          <GlassButton :disabled="filters.page <= 1" @click="run(() => { filters.page--; return load(); })">上一页</GlassButton>
          <GlassButton :disabled="filters.page * 10 >= total" @click="run(() => { filters.page++; return load(); })">下一页</GlassButton>
        </div>
      </footer>
    </template>

    <GlassDrawer v-if="kind !== 'me'" v-model="drawerOpen" :title="drawerTitle" :dismissible="!busy"
      class="manage-drawer" data-ocean-light data-ocean-refraction>
      <ManageEditor v-if="mode" :kind="kind" :mode="mode" :form="form" :fields="fields" :labels="labels" :types="types"
        :choices="choices" :show="show" :form-id="editorFormId" :busy="busy" @save="run(save)" />
      <template #actions>
        <GlassButton :disabled="busy" @click="closeEditor">← 返回</GlassButton>
        <GlassButton v-if="mode !== '详情'" :form="editorFormId" type="submit" variant="primary" :loading="busy">保存</GlassButton>
      </template>
    </GlassDrawer>
    <GlassPanel v-else-if="mode" class="manage-profile" material="float" data-ocean-light>
      <GlassButton @click="closeEditor">← 返回</GlassButton>
      <h2>{{ drawerTitle }}</h2>
      <ManageEditor :kind="kind" :mode="mode" :form="form" :fields="fields" :labels="labels" :types="types"
        :choices="choices" :show="show" :form-id="editorFormId" :busy="busy" inline @save="run(save)" />
    </GlassPanel>
  </fieldset>
</template>
