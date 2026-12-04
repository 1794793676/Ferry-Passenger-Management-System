<script setup lang="ts">
import GlassInput from "./GlassInput.vue";

withDefaults(defineProps<{ type?: "date" | "time" | "datetime-local" }>(), { type: "date" });
</script>

<template>
  <GlassInput :type="type" />
</template>
