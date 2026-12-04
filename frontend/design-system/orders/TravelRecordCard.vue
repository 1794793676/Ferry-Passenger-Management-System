<script setup lang="ts">
import { computed } from "vue";
import { ArrowRight, Ship } from "@element-plus/icons-vue";
import GlassBadge from "../GlassBadge.vue";
import GlassButton from "../GlassButton.vue";
import GlassCard from "../GlassCard.vue";
import { sailingDateTime } from "../sailings/sailing";
import { statusTone, type TravelRecord } from "./presentation";

const props = defineProps<{ record: TravelRecord; ticket?: boolean; label?: string; shared?: string }>();
defineEmits<{ open: [] }>();
const state = computed(() => props.record.travelStatus || props.record.status);
const route = computed(() => props.record.routeName || [props.record.originPort, props.record.destinationPort].filter(Boolean).join(" → "));
</script>

<template>
  <GlassCard class="travel-record" material="dense" elevated data-ocean-light data-ocean-refraction data-ocean-stagger :data-ocean-shared="shared">
    <div class="travel-record__route">
      <span class="travel-record__number">{{ ticket ? '票号' : '订单号' }} {{ ticket ? record.ticketNo : record.orderNo }}</span>
      <h2 :data-ocean-shared-text="shared && route ? shared + ':title' : undefined">{{ route || (ticket ? record.ticketNo : record.orderNo) }}</h2>
      <p v-if="record.departureAt || record.arrivalAt" class="ocean-numeric">
        {{ sailingDateTime(record.departureAt) }}{{ record.arrivalAt ? ' → ' + sailingDateTime(record.arrivalAt) : '' }}
      </p>
      <p v-if="record.vesselName"><Ship class="ocean-icon" aria-hidden="true" /> {{ record.vesselName }}</p>
    </div>
    <div class="travel-record__meta">
      <GlassBadge v-if="state" :tone="statusTone(state)">{{ label }}</GlassBadge>
      <p v-if="record.passengerName || record.seatNo"><span data-order-private>{{ record.passengerName }}</span> {{ record.seatNo ? '· 座位 ' + record.seatNo : '' }}</p>
      <p v-else-if="record.tickets?.length" data-order-private>{{ record.tickets.map(item => [item.passengerName, item.seatNo].filter(Boolean).join(' ')).join('、') }}</p>
      <p v-if="record.createdAt">创建于 {{ sailingDateTime(record.createdAt) }}</p>
    </div>
    <div class="travel-record__action">
      <strong v-if="(record.totalAmount ?? record.fare) != null" class="ocean-numeric">¥ {{ record.totalAmount ?? record.fare }}</strong>
      <GlassButton @click="$emit('open')">详情<ArrowRight class="ocean-icon" aria-hidden="true" /></GlassButton>
    </div>
  </GlassCard>
</template>
