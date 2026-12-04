<script setup lang="ts">
import { Warning } from "@element-plus/icons-vue";
import GlassBadge from "../GlassBadge.vue";
import GlassButton from "../GlassButton.vue";
import { maskPhone } from "../orders/presentation";
import { archivedLabel, manageTone, maskIdentity } from "./management";

const props = defineProps<{
  kind: string;
  mode: string;
  form: Record<string, any>;
  fields: string[];
  labels: Record<string, string>;
  types: Record<string, string>;
  choices: Record<string, Record<string, string>>;
  show: (value: unknown) => string;
  formId: string;
  busy: boolean;
  inline?: boolean;
}>();
defineEmits<{ save: [] }>();

function detailValue(key: string, value: unknown) {
  if (key === "deleted") return archivedLabel(value) || props.show(value);
  if (key === "occupancyPct" && value != null) return value + "%";
  if (["users", "me"].includes(props.kind) && typeof value === "string") {
    if (key === "mobile") return maskPhone(value);
    if (key === "identityNo") return maskIdentity(value);
  }
  return props.show(value);
}
</script>

<template>
  <div v-if="mode === '详情'" class="manage-editor">
    <dl class="manage-facts">
      <template v-for="(value, key) in form" :key="key">
        <div v-if="labels[key]">
          <dt>{{ labels[key] }}</dt>
          <dd :data-manage-private="['username','realName','mobile','identityNo'].includes(key) || undefined">{{ detailValue(key, value) }}</dd>
        </div>
      </template>
    </dl>
    <section v-if="form.sailings?.length" class="manage-related">
      <h3>关联班次</h3>
      <ul><li v-for="s in form.sailings" :key="s.id">
        <span>{{ show(s.departureAt) }} · {{ s.vesselName }}</span>
        <GlassBadge :tone="manageTone(s.status)">{{ show(s.status) }}</GlassBadge>
      </li></ul>
    </section>
    <section v-if="form.seats?.length" class="manage-related">
      <h3>座位清单</h3>
      <p>按接口返回的座位编号排列。</p>
      <ul class="manage-seat-map"><li v-for="seat in form.seats" :key="seat.id">
        <GlassBadge :tone="manageTone(seat.status)">{{ seat.seatNo }}<template v-if="seat.status"> · {{ show(seat.status) }}</template></GlassBadge>
      </li></ul>
    </section>
  </div>
  <form v-else :id="formId" class="manage-editor" @submit.prevent="$emit('save')">
    <p v-if="mode === '批量'" class="manage-editor__hint">
      <Warning class="ocean-icon" aria-hidden="true" /> 提交后由系统检查日期范围、班次与船舶冲突。
    </p>
    <fieldset class="manage-editor__fields" :disabled="busy">
      <label v-for="key in fields" :key="key" :class="{ 'manage-editor__wide': key === 'description' }">
        {{ labels[key] }}
        <select v-if="choices[key]" v-model="form[key]" class="ocean-control" :aria-label="labels[key]" required>
          <option v-for="(label, id) in choices[key]" :key="id" :value="id" :disabled="key === 'role' && id === 'PASSENGER'">{{ label }}</option>
        </select>
        <input v-else v-model="form[key]" class="ocean-control" :required="key !== 'description'"
          :type="types[key] || 'text'" :step="key === 'fare' ? 0.01 : undefined" />
      </label>
      <GlassButton v-if="inline" type="submit" variant="primary">保存</GlassButton>
    </fieldset>
  </form>
</template>
