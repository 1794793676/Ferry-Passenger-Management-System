<script setup lang="ts">
import { ref } from "vue";
import { ArrowDown, ArrowRight, Compass, Plus, Search, Switch } from "@element-plus/icons-vue";
import OceanOptics from "../OceanOptics.vue";
import {
  GlassPanel, GlassCard, GlassButton, GlassInput, GlassSelect, GlassDatePicker, GlassModal,
  GlassDrawer, GlassTabs, GlassTable, GlassBadge, GlassTooltip, GlassToast, GlassSkeleton,
  GlassEmptyState, GlassPagination, GlassProgress, GlassConfirmDialog,
} from "../index";

const colors = [
  ["极地白", "polar"], ["海雾蓝", "mist"], ["浅海青", "aqua"], ["品牌海洋蓝", "brand"],
  ["深海强调蓝", "deep"], ["墨海文字", "ink"], ["次级文字", "muted"], ["玻璃白", "white"],
];
const toastStates = [
  { label: "成功", tone: "success" }, { label: "警告", tone: "warning" },
  { label: "错误", tone: "error" }, { label: "信息", tone: "info" },
] as const;
const states = [...toastStates, { label: "不可用", tone: "unavailable" }] as const;
const tabs = [{ id: "overview", label: "概览" }, { id: "detail", label: "详情" }, { id: "locked", label: "不可用", disabled: true }];
const materials = [
  { title: "普通玻璃", detail: "29% 透白 · 36px 模糊", material: "standard" },
  { title: "高可读玻璃", detail: "68% 透白 · 24px 模糊", material: "dense" },
  { title: "悬浮玻璃", detail: "56% 透白 · 42px 模糊", material: "float" },
] as const;

const displayName = ref("");
const density = ref<string | number>("comfortable");
const date = ref("");
const tab = ref("overview");
const page = ref(1);
const modal = ref(false);
const drawer = ref(false);
const confirmation = ref(false);
const submitted = ref("");
const decision = ref("");

function submitPreview() {
  submitted.value = `${displayName.value} · ${density.value === "compact" ? "紧凑" : "舒展"} · ${date.value}`;
}
</script>

