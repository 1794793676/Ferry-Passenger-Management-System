<script setup lang="ts">
import { computed } from "vue";
import { CircleCheck, Printer, Ship } from "@element-plus/icons-vue";
import GlassBadge from "../GlassBadge.vue";
import GlassButton from "../GlassButton.vue";
import GlassPanel from "../GlassPanel.vue";
import OceanBrand from "../layout/OceanBrand.vue";
import SailingTimeline from "../sailings/SailingTimeline.vue";
import { sailingDateTime, type Sailing } from "../sailings/sailing";
import { statusTone, type TravelRecord } from "./presentation";

const props = defineProps<{ record: TravelRecord & Sailing; label?: string; shared?: string; hidePrint?: boolean }>();
defineEmits<{ print: [] }>();
const state = computed(() => props.record.travelStatus || props.record.status);
const route = computed(() => props.record.routeName || [props.record.originPort, props.record.destinationPort].filter(Boolean).join(" → "));
</script>

<template>
  <GlassPanel class="ticket voyage-ticket" material="float" data-ocean-light data-ocean-refraction :data-ocean-shared="shared" aria-label="电子船票">
    <div class="voyage-ticket__body">
      <div class="voyage-ticket__brand">
        <OceanBrand />
        <span>电子船票</span>
      </div>
      <h2 :data-ocean-shared-text="shared && route ? shared + ':title' : undefined">{{ route || record.ticketNo }}</h2>
      <SailingTimeline :sailing="record" />
      <dl class="voyage-ticket__facts">
        <div v-if="record.passengerName"><dt>乘客</dt><dd data-order-private>{{ record.passengerName }}</dd></div>
        <div v-if="record.seatNo"><dt>座位</dt><dd>{{ record.seatNo }}</dd></div>
        <div v-if="record.sailingNo"><dt>班次</dt><dd>{{ record.sailingNo }}</dd></div>
        <div v-if="record.vesselName"><dt>船舶</dt><dd><Ship class="ocean-icon" aria-hidden="true" /> {{ record.vesselName }}</dd></div>
        <div v-if="record.fare != null"><dt>票价</dt><dd class="ocean-numeric">¥ {{ record.fare }}</dd></div>
      </dl>
    </div>
    <div class="voyage-ticket__stub">
      <div v-if="state === 'CHECKED_IN'" class="voyage-ticket__stamp"><CircleCheck class="ocean-icon" aria-hidden="true" />{{ label }}</div>
      <GlassBadge v-else-if="state" :tone="statusTone(state)">{{ state === 'REFUNDED' ? "已退票" : label }}</GlassBadge>
      <time v-if="record.checkedAt" class="ocean-numeric">{{ sailingDateTime(record.checkedAt) }}</time>
      <div class="voyage-ticket__placeholder">
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M4 14V4h10m12 0h10v10m0 12v10H26m-12 0H4V26M10 20h20" />
        </svg>
        <small>二维码占位 · 演示用</small>
      </div>
      <p class="voyage-ticket__number">票号 <strong>{{ record.ticketNo }}</strong></p>
      <GlassButton v-if="!hidePrint" @click="$emit('print')"><Printer class="ocean-icon" aria-hidden="true" /> 打开打印版</GlassButton>
    </div>
  </GlassPanel>
</template>
