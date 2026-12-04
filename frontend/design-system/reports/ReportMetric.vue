<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { DataAnalysis, Histogram, Money, Tickets, Wallet } from "@element-plus/icons-vue";
import GlassCard from "../GlassCard.vue";
import { metricUnits, reportLabels, reportNumber } from "./report-data";

const props = defineProps<{ field: string; value: unknown }>();
const unit = computed(() => metricUnits[props.field]);
const target = computed(() => unit.value ? reportNumber(props.value) : null);
const value = ref(0);
const icons: Record<string, typeof Money> = { soldCount: Tickets, refundCount: Tickets, saleAmount: Wallet, netIncome: Money, refundAmount: Histogram };
const number = (v: number) => v.toLocaleString("zh-CN", { minimumFractionDigits: unit.value === "元" ? 2 : 0, maximumFractionDigits: 2 });
const finalNumber = computed(() => target.value != null ? number(target.value) : String(props.value ?? "暂无数据"));
let frame = 0;
watch(target, to => {
  cancelAnimationFrame(frame);
  if (to == null) { value.value = 0; return; }
  if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches || matchMedia("(update: slow)").matches) {
    value.value = to;
    return;
  }
  const from = value.value;
  const start = performance.now();
  function draw(now: number) {
    const progress = Math.min((now - start) / 420, 1);
    value.value = progress === 1 ? to! : from + (to! - from) * (1 - (1 - progress) ** 3);
    if (progress < 1) frame = requestAnimationFrame(draw);
  }
  if (from !== to) frame = requestAnimationFrame(draw);
}, { immediate: true });
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <GlassCard class="report-metric" :class="{ 'report-metric--lead': field === 'netIncome' }" elevated data-ocean-stagger
    data-ocean-light data-ocean-refraction :data-metric="field" :aria-label="`${reportLabels[field] || field} ${finalNumber} ${unit || ''}`">
    <div class="report-metric__head">
      <span>{{ reportLabels[field] || field }}</span>
      <component :is="icons[field] || DataAnalysis" class="report-metric__icon ocean-icon" aria-hidden="true" />
    </div>
    <div class="report-metric__value" aria-hidden="true">
      <strong class="ocean-numeric">{{ target != null ? number(unit === '张' ? Math.round(value) : value) : finalNumber }}</strong>
      <span v-if="target != null">{{ unit }}</span>
    </div>
  </GlassCard>
</template>
