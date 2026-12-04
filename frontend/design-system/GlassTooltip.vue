<script setup lang="ts">
import { ref, useId } from "vue";

withDefaults(defineProps<{ text: string; align?: "start" | "end" }>(), { align: "start" });
const tooltipId = useId();
const dismissed = ref(false);

function dismiss(event: KeyboardEvent) {
  if (dismissed.value) return;
  event.preventDefault();
  event.stopPropagation();
  dismissed.value = true;
}
</script>

<template>
  <span class="ocean-tooltip-anchor" :class="{ 'ocean-tooltip-dismissed': dismissed }"
    @keydown.esc="dismiss" @focusin="dismissed = false" @pointerenter="dismissed = false">
    <slot :described-by="tooltipId" />
    <span :id="tooltipId" class="ocean-glass ocean-glass--float ocean-tooltip"
      :class="`ocean-tooltip--${align}`" role="tooltip">{{ text }}</span>
  </span>
</template>