<template>
  <OceanOptics />
  <div class="showcase">
    <div class="preview-header">
      <a class="preview-brand" href="#top"><span><Compass class="ocean-icon" aria-hidden="true" /></span>海渡客运</a>
      <nav aria-label="预览导航">
        <a href="#materials">材质</a><a href="#controls">控件</a><a href="#feedback">反馈</a>
      </nav>
    </div>

    <main id="top">
      <section class="preview-hero" aria-labelledby="preview-title">
        <div class="hero-light" aria-hidden="true"></div>
        <div class="hero-copy">
          <div class="hero-kicker">HAIDU DESIGN SYSTEM</div>
          <h1 id="preview-title">海洋液态玻璃</h1>
          <p>用于轮渡客运界面的浅色主题、玻璃材质与交互组件。可在下方直接体验控件与反馈。</p>
          <a class="preview-jump" href="#controls">浏览组件 <ArrowDown class="ocean-icon" aria-hidden="true" /></a>
        </div>
        <div class="hero-demo">
          <GlassPanel material="float" class="hero-sample">
            <div class="hero-sample-title">
              <span class="sample-icon"><Switch class="ocean-icon" aria-hidden="true" /></span>
              <div><strong>悬浮玻璃</strong><span>Ocean Liquid Glass</span></div>
              <ArrowRight class="ocean-icon" aria-hidden="true" />
            </div>
            <div class="sample-actions"><GlassBadge tone="info">浅色主题</GlassBadge><span>56% · 42px</span></div>
          </GlassPanel>
        </div>
      </section>

      <section id="materials" class="preview-section" aria-labelledby="materials-title">
        <div class="section-heading"><h2 id="materials-title">材质与配色</h2><span>三种玻璃表面 · 八种基础色</span></div>
        <div class="material-grid">
          <GlassCard v-for="item in materials" :key="item.material" :material="item.material" elevated>
            <h3>{{ item.title }}</h3><p>{{ item.detail }}</p>
          </GlassCard>
        </div>
        <div class="swatches">
          <div v-for="[label, token] in colors" :key="token"><span :style="{ background: `var(--ocean-${token})` }" aria-hidden="true" />{{ label }}</div>
        </div>
      </section>

      <section id="controls" class="preview-section" aria-labelledby="controls-title">
        <div class="section-heading"><h2 id="controls-title">操作与表单</h2></div>
        <div class="preview-grid">
          <GlassPanel>
            <h3>按钮</h3>
            <div class="preview-actions">
              <GlassButton variant="primary" @click="GlassToast.success('已触发主操作')"><template #icon><Plus class="ocean-icon" aria-hidden="true" /></template>主操作</GlassButton>
              <GlassButton @click="GlassToast.info('已触发次级操作')">次级操作</GlassButton>
              <GlassButton variant="transparent" @click="GlassToast.info('已触发透明操作')">透明操作</GlassButton>
              <GlassButton variant="danger" @click="confirmation = true">危险操作</GlassButton>
              <GlassButton disabled>不可用</GlassButton>
              <GlassButton loading>处理中</GlassButton>
            </div>
            <h3 class="subheading">滑块标签</h3>
            <GlassTabs v-model="tab" :tabs="tabs" label="标签切换预览">
              <template #panel-overview><p>通过方向键或点击切换标签。</p></template>
              <template #panel-detail><p>当前显示详情内容。</p></template>
            </GlassTabs>
          </GlassPanel>
          <GlassPanel material="dense">
            <h3>原生表单</h3>
            <form class="preview-form" @submit.prevent="submitPreview">
              <label>显示名称<GlassInput v-model="displayName" placeholder="请输入名称" required autocomplete="off" /></label>
              <label>显示密度<GlassSelect v-model="density"><option value="comfortable">舒展</option><option value="compact">紧凑</option></GlassSelect></label>
              <label>预览日期<GlassDatePicker v-model="date" required /></label>
              <label>错误输入示例<GlassInput model-value="格式有误" error="请输入有效内容" /></label>
              <label>禁用输入示例<GlassInput model-value="当前不可编辑" disabled /></label>
              <div class="preview-submit"><GlassButton type="submit" variant="primary">提交预览表单</GlassButton><output aria-live="polite">{{ submitted }}</output></div>
            </form>
          </GlassPanel>
        </div>
      </section>

      <section id="feedback" class="preview-section" aria-labelledby="feedback-title">
        <div class="section-heading"><h2 id="feedback-title">反馈与信息展示</h2></div>
        <div class="preview-grid">
          <GlassPanel material="dense">
            <h3>状态标签与表格</h3>
            <GlassTable label="组件状态示例">
              <thead><tr><th scope="col">状态</th><th scope="col">Token</th></tr></thead>
              <tbody><tr v-for="state in states" :key="state.tone"><td><GlassBadge :tone="state.tone">{{ state.label }}</GlassBadge></td><td><code>--ocean-{{ state.tone }}</code></td></tr></tbody>
            </GlassTable>
            <GlassPagination v-model="page" :total="24" />
          </GlassPanel>
          <GlassPanel>
            <h3>弹层与提示</h3>
            <div class="preview-actions">
              <GlassButton @click="modal = true">打开弹窗</GlassButton>
              <GlassButton @click="drawer = true">打开抽屉</GlassButton>
              <GlassButton @click="confirmation = true">打开确认</GlassButton>
              <GlassTooltip text="按 Escape 可收起提示。" v-slot="{ describedBy }"><GlassButton :aria-describedby="describedBy">查看提示</GlassButton></GlassTooltip>
            </div>
            <div class="preview-actions preview-toasts">
              <GlassButton v-for="state in toastStates" :key="state.tone" variant="transparent"
                @click="GlassToast({ type: state.tone, message: `${state.label}消息预览`, showClose: true })">{{ state.label }}消息</GlassButton>
            </div>
            <output class="preview-decision" aria-live="polite">{{ decision }}</output>
            <h3 class="subheading">进度与加载</h3>
            <div class="preview-progress"><GlassProgress :value="68" label="线形进度" /><GlassProgress :value="68" label="环形进度" variant="ring" /></div>
            <GlassSkeleton label="骨架加载示例" />
          </GlassPanel>
        </div>
        <GlassPanel class="preview-empty"><GlassEmptyState title="暂无项目" description="这里展示列表没有内容时的状态。"><template #actions><GlassButton variant="transparent" @click="GlassToast.info('当前没有可显示的预览项目')"><template #icon><Search class="ocean-icon" aria-hidden="true" /></template>重新查看</GlassButton></template></GlassEmptyState></GlassPanel>
      </section>
    </main>

    <GlassModal v-model="modal" title="空间弹窗" dismiss-on-backdrop>
      <p>浮层可通过关闭按钮、遮罩或 Escape 收起。关闭后焦点回到打开按钮。</p>
      <template #actions><GlassButton variant="primary" @click="modal = false">完成</GlassButton></template>
    </GlassModal>
    <GlassDrawer v-model="drawer" title="侧边抽屉">
      <p>侧边浮层提供详情区域，可放置更多只读信息或后续模块的内容。</p>
      <GlassProgress :value="100" label="预览完成度" />
    </GlassDrawer>
    <GlassConfirmDialog v-model="confirmation" title="确认操作" danger
      @confirm="decision = '已确认操作'" @cancel="decision = '已取消确认'">
      <p>这个示例只更新预览中的确认结果。</p>
    </GlassConfirmDialog>
  </div>
</template>
