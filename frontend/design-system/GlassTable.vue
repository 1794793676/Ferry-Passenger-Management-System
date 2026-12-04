<script setup lang="ts">
defineProps<{ label: string }>();
</script>

<template>
  <div class="ocean-glass ocean-glass--dense ocean-table-scroll" role="region" :aria-label="label" tabindex="0">
    <table class="ocean-table ocean-numeric"><slot /></table>
  </div>
</template>
