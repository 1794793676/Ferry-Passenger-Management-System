<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Clock } from "@element-plus/icons-vue";
import GlassPanel from "../GlassPanel.vue";
import GlassProgress from "../GlassProgress.vue";

const props = defineProps<{ deadline: string; remaining: number }>();
const initial = ref(1);
watch(() => props.deadline, () => { initial.value = Math.max(props.remaining, 1); }, { immediate: true });
const text = computed(() => {
  const minutes = Math.floor(props.remaining / 60);
  return `${String(minutes).padStart(2, "0")}:${String(props.remaining % 60).padStart(2, "0")}`;
});
const tone = computed(() => {
  if (!props.deadline) return "idle";
  if (props.remaining < 15) return "critical";
  if (props.remaining < 60) return "warning";
  return "active";
});
</script>

<template>
  <GlassPanel class="booking-clock" :data-booking-clock="tone" material="dense" aria-labelledby="booking-clock-title">
    <GlassProgress v-if="deadline" class="booking-clock__ring" variant="ring" label="锁座剩余秒数" :value="remaining" :max="initial">
      <template #value>{{ text }}</template>
    </GlassProgress>
    <span v-else class="booking-clock__idle" aria-hidden="true"><Clock class="ocean-icon" /></span>
    <div>
      <h3 id="booking-clock-title">{{ deadline ? "本次选座剩余时间" : "选座锁定" }}</h3>
      <p v-if="!deadline">选座成功后显示锁座时间。</p>
      <p v-else aria-live="polite">{{ remaining === 0 ? "锁座时间已到。" : remaining < 60 ? "锁座即将到期。" : "当前座位已临时保留。" }}超时后提交将重新确认余座。</p>
    </div>
  </GlassPanel>
</template>
