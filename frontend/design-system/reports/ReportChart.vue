<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { init, use, type ECharts } from "echarts/core";
import { BarChart, LineChart, PieChart, type BarSeriesOption, type LineSeriesOption } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import GlassPanel from "../GlassPanel.vue";
import GlassEmptyState from "../GlassEmptyState.vue";
import { graphData, reportLabels, type ReportGraph, type ReportRow } from "./report-data";

use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

const props = defineProps<{ definition: ReportGraph; rows: ReportRow[] }>();
const element = ref<HTMLElement>();
const dataset = computed(() => graphData(props.definition, props.rows));
const hasData = computed(() => dataset.value.categories.length > 0);
const zeroDonut = computed(() => props.definition.kind === "donut" && !dataset.value.values[0]?.some(value => value != null && value > 0));
let chart: ECharts | undefined;
let size: ResizeObserver | undefined;
const motion = matchMedia("(prefers-reduced-motion: reduce), (update: slow)");
const resize = () => chart?.resize();

function options(el: HTMLElement): EChartsOption {
  const styles = getComputedStyle(el);
  const token = (name: string) => styles.getPropertyValue("--ocean-" + name).trim();
  const { definition } = props;
  const { categories, values } = dataset.value;
  const horizontal = definition.kind === "bars";
  const colors = [token("deep"), token("aqua"), token("brand"), "#377f97", "#578c9e", "#79aabe", "#3d6d8a", "#b0d4e3"];
  const base: EChartsOption = {
    backgroundColor: "transparent",
    color: colors,
    textStyle: { fontFamily: token("font"), color: token("ink"), fontSize: 12 },
    animation: !motion.matches && !document.hidden,
    animationDuration: 620,
    animationDurationUpdate: 320,
    animationEasing: "cubicOut",
    tooltip: {
      trigger: definition.kind === "donut" ? "item" : "axis", confine: true,
      className: "report-chart-tooltip", backgroundColor: token("polar"), borderColor: token("border"),
      textStyle: { color: token("ink"), fontFamily: token("font") },
      valueFormatter: value => value == null || value === "-" ? "暂无数据" : `${value}${definition.unit}`,
    },
  };
  if (definition.kind === "donut") {
    return {
      ...base,
      legend: { type: "scroll", bottom: 0, left: "center", width: "90%", textStyle: { color: token("ink"), width: 95, overflow: "truncate" } },
      series: [{
        name: definition.title, type: "pie", radius: ["42%", "69%"], center: ["50%", "43%"],
        label: { show: false }, stillShowZeroSum: false, animationType: "scale", animationTypeUpdate: "transition",
        animationDelay: index => Math.min(index, 8) * 35,
        itemStyle: { borderColor: token("polar"), borderWidth: 2, borderRadius: 4 },
        emphasis: { scaleSize: 7 },
        data: categories.map((name, index) => ({ name, value: values[0][index] ?? undefined })),
      }],
    };
  }
  const category = { type: "category" as const, data: categories, inverse: horizontal,
    axisTick: { show: false }, axisLine: { lineStyle: { color: token("line") } },
    axisLabel: { color: token("muted"), overflow: "truncate" as const, width: horizontal ? 103 : undefined, hideOverlap: true } };
  const value = { type: "value" as const, minInterval: definition.unit === "张" ? 1 : undefined,
    max: definition.unit === "%" ? 100 : undefined, splitLine: { lineStyle: { color: token("line"), type: "dashed" as const } },
    axisLabel: { color: token("muted"), formatter: definition.unit === "%" ? "{value}%" : "{value}" } };
  return {
    ...base,
    legend: definition.kind === "columns" ? { bottom: 0, textStyle: { color: token("ink") } } : undefined,
    grid: { left: horizontal ? 114 : 56, right: 16, top: 14, bottom: definition.kind === "columns" ? 54 : 34 },
    xAxis: horizontal ? value : category,
    yAxis: horizontal ? category : value,
    series: definition.fields.map((field, index): BarSeriesOption | LineSeriesOption => {
      const name = reportLabels[field];
      if (definition.kind === "area") return {
        type: "line", name, data: values[index], symbol: "circle", symbolSize: 7, smooth: false,
        lineStyle: { width: 3 },
        areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: "rgba(54,127,173,.36)" }, { offset: 1, color: "rgba(137,206,221,.04)" }] } },
      };
      return { type: "bar", name, data: values[index], barMaxWidth: 24, itemStyle: { borderRadius: horizontal ? [0, 5, 5, 0] : [5, 5, 0, 0] },
        emphasis: { focus: "series" } };
    }),
  };
}

function render() {
  const el = element.value;
  if (el && chart) chart.setOption(options(el));
}
function destroy() {
  size?.disconnect();
  chart?.dispose();
  size = chart = undefined;
  motion.removeEventListener("change", render);
  window.removeEventListener("resize", resize);
}
watch(element, el => {
  destroy();
  if (!el) return;
  chart = init(el);
  size = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(resize);
  size?.observe(el);
  if (!size) window.addEventListener("resize", resize);
  motion.addEventListener("change", render);
  render();
}, { flush: "post" });
watch(dataset, render, { flush: "post" });
onBeforeUnmount(destroy);
</script>

<template>
  <GlassPanel class="report-chart" material="dense" data-ocean-light :data-report-chart="definition.id">
    <header class="report-chart__head">
      <h2>{{ definition.title }}</h2><span>{{ definition.unit }}</span>
    </header>
    <div v-if="hasData && !zeroDonut" ref="element" class="report-chart__canvas" role="img"
      :aria-label="definition.title + '，完整数值见统计明细'"></div>
    <GlassEmptyState v-else :title="zeroDonut && hasData ? '合计为 0' : '所选范围暂无记录'"
      :description="zeroDonut && hasData ? '构成比例在合计为零时不适用。' : undefined" />
    <p v-if="dataset.omitted" class="report-chart__note">图中显示前 {{ dataset.categories.length }} 项，全部数据见统计明细。</p>
  </GlassPanel>
</template>
