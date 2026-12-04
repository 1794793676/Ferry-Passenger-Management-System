<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from "vue";
import { Calendar, Download, Printer, Warning } from "@element-plus/icons-vue";
import { api, query, download } from "./api";
import { ElMessage } from "element-plus";
import GlassPanel from "./design-system/GlassPanel.vue";
import GlassButton from "./design-system/GlassButton.vue";
import GlassDatePicker from "./design-system/GlassDatePicker.vue";
import GlassSelect from "./design-system/GlassSelect.vue";
import GlassSkeleton from "./design-system/GlassSkeleton.vue";
import GlassEmptyState from "./design-system/GlassEmptyState.vue";
import GlassTable from "./design-system/GlassTable.vue";
import ReportMetric from "./design-system/reports/ReportMetric.vue";
import { graphDefinitions, reportCell, reportLabels, reportTabs, type ReportPayload } from "./design-system/reports/report-data";
import "./design-system/reports/reports.css";

const ReportChart = defineAsyncComponent(() => import("./design-system/reports/ReportChart.vue"));
const demo = import.meta.env.MODE === "demo";
const props = defineProps<{ path: string }>();
const admin = props.path.startsWith("/admin");
const q = ref<{ startDate?: string | number; endDate?: string | number; period?: string | number; routeId?: string | number }>(admin ? { period: "DAY" } : {});
const data = ref<ReportPayload>();
const tab = ref<keyof typeof reportTabs>("dailySales");
const applied = ref("");
const routes = ref<{ id: number; name: string }[]>([]);
const busy = ref(false);
const errorText = ref("");
const routeChoice = computed({
  get: () => q.value.routeId ?? "",
  set: (value: string | number) => { q.value.routeId = value; },
});
const summary = computed(() => admin ? data.value?.summary?.[0] : data.value?.totals);
const metrics = computed(() => {
  const entries = Object.entries(summary.value ?? {});
  const lead = entries.find(([field]) => field === "netIncome");
  return lead ? [lead, ...entries.filter(([field]) => field !== "netIncome")] : entries;
});
const details = computed(() => data.value?.[tab.value] ?? []);
const columns = computed(() => Object.keys(details.value[0] ?? {}));
const graphs = computed(() => graphDefinitions.filter(graph => !demo || Boolean(data.value?.[graph.source])));
const visibleTabs = computed(() => Object.entries(reportTabs).filter(([key]) => !demo || Boolean(data.value?.[key as keyof typeof reportTabs])) as [keyof typeof reportTabs, string][]);
const selectedLow = (value: unknown) => tab.value === "occupancy" && Number(value) < 50;

async function load() {
  busy.value = true;
  errorText.value = "";
  try {
    const suffix = query(q.value);
    data.value = await api(props.path + suffix);
    applied.value = suffix;
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error);
    ElMessage.error(errorText.value);
  } finally {
    busy.value = false;
  }
}

onMounted(async () => {
  await load();
  if (admin)
    try {
      let page = 1, result;
      do {
        result = await api("/admin/routes?pageSize=50&page=" + page++);
        routes.value.push(...result.records);
      } while (result.records.length && routes.value.length < result.total);
    } catch (error) {
      ElMessage.error(error instanceof Error ? error.message : String(error));
    }
});

function openReport(kind: "export" | "print") {
  return download(props.path + "/" + kind + applied.value, kind === "export" ? "运营报表.xlsx" : undefined)
    .catch((error: Error) => ElMessage.error(error.message));
}
</script>

