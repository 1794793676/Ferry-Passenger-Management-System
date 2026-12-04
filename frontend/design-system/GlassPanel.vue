<script setup lang="ts">
withDefaults(defineProps<{
  as?: "div" | "section" | "article" | "aside" | "form" | "nav";
  material?: "standard" | "dense" | "float";
}>(), { as: "section", material: "standard" });
</script>

<template>
  <component :is="as" class="ocean-glass ocean-panel" :class="`ocean-glass--${material}`">
    <slot />
  </component>
</template>
