<script setup lang="ts">
import { computed } from "vue";
import { sailingDateTime, sailingDuration, type Sailing } from "./sailing";

const props = defineProps<{ sailing: Sailing; shared?: string }>();
const departure = computed(() => sailingDateTime(props.sailing.departureAt));
const arrival = computed(() => sailingDateTime(props.sailing.arrivalAt));
const duration = computed(() => sailingDuration(props.sailing.departureAt, props.sailing.arrivalAt));
</script>

<template>
  <div v-if="departure || arrival || sailing.originPort || sailing.destinationPort" class="journey-time">
    <div class="journey-time__endpoint">
      <span v-if="sailing.originPort" class="journey-time__port">{{ sailing.originPort }}</span>
      <time v-if="departure" :datetime="sailing.departureAt" class="ocean-numeric">
        <strong :data-ocean-shared-text="shared ? shared + ':departure' : undefined">{{ departure.slice(11) || departure }}</strong>
        <span v-if="departure.length > 10">{{ departure.slice(0, 10) }}</span>
      </time>
    </div>
    <div v-if="(departure || sailing.originPort) && (arrival || sailing.destinationPort)" class="journey-time__crossing">
      <div class="journey-time__track" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 14h18l-3 4H6l-3-4Zm4 0V9h9l2 5M10 9V6h4m-6 5h1m3 0h1m-9 10c1 0 2-.6 3-1 2 1 3 1 5 0 2 1 3 1 5 0 1 .4 2 1 3 1"/>
        </svg>
      </div>
      <span v-if="duration" class="ocean-numeric">{{ duration }}</span>
    </div>
    <div v-if="arrival || sailing.destinationPort" class="journey-time__endpoint journey-time__endpoint--end">
      <span v-if="sailing.destinationPort" class="journey-time__port">{{ sailing.destinationPort }}</span>
      <time v-if="arrival" :datetime="sailing.arrivalAt" class="ocean-numeric">
        <strong :data-ocean-shared-text="shared ? shared + ':arrival' : undefined">{{ arrival.slice(11) || arrival }}</strong>
        <span v-if="arrival.length > 10">{{ arrival.slice(0, 10) }}</span>
      </time>
    </div>
  </div>
</template>
