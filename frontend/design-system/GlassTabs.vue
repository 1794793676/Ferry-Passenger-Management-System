<script setup lang="ts">
import { computed, nextTick, useId } from "vue";

type Tab = { id: string; label: string; disabled?: boolean };
const props = defineProps<{ tabs: readonly Tab[]; label: string }>();
const model = defineModel<string>({ required: true });
const baseId = useId();
const active = computed(() => props.tabs.find((tab) => tab.id === model.value && !tab.disabled)
  ?? props.tabs.find((tab) => !tab.disabled));
const activeIndex = computed(() => props.tabs.findIndex((tab) => tab.id === active.value?.id));
const tabId = (id: string) => `${baseId}-tab-${id}`;
const panelId = (id: string) => `${baseId}-panel-${id}`;

async function onKeydown(event: KeyboardEvent) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const candidates = props.tabs.filter((tab) => !tab.disabled);
  if (!candidates.length) return;
  event.preventDefault();
  const index = candidates.findIndex((tab) => tab.id === active.value?.id);
  const direction = event.key === "ArrowLeft" ? -1 : 1;
  const next = event.key === "Home" ? 0 : event.key === "End" ? candidates.length - 1
    : (index + direction + candidates.length) % candidates.length;
  model.value = candidates[next].id;
  await nextTick();
  document.getElementById(tabId(candidates[next].id))?.focus();
}
</script>

<template>
  <div class="ocean-tab-scroll">
    <div class="ocean-tabs" role="tablist" :aria-label="label"
      :style="{ '--tab-count': Math.max(1, tabs.length), '--tab-index': activeIndex }" @keydown="onKeydown">
      <span v-if="active" class="ocean-tab-slider" aria-hidden="true" />
      <button v-for="tab in tabs" :id="tabId(tab.id)" :key="tab.id" type="button" role="tab"
        :aria-selected="active?.id === tab.id" :aria-controls="panelId(tab.id)"
        :disabled="tab.disabled" :tabindex="active?.id === tab.id ? 0 : -1" @click="model = tab.id">
        {{ tab.label }}
      </button>
    </div>
  </div>
  <div v-for="tab in tabs" v-show="active?.id === tab.id" :id="panelId(tab.id)" :key="tab.id"
    class="ocean-tab-panel" role="tabpanel" :aria-labelledby="tabId(tab.id)" tabindex="0">
    <slot :name="`panel-${tab.id}`" :tab="tab" />
  </div>
</template>
