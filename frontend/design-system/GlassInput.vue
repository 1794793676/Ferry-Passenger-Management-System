<script setup lang="ts">
import { useId, type InputHTMLAttributes } from "vue";

defineOptions({ inheritAttrs: false });
defineProps<{ error?: string }>();
const model = defineModel<string | number>();
const errorId = useId();
</script>

<template>
  <span class="ocean-field">
    <input v-bind="$attrs" v-model="model" class="ocean-control"
      :aria-invalid="error ? 'true' : $attrs['aria-invalid'] as InputHTMLAttributes['aria-invalid']"
      :aria-describedby="[$attrs['aria-describedby'], error && errorId].filter(Boolean).join(' ') || undefined">
    <small v-if="error" :id="errorId" class="ocean-field-error">{{ error }}</small>
  </span>
</template>
