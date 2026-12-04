<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId, watch } from "vue";
import { Close } from "@element-plus/icons-vue";
import GlassButton from "./GlassButton.vue";

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  title: string;
  placement?: "center" | "end";
  dismissOnBackdrop?: boolean;
  dismissible?: boolean;
}>(), { placement: "center", dismissible: true });
const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ dismiss: [] }>();
const dialog = ref<HTMLDialogElement>();
const titleId = useId();

function syncDialog() {
  const element = dialog.value;
  if (!element || element.open === open.value) return;
  if (open.value) element.showModal();
  else element.close();
}

function dismiss() {
  if (!props.dismissible) return;
  open.value = false;
  emit("dismiss");
}

function onNativeClose() {
  if (!dialog.value?.open && open.value) dismiss();
}

onMounted(syncDialog);
watch(open, syncDialog, { flush: "post" });
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" v-bind="$attrs" class="ocean-glass ocean-glass--float ocean-dialog"
      :class="`ocean-dialog--${placement}`" :aria-labelledby="titleId"
      @cancel.prevent="dismiss" @close="onNativeClose" @click.self="props.dismissOnBackdrop && dismiss()">
      <div class="ocean-dialog-content">
        <div class="ocean-dialog-heading">
          <h2 :id="titleId">{{ title }}</h2>
          <GlassButton variant="transparent" aria-label="关闭" :disabled="!dismissible" @click="dismiss">
            <template #icon><Close class="ocean-icon" aria-hidden="true" /></template>
          </GlassButton>
        </div>
        <slot />
        <div v-if="$slots.actions" class="ocean-dialog-actions"><slot name="actions" /></div>
      </div>
    </dialog>
  </Teleport>
</template>
