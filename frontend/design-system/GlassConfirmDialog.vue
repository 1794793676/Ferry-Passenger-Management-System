<script setup lang="ts">
import GlassButton from "./GlassButton.vue";
import GlassModal from "./GlassModal.vue";

withDefaults(defineProps<{
  title: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}>(), { confirmText: "确认", cancelText: "取消" });
const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ confirm: []; cancel: [] }>();

function respond(confirmed: boolean) {
  open.value = false;
  if (confirmed) emit("confirm");
  else emit("cancel");
}
</script>

<template>
  <GlassModal v-model="open" :title="title" @dismiss="respond(false)">
    <slot />
    <template #actions>
      <GlassButton autofocus @click="respond(false)">{{ cancelText }}</GlassButton>
      <GlassButton :variant="danger ? 'danger' : 'primary'" @click="respond(true)">{{ confirmText }}</GlassButton>
    </template>
  </GlassModal>
</template>