<template>
  <div class="reports-workspace" :class="{ 'reports-workspace--staff': !admin }">
    <p v-if="demo">演示报表按本页示例订单汇总。日期筛选、个人业绩和完整统计请在本地版查看。</p>
    <GlassPanel v-if="!demo" as="form" material="float" class="report-filters" aria-label="报表筛选"
      data-ocean-light data-ocean-refraction @submit.prevent="load">
      <label><span><Calendar class="ocean-icon" aria-hidden="true" /> 开始日期</span><GlassDatePicker v-model="q.startDate" /></label>
      <label><span><Calendar class="ocean-icon" aria-hidden="true" /> 结束日期</span><GlassDatePicker v-model="q.endDate" /></label>
      <template v-if="admin">
        <label>统计周期
          <GlassSelect aria-label="统计周期" v-model="q.period">
            <option value="DAY">按日</option><option value="WEEK">按周</option><option value="MONTH">按月</option>
          </GlassSelect>
        </label>
        <label>航线
          <GlassSelect aria-label="航线" v-model="routeChoice">
            <option value="">全部航线</option>
            <option v-for="r in routes" :key="r.id" :value="r.id">{{ r.name }}</option>
          </GlassSelect>
        </label>
      </template>
      <GlassButton type="submit" variant="primary" :loading="busy">更新报表</GlassButton>
    </GlassPanel>
    <div v-if="busy && data" class="report-refresh"><GlassSkeleton :lines="1" label="正在更新报表" /></div>
    <p v-if="errorText" role="alert" class="report-error ocean-glass ocean-glass--dense">
      <Warning class="ocean-icon" aria-hidden="true" />{{ errorText }}<span v-if="data">当前显示上一次成功查询的结果。</span>
    </p>
    <section class="report-overview" aria-labelledby="report-overview-title">
      <div class="report-section-heading">
        <div>
          <h2 id="report-overview-title">{{ admin ? "运营总览" : "业绩汇总" }}</h2>
          <p v-if="data">金额单位为元。净收入已计入退款和改签差额。</p>
        </div>
        <div v-if="admin && data" class="report-export">
          <GlassButton v-if="!demo" @click="openReport('export')"><Download class="ocean-icon" aria-hidden="true" />导出 Excel</GlassButton>
          <GlassButton @click="openReport('print')"><Printer class="ocean-icon" aria-hidden="true" />打印报表</GlassButton>
        </div>
      </div>
      <div v-if="metrics.length" class="report-metrics" :data-metric-count="metrics.length">
        <ReportMetric v-for="[field, value] in metrics" :key="field" :field="field" :value="value" />
      </div>
      <div v-else-if="busy" class="report-metrics">
        <GlassPanel v-for="index in (admin ? 4 : 2)" :key="index" class="report-placeholder" material="dense">
          <GlassSkeleton :lines="2" :label="index === 1 ? '正在加载业绩指标' : ''" />
        </GlassPanel>
      </div>
      <GlassEmptyState v-else-if="data" title="所选范围暂无汇总数据" />
    </section>
    <template v-if="admin && data">
      <div class="report-bento" aria-label="运营图表">
        <ReportChart v-for="graph in graphs" :key="graph.id" :definition="graph" :rows="data[graph.source] || []" />
      </div>
      <GlassPanel class="report-details" material="dense" aria-labelledby="report-details-title">
        <h2 id="report-details-title">统计明细</h2>
        <div class="report-details__tabs">
          <nav aria-label="报表明细分类" data-ocean-nav>
            <span class="ocean-nav-marker" aria-hidden="true"></span>
            <button v-for="[key, label] in visibleTabs" :key="key" type="button" :aria-pressed="tab === key"
              :class="{ primary: tab === key }" @click="tab = key">{{ label }}</button>
          </nav>
        </div>
        <p v-if="tab === 'occupancy'" class="report-chart__note"><Warning class="ocean-icon" aria-hidden="true" /> 班次上座率低于 50% 时标记为低上座率。</p>
        <GlassTable v-if="details.length" :label="reportTabs[tab]">
          <thead><tr><th v-for="key in columns" :key="key" scope="col">{{ reportLabels[key] || key }}</th></tr></thead>
          <tbody>
            <tr v-for="(row, index) in details" :key="index" :class="{ low: selectedLow(row.occupancyPct) }">
              <td v-for="key in columns" :key="key">
                {{ reportCell(row[key]) }}
                <span v-if="key === 'occupancyPct' && selectedLow(row.occupancyPct)" class="report-low" :aria-label="'低上座率'">
                  <Warning class="ocean-icon" aria-hidden="true" />
                </span>
              </td>
            </tr>
          </tbody>
        </GlassTable>
        <GlassEmptyState v-else title="所选范围暂无记录" />
      </GlassPanel>
    </template>
  </div>
</template>
