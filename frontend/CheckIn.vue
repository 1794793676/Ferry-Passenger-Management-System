<script setup lang="ts">
import { nextTick, ref } from "vue";
import { Search, Ticket, Warning } from "@element-plus/icons-vue";
import { api, query } from "./api";
import { ElMessage } from "element-plus";
import GlassBadge from "./design-system/GlassBadge.vue";
import GlassButton from "./design-system/GlassButton.vue";
import GlassEmptyState from "./design-system/GlassEmptyState.vue";
import GlassPanel from "./design-system/GlassPanel.vue";
import GlassSkeleton from "./design-system/GlassSkeleton.vue";
import GlassTable from "./design-system/GlassTable.vue";
import "./design-system/service/service.css";

interface Candidate {
  ticketNo: string;
  passengerName: string;
  seatNo: string;
  reason?: string;
  eligible: boolean;
}
interface RecordRow {
  checkedAt: string;
  passengerName: string;
  seatNo: string;
  ticketNo: string;
  inspectorName?: string;
}
const id = ref<string | number>(""),
  number = ref(""),
  tickets = ref<Candidate[]>([]),
  records = ref<RecordRow[]>([]),
  stats = ref<{ soldCount: number; checkedCount: number; uncheckedCount: number } | null>(),
  busy = ref(false),
  page = ref(1),
  total = ref(0);
const intent = ref<"lookup" | "page" | "check">();
const errorText = ref("");
const lookupComplete = ref(false);
const accepted = ref<Candidate>();
const checkingTicket = ref("");
const feedbackKey = ref(0);
const ticketInput = ref<HTMLInputElement>();
const counts = [["soldCount", "有效票"], ["checkedCount", "已检"], ["uncheckedCount", "未检"]] as const;

async function run(fn: () => Promise<void>, activity: NonNullable<typeof intent.value>) {
  if (busy.value) return;
  busy.value = true;
  intent.value = activity;
  errorText.value = "";
  try {
    await fn();
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error);
    feedbackKey.value++;
    ElMessage.error(errorText.value);
  } finally {
    busy.value = false;
    intent.value = undefined;
  }
}
async function refresh() {
  const sailingId = id.value;
  stats.value = await api("/check-ins/statistics" + query({ sailingId }));
  const d = await api(
    "/check-ins" + query({ sailingId, page: page.value, pageSize: 10 }),
  );
  records.value = d.records;
  total.value = d.total;
  tickets.value = number.value.trim()
    ? await api(
        "/check-ins/lookup" + query({ sailingId, number: number.value.trim() }),
      )
    : [];
  lookupComplete.value = true;
}
async function check(t: Candidate) {
  if (!confirm("确认 " + t.passengerName + " 持票 " + t.ticketNo + " 乘船？"))
    return;
  await api("/check-ins", "POST", {
    sailingId: Number(id.value),
    ticketNo: t.ticketNo,
  });
  ElMessage.success("检票成功");
  accepted.value = t;
  feedbackKey.value++;
  tickets.value = [];
  await refresh();
}
function queryTickets() {
  return run(() => {
    page.value = 1;
    tickets.value = [];
    accepted.value = undefined;
    lookupComplete.value = false;
    return refresh();
  }, "lookup");
}
function movePage(step: number) {
  return run(() => {
    page.value += step;
    return refresh();
  }, "page");
}
async function confirmTicket(ticket: Candidate) {
  const last = accepted.value;
  await run(async () => {
    accepted.value = undefined;
    checkingTicket.value = ticket.ticketNo;
    try { await check(ticket); }
    finally { checkingTicket.value = ""; }
  }, "check");
  if (accepted.value && last !== accepted.value) {
    await nextTick();
    ticketInput.value?.focus();
    ticketInput.value?.select();
  }
}
function resetLookup(resetSailing = false) {
  tickets.value = [];
  accepted.value = undefined;
  lookupComplete.value = false;
  errorText.value = "";
  if (resetSailing) {
    stats.value = null;
    records.value = [];
  }
}
</script>

