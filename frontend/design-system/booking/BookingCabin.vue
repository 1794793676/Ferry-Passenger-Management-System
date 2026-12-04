<script setup lang="ts">
import { computed } from "vue";
import { ArrowUp, Check } from "@element-plus/icons-vue";
import GlassPanel from "../GlassPanel.vue";
import GlassBadge from "../GlassBadge.vue";
import type { BookingPassenger, CabinSeat } from "./types";

const props = defineProps<{ seats: CabinSeat[]; people: BookingPassenger[]; pendingId?: number }>();
defineEmits<{ select: [seat: CabinSeat] }>();
const selected = computed(() => new Set(props.people.map(person => person.seatId)));
const legend = [
  { tone: "available", label: "可选" },
  { tone: "selected", label: "已选" },
  { tone: "sold", label: "已售" },
  { tone: "held", label: "锁定" },
];

function seatPresentation(seat: CabinSeat) {
  if (seat.status === "SOLD") return { tone: "sold", label: "已售" };
  if (seat.status !== "AVAILABLE") return { tone: "held", label: "锁定" };
  return selected.value.has(seat.id) ? legend[1] : legend[0];
}

const placement = computed(() => {
  const labels = props.seats.map(seat => /^(\d+)([A-D])$/.exec(seat.seatNo));
  const numbered = labels.every(Boolean);
  const paired = numbered && labels.every(label => label?.[2] === "A" || label?.[2] === "B");
  const rows = new Map<string, number>();
  const columns = paired ? [1, 3] : [1, 2, 4, 5];
  const positions = props.seats.map((seat, index) => {
    const label = numbered ? labels[index] : null;
    if (label && !rows.has(label[1])) rows.set(label[1], rows.size + 1);
    return {
      seat,
      ...seatPresentation(seat),
      style: label ? { gridRow: rows.get(label[1]), gridColumn: columns["ABCD".indexOf(label[2])] } : undefined,
    };
  });
  return { paired, positions };
});
</script>

<template>
  <GlassPanel class="booking-cabin" material="float" aria-labelledby="booking-cabin-title">
    <div class="booking-heading">
      <h3 id="booking-cabin-title">船舱选座</h3>
      <GlassBadge>已选 {{ people.length }} 座</GlassBadge>
    </div>
    <p class="booking-cabin__caption">座位按班次座位列表示意排列，每单最多 5 张。</p>
    <ul class="booking-legend" aria-label="座位状态">
      <li v-for="item in legend" :key="item.tone" :data-seat-tone="item.tone"><i aria-hidden="true"></i>{{ item.label }}</li>
    </ul>
    <div class="cabin-hull ocean-glass" data-ocean-refraction>
      <div class="cabin-bow">
        <ArrowUp class="ocean-icon" aria-hidden="true" /><span>船头方向</span>
      </div>
      <div class="cabin-scroll" role="region" aria-label="班次座位示意图" :tabindex="seats.length > 24 ? 0 : undefined">
        <div class="seats cabin-seats" :class="{ 'cabin-seats--paired': placement.paired }">
          <button v-for="{ seat, label, tone, style } in placement.positions" :key="seat.id" type="button" class="cabin-seat" :style="style"
            data-ocean-light data-ocean-ripple :data-seat-id="seat.id" :data-seat-tone="tone"
            :aria-label="seat.seatNo + ' · ' + label" :aria-busy="pendingId === seat.id || undefined"
            :aria-pressed="seat.status === 'AVAILABLE' ? selected.has(seat.id) : undefined"
            :disabled="seat.status !== 'AVAILABLE'" :class="{ primary: selected.has(seat.id) }"
            @click="$emit('select', seat)">
            <span>{{ seat.seatNo }}</span>
            <span v-if="pendingId === seat.id" class="ocean-spinner" aria-hidden="true"></span>
            <Check v-else-if="tone === 'selected'" class="ocean-icon" aria-hidden="true" />
            <small v-else-if="seat.status !== 'AVAILABLE'">{{ label }}</small>
          </button>
        </div>
      </div>
    </div>
    <p v-if="pendingId != null" class="booking-cabin__activity" role="status">正在更新座位…</p>
  </GlassPanel>
</template>
