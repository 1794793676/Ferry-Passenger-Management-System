<script setup lang="ts">
import { ArrowRight } from "@element-plus/icons-vue";
import GlassTable from "../GlassTable.vue";
import GlassBadge from "../GlassBadge.vue";
import { maskPhone } from "../orders/presentation";
import { archivedLabel, manageTitles, manageTone } from "./management";

defineProps<{ kind: string; rows: Record<string, any>[]; show: (value: unknown) => string }>();
const columns: Record<string, string[]> = {
  sailings: ["班次编号", "航线 / 船舶", "发船 / 到达", "票价", "座位", "上座率", "状态 / 归档"],
  routes: ["航线", "出发港 → 到达港", "航行时间", "描述"],
  vessels: ["船舶", "船型", "座位容量", "状态", "描述"],
  users: ["用户名 / 姓名", "角色", "账号状态", "手机号"],
  me: ["账号", "姓名", "角色", "状态"],
};
</script>

<template>
  <GlassTable :label="manageTitles[kind] + '列表'" class="manage-table" :class="'manage-table--' + kind">
    <thead><tr><th v-for="name in columns[kind]" :key="name" scope="col">{{ name }}</th><th scope="col">操作</th></tr></thead>
    <tbody>
      <tr v-for="r in rows" :key="r.id" data-ocean-light>
        <template v-if="kind === 'sailings'">
          <th scope="row"><strong class="manage-code">{{ r.sailingNo || show(r.id) }}</strong><span v-if="r.sailingNo" class="manage-sub">编号 {{ r.id }}</span></th>
          <td><strong>{{ show(r.routeName) }}</strong><span class="manage-sub">{{ show(r.vesselName) }}</span>
            <span v-if="r.originPort && r.destinationPort" class="manage-sub">{{ r.originPort }} → {{ r.destinationPort }}</span>
          </td>
          <td class="manage-time"><span>{{ show(r.departureAt).replace(/(:\d{2})\.\d+$/, "$1") }}</span>
            <span class="manage-sub">{{ show(r.arrivalAt).replace(/(:\d{2})\.\d+$/, "$1") }}</span></td>
          <td class="manage-nowrap">{{ r.fare == null ? "—" : "¥ " + r.fare }}</td>
          <td class="manage-seat-count">
            <span>总 {{ show(r.totalSeats) }}</span>
            <span>已售 {{ show(r.soldSeats) }} · 余 {{ show(r.availableSeats) }}</span>
            <span v-if="r.heldSeats != null" class="manage-sub">锁定 {{ r.heldSeats }}</span>
          </td>
          <td>{{ r.occupancyPct == null ? "—" : r.occupancyPct + "%" }}</td>
          <td><GlassBadge :tone="manageTone(r.status)">{{ show(r.status) }}</GlassBadge>
            <span v-if="archivedLabel(r.deleted)" class="manage-sub">{{ archivedLabel(r.deleted) }}</span></td>
        </template>
        <template v-else-if="kind === 'routes'">
          <th scope="row"><strong>{{ r.name }}</strong><span class="manage-sub">编号 {{ r.id }}</span></th>
          <td><span class="manage-route">{{ r.originPort }} <ArrowRight class="ocean-icon" aria-label="前往" /> {{ r.destinationPort }}</span></td>
          <td class="manage-nowrap">{{ r.durationMinutes == null ? "—" : r.durationMinutes + " 分钟" }}</td>
          <td class="manage-description">{{ show(r.description) }}</td>
        </template>
        <template v-else-if="kind === 'vessels'">
          <th scope="row"><strong>{{ r.name }}</strong><span class="manage-sub">编号 {{ r.id }}</span></th>
          <td><GlassBadge>{{ show(r.vesselType) }}</GlassBadge></td>
          <td class="manage-nowrap">{{ show(r.capacity) }}</td>
          <td>{{ r.status != null ? show(r.status) : archivedLabel(r.deleted) || "—" }}</td>
          <td class="manage-description">{{ show(r.description) }}</td>
        </template>
        <template v-else>
          <th scope="row"><strong data-manage-private>{{ r.username }}</strong><span class="manage-sub">编号 {{ r.id }}</span>
            <span v-if="kind === 'users'" class="manage-sub" data-manage-private>{{ show(r.realName) }}</span></th>
          <td v-if="kind === 'me'" data-manage-private>{{ show(r.realName) }}</td>
          <td><GlassBadge>{{ show(r.role) }}</GlassBadge></td>
          <td><GlassBadge v-if="r.enabled != null" :tone="manageTone(Boolean(r.enabled))">{{ r.enabled ? "已启用" : "已禁用" }}</GlassBadge><span v-else>—</span></td>
          <td v-if="kind === 'users'" data-manage-private>{{ r.mobile ? maskPhone(r.mobile) : "—" }}</td>
        </template>
        <td><div class="manage-actions"><slot name="actions" :row="r" /></div></td>
      </tr>
    </tbody>
  </GlassTable>
</template>