<template>
  <fieldset :disabled="busy" class="check-workbench">
    <div class="check-lead">
      <form class="check-query ocean-glass ocean-glass--float" data-ocean-light data-ocean-refraction
        aria-labelledby="check-query-heading" @submit.prevent="queryTickets">
        <div class="service-heading">
          <h2 id="check-query-heading">票务核验</h2>
          <Ticket class="ocean-icon" aria-hidden="true" />
        </div>
        <label>当前班次编号
          <input required type="number" min="1" v-model="id" class="ocean-control" @input="resetLookup(true)" />
        </label>
        <label>票号或订单号
          <input ref="ticketInput" v-model="number" class="ocean-control check-ticket-input"
            placeholder="留空查看班次记录" @input="resetLookup()" />
        </label>
        <GlassButton variant="primary" type="submit" :loading="intent === 'lookup'">
          <template #icon><Search class="ocean-icon" aria-hidden="true" /></template>查询
        </GlassButton>
      </form>
      <GlassPanel v-if="stats || busy" class="check-counts" material="dense" aria-live="polite">
        <h2>当前班次统计</h2>
        <dl v-if="stats" class="check-counts__values ocean-numeric">
          <div v-for="[key, label] in counts" :key="key"><dt>{{ label }}</dt>
            <dd><span :key="stats[key]" class="booking-total-value">{{ stats[key] }}</span></dd>
          </div>
        </dl>
        <GlassSkeleton v-else :lines="3" label="正在读取班次统计" />
      </GlassPanel>
    </div>
    <div v-if="accepted" :key="'success:' + feedbackKey" class="check-success ocean-glass ocean-glass--float" role="status">
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path pathLength="1" d="M8 16l5 5 11-11"
        stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <div><strong>检票成功</strong><p>座位 {{ accepted.seatNo }} · <span data-check-private>{{ accepted.ticketNo }}</span></p></div>
    </div>
    <div v-if="errorText" :key="'error:' + feedbackKey" class="check-error ocean-glass ocean-glass--dense" role="alert">
      <Warning class="ocean-icon" aria-hidden="true" />{{ errorText }}
    </div>
    <GlassPanel v-if="tickets.length" class="check-results" material="dense" aria-labelledby="check-results-heading">
      <h2 id="check-results-heading">船票核验结果</h2>
      <ul>
        <li v-for="t in tickets" :key="t.ticketNo" data-ocean-stagger>
          <div class="check-candidate">
            <strong data-check-private>{{ t.passengerName }}</strong>
            <span>座位 {{ t.seatNo }}</span>
            <span class="check-code" data-check-private>{{ t.ticketNo }}</span>
          </div>
          <GlassBadge :tone="t.eligible ? 'success' : 'warning'">
            <Warning v-if="!t.eligible" class="ocean-icon" aria-hidden="true" />
            {{ t.reason || (t.eligible ? "可检票" : "不可检票") }}
          </GlassBadge>
          <GlassButton variant="primary" :disabled="!t.eligible" :loading="checkingTicket === t.ticketNo"
            @click="confirmTicket(t)">确认检票</GlassButton>
        </li>
      </ul>
    </GlassPanel>
    <GlassPanel v-else-if="intent === 'lookup' || intent === 'check'" class="check-results" material="dense">
      <GlassSkeleton :lines="2" label="正在更新核验结果" />
    </GlassPanel>
    <GlassEmptyState v-else-if="lookupComplete && number.trim() && !errorText" class="service-empty ocean-glass ocean-glass--dense"
      title="未找到匹配的船票" description="请核对班次编号与票号或订单号。" />
    <GlassPanel v-if="stats" class="check-records" material="dense" aria-labelledby="check-records-heading">
      <div class="service-heading">
        <h2 id="check-records-heading">检票记录</h2>
        <span class="ocean-numeric">共 {{ total }} 条</span>
      </div>
      <GlassSkeleton v-if="intent === 'page'" :lines="1" label="正在更新检票记录" />
      <GlassTable v-if="records.length" label="检票记录" class="check-records__table">
        <thead><tr><th scope="col">检票时间</th><th scope="col">乘客</th><th scope="col">座位</th><th scope="col">票号</th><th scope="col">检票员</th></tr></thead>
        <tbody><tr v-for="r in records" :key="r.ticketNo">
          <td><time :datetime="r.checkedAt">{{ r.checkedAt?.replace("T", " ").slice(0, 19) }}</time></td><td data-check-private>{{ r.passengerName }}</td><td>{{ r.seatNo }}</td>
          <td class="check-code" data-check-private>{{ r.ticketNo }}</td><td data-check-private>{{ r.inspectorName }}</td>
        </tr></tbody>
      </GlassTable>
      <GlassEmptyState v-else-if="!busy" title="该班次暂无检票记录" />
      <footer class="manage-pages" aria-label="检票记录分页">
        <span class="ocean-numeric">第 {{ page }} 页</span>
        <div class="manage-actions">
          <GlassButton :disabled="page === 1" @click="movePage(-1)">上一页</GlassButton>
          <GlassButton :disabled="page * 10 >= total" @click="movePage(1)">下一页</GlassButton>
        </div>
      </footer>
    </GlassPanel>
  </fieldset>
</template>
