<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(defineProps<{
  value: number;
  max?: number;
  label: string;
  variant?: "bar" | "ring";
}>(), { max: 100, variant: "bar" });
const limit = computed(() => Number.isFinite(props.max) && props.max > 0 ? props.max : 100);
const current = computed(() => Number.isFinite(props.value) ? Math.min(Math.max(props.value, 0), limit.value) : 0);
const percent = computed(() => `${Math.round(current.value / limit.value * 100)}%`);
</script>

<template>
  <div class="ocean-progress ocean-numeric" :class="`ocean-progress--${variant}`">
    <span class="ocean-progress-label">{{ label }}</span>
    <div class="ocean-progress-track" role="progressbar" :aria-label="label" :aria-valuenow="current"
      :aria-valuemin="0" :aria-valuemax="limit" :style="{ '--progress-value': percent }">
      <span v-if="variant === 'ring'" aria-hidden="true"><slot name="value">{{ percent }}</slot></span>
    </div>
    <span v-if="variant === 'bar'" aria-hidden="true">{{ percent }}</span>
  </div>
</template>
