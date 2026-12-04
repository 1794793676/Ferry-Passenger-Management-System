<script setup lang="ts">
import GlassModal from "./GlassModal.vue";

defineProps<{ title: string }>();
const open = defineModel<boolean>({ required: true });
</script>

<template>
  <GlassModal v-model="open" :title="title" placement="end">
    <slot />
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
  </GlassModal>
</template>
