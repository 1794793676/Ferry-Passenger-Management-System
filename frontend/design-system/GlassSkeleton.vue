<script setup lang="ts">
withDefaults(defineProps<{ lines?: number; label?: string }>(), { lines: 3, label: "加载中" });
</script>

<template>
  <div class="ocean-skeleton" role="status" :aria-label="label">
    <span v-for="line in lines" :key="line" aria-hidden="true" />
  </div>
</template>
