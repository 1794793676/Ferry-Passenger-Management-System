<script setup lang="ts">
import { useId, type SelectHTMLAttributes } from "vue";

defineOptions({ inheritAttrs: false });
defineProps<{ error?: string }>();
const model = defineModel<string | number | (string | number)[]>();
const errorId = useId();
</script>

<template>
  <span class="ocean-field ocean-field--select" :class="{ 'ocean-field--multiple': $attrs.multiple !== undefined && $attrs.multiple !== false }">
    <select v-bind="$attrs" v-model="model" class="ocean-control"
      :aria-invalid="error ? 'true' : $attrs['aria-invalid'] as SelectHTMLAttributes['aria-invalid']"
      :aria-describedby="[$attrs['aria-describedby'], error && errorId].filter(Boolean).join(' ') || undefined">
      <slot />
    </select>
    <small v-if="error" :id="errorId" class="ocean-field-error">{{ error }}</small>
  </span>
</template>
