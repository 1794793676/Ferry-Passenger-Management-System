<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import { navigationGroups, navigationIcon, type NavigationEntry } from "./navigation";

const props = defineProps<{
  entries: readonly NavigationEntry[];
  active: string;
  passenger?: boolean;
  compact?: boolean;
}>();
const emit = defineEmits<{ select: [path: string] }>();
const groups = computed(() => navigationGroups(props.entries, Boolean(props.passenger)));
const hint = ref<{ label: string; x: number; y: number }>();
const hintId = useId();

function showHint(event: Event, label: string) {
  if (!props.compact || !(event.currentTarget instanceof HTMLElement)) return;
  const rect = event.currentTarget.getBoundingClientRect();
  hint.value = { label, x: rect.right + 12, y: rect.top + rect.height / 2 };
}

function select(path: string) {
  hint.value = undefined;
  emit("select", path);
}

watch(() => props.compact, () => { hint.value = undefined; });
</script>

<template>
  <nav class="app-navigation" :class="{ 'app-navigation--passenger': passenger, 'app-navigation--compact': compact }"
    aria-label="主要导航" data-ocean-nav @scroll.passive="hint = undefined" @keydown.esc="hint = undefined">
    <span class="ocean-nav-marker" aria-hidden="true"></span>
    <div v-for="group in groups" :key="group.label" class="app-navigation__group">
      <p v-if="group.label" class="app-navigation__label">{{ group.label }}</p>
      <button v-for="entry in group.entries" :key="entry.path" type="button" class="app-navigation__item"
        :class="{ primary: active === entry.path }" :aria-current="active === entry.path ? 'page' : undefined"
        :aria-label="entry.label" :aria-describedby="hint?.label === entry.label ? hintId : undefined"
        @pointerenter="showHint($event, entry.label)" @pointerleave="hint = undefined"
        @focus="showHint($event, entry.label)" @blur="hint = undefined" @click="select(entry.path)">
        <component :is="navigationIcon(entry.path, Boolean(passenger))" class="ocean-icon" aria-hidden="true" />
        <span>{{ entry.label }}</span>
      </button>
    </div>
  </nav>
  <Teleport to="body">
    <div v-if="hint" :id="hintId" class="app-navigation__hint ocean-glass ocean-glass--float" role="tooltip"
      :style="{ left: `${hint.x}px`, top: `${hint.y}px` }">{{ hint.label }}</div>
  </Teleport>
</template>
