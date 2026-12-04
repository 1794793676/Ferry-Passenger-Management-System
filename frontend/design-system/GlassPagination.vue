<script setup lang="ts">
import { computed } from "vue";
import { ArrowLeft, ArrowRight } from "@element-plus/icons-vue";
import GlassButton from "./GlassButton.vue";

const props = withDefaults(defineProps<{ total: number; pageSize?: number; disabled?: boolean }>(), { pageSize: 10 });
const model = defineModel<number>({ required: true });
const pages = computed(() => Math.max(1, Math.ceil(props.total / Math.max(props.pageSize, 1))));
const current = computed(() => Math.min(Math.max(model.value, 1), pages.value));
</script>

<template>
  <nav class="ocean-pagination" aria-label="分页">
    <GlassButton :disabled="disabled || current <= 1" @click="model = current - 1">
      <template #icon><ArrowLeft class="ocean-icon" aria-hidden="true" /></template>
      上一页
    </GlassButton>
    <span class="ocean-numeric" aria-live="polite">第 {{ current }} / {{ pages }} 页</span>
    <GlassButton :disabled="disabled || current >= pages" @click="model = current + 1">
      下一页
      <ArrowRight class="ocean-icon" aria-hidden="true" />
    </GlassButton>
  </nav>
</template>
