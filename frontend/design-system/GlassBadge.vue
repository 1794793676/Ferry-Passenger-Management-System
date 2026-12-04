<script setup lang="ts">
withDefaults(defineProps<{ tone?: "success" | "warning" | "error" | "info" | "unavailable" }>(), { tone: "info" });
</script>

<template>
  <span class="ocean-badge" :class="`ocean-tone--${tone}`"><slot /></span>
</template>
