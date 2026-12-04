<script setup lang="ts">
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <div class="ocean-empty">
    <span class="ocean-empty-icon" aria-hidden="true"><slot name="icon">
      <svg class="ocean-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">
        <path d="M4 13h16l-3 4H7l-3-4Zm5 0V8h6l2 5m-5-5V5M2 20c2 0 3-1 4-1s2 1 4 1 3-1 4-1 2 1 4 1 3-1 4-1" />
      </svg>
    </slot></span>
    <p><strong>{{ title }}</strong></p>
    <p v-if="description">{{ description }}</p>
    <slot name="actions" />
  </div>
</template>
