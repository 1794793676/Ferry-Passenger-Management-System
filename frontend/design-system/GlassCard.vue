<script setup lang="ts">
import GlassPanel from "./GlassPanel.vue";

withDefaults(defineProps<{ elevated?: boolean; material?: "standard" | "dense" | "float" }>(), {
  material: "standard",
});
</script>

<template>
  <GlassPanel as="article" :material="material" class="ocean-card" :class="{ 'ocean-card--lift': elevated }">
    <slot />
  </GlassPanel>
</template>
