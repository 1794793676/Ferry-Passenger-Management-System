<script setup lang="ts">
import { computed } from "vue";
import { ArrowRight, Ship } from "@element-plus/icons-vue";
import GlassBadge from "../GlassBadge.vue";
import GlassButton from "../GlassButton.vue";
import GlassCard from "../GlassCard.vue";
import SailingTimeline from "./SailingTimeline.vue";
import type { Sailing } from "./sailing";

const props = defineProps<{ sailing: Sailing; statusLabel?: string; shared?: string }>();
defineEmits<{ open: [] }>();
const tone = computed(() => {
  switch (props.sailing.status) {
    case "ON_SALE": return "success";
    case "CANCELLED": return "error";
    case "DEPARTED":
    case "COMPLETED": return "unavailable";
    default: return "info";
  }
});
</script>

<template>
  <GlassCard class="journey-card" material="float" elevated data-ocean-light data-ocean-refraction data-ocean-stagger
    :data-ocean-shared="shared">
    <div class="journey-card__heading">
      <h3 v-if="sailing.routeName" :data-ocean-shared-text="shared ? shared + ':title' : undefined">{{ sailing.routeName }}</h3>
      <GlassBadge v-if="statusLabel" :tone="tone">{{ statusLabel }}</GlassBadge>
    </div>
    <SailingTimeline :sailing="sailing" :shared="shared" />
    <div class="journey-card__metadata">
      <span v-if="sailing.vesselName"><Ship class="ocean-icon" aria-hidden="true" />{{ sailing.vesselName }}</span>
      <span class="ocean-numeric">班次编号 {{ sailing.id }}<template v-if="sailing.availableSeats != null"> · 余 {{ sailing.availableSeats }} 座</template></span>
    </div>
    <div class="journey-card__actions">
      <div v-if="sailing.fare != null" class="journey-card__fare">
        <strong class="ocean-numeric">¥ {{ sailing.fare }}</strong>
        <span>/ 人</span>
      </div>
      <GlassButton @click="$emit('open')">查看座位<ArrowRight class="ocean-icon" aria-hidden="true" /></GlassButton>
    </div>
  </GlassCard>
</template>
