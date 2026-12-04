<script setup lang="ts">
const props = withDefaults(defineProps<{
  variant?: "primary" | "secondary" | "transparent" | "danger";
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  loading?: boolean;
}>(), { variant: "secondary", type: "button" });

</script>

<template>
  <button class="ocean-button" :class="`ocean-button--${variant}`"
    :type="type" :disabled="props.disabled || loading" :aria-busy="loading || undefined">
    <span v-if="loading" class="ocean-spinner" aria-hidden="true" />
    <slot v-else name="icon" />
    <slot />
  </button>
</template>
