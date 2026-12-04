<script setup lang="ts">
withDefaults(defineProps<{
  variant?: "standard" | "wide" | "booking" | "bento" | "immersive" | "login";
  title?: string;
}>(), { variant: "standard" });
</script>

<template>
  <main class="page-frame" :class="`page-frame--${variant}`" data-ocean-viewport>
    <div v-if="title || $slots.heading" class="page-frame__heading">
      <slot name="heading"><h1>{{ title }}</h1></slot>
    </div>
    <slot />
  </main>
</template>
