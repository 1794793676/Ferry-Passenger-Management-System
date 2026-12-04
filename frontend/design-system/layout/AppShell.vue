<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { Bell, Expand, Fold, Menu } from "@element-plus/icons-vue";
import GlassDrawer from "../GlassDrawer.vue";
import "../components.css";
import AppAccount from "./AppAccount.vue";
import AppNavigation from "./AppNavigation.vue";
import OceanBrand from "./OceanBrand.vue";
import type { NavigationEntry } from "./navigation";

const props = defineProps<{
  entries: readonly NavigationEntry[];
  active: string;
  title: string;
  roleLabel: string;
  name?: string;
  passenger: boolean;
}>();
const emit = defineEmits<{ select: [path: string]; logout: [] }>();
const narrow = matchMedia("(max-width: 760px)");
const medium = matchMedia("(max-width: 1100px)");
const mobile = ref(narrow.matches);
const tablet = ref(medium.matches);
const scrolled = ref(false);
const drawer = ref(false);
const stickyHeader = ref<HTMLElement>();
const compactPreference = ref<boolean | null>(null);
const compact = computed(() => compactPreference.value ?? tablet.value);
const notices = computed(() => props.entries.find(entry => entry.path === "/notices"));

function syncViewport() {
  mobile.value = narrow.matches;
  tablet.value = medium.matches;
}

function syncScroll() {
  const next = window.scrollY > 18;
  if (scrolled.value !== next) scrolled.value = next;
}

function select(path: string) {
  drawer.value = false;
  emit("select", path);
}

onMounted(() => {
  syncViewport();
  syncScroll();
  narrow.addEventListener("change", syncViewport);
  medium.addEventListener("change", syncViewport);
  window.addEventListener("scroll", syncScroll, { passive: true });
});
onUnmounted(() => {
  narrow.removeEventListener("change", syncViewport);
  medium.removeEventListener("change", syncViewport);
  window.removeEventListener("scroll", syncScroll);
});
watch(mobile, (value) => { if (!value) drawer.value = false; });
watch(stickyHeader, (header, _, onCleanup) => {
  if (!header) return;
  const root = document.documentElement;
  const updateClearance = () => {
    const gutter = Number.parseFloat(getComputedStyle(header).top) || 0;
    root.style.setProperty("--app-sticky-clearance", `${header.offsetHeight + gutter * 2}px`);
  };
  const size = new ResizeObserver(updateClearance);
  size.observe(header);
  updateClearance();
  onCleanup(() => {
    size.disconnect();
    root.style.removeProperty("--app-sticky-clearance");
  });
}, { flush: "post" });
</script>

<template>
  <div class="app-shell" :class="[passenger ? 'app-shell--passenger' : 'app-shell--desk', { 'app-shell--compact': !passenger && compact }]">
    <header v-if="passenger" ref="stickyHeader" class="app-passenger-bar ocean-glass ocean-glass--float" :class="{ 'app-shell--scrolled': scrolled }"
      data-ocean-light data-ocean-refraction>
      <OceanBrand />
      <AppNavigation :entries="entries" :active="active" passenger @select="select" />
      <AppAccount :name="name" :role-label="roleLabel" @profile="select('/auth/me')" @logout="emit('logout')" />
    </header>
    <aside v-else-if="!mobile" class="app-sidebar ocean-glass ocean-glass--float" data-ocean-light data-ocean-refraction>
      <div class="app-sidebar__head">
        <OceanBrand />
        <button class="app-icon-button" type="button" :aria-label="compact ? '展开侧栏' : '折叠侧栏'"
          :title="compact ? '展开侧栏' : '折叠侧栏'" :aria-expanded="!compact" @click="compactPreference = !compact">
          <component :is="compact ? Expand : Fold" class="ocean-icon" aria-hidden="true" />
        </button>
      </div>
      <AppNavigation :entries="entries" :active="active" :compact="compact" @select="select" />
    </aside>

    <div class="app-shell__body">
      <header v-if="!passenger" ref="stickyHeader" class="app-work-top ocean-glass ocean-glass--float" :class="{ 'app-shell--scrolled': scrolled }">
        <button v-if="mobile" class="app-icon-button" type="button" aria-label="打开导航" :aria-expanded="drawer" @click="drawer = true">
          <Menu class="ocean-icon" aria-hidden="true" />
        </button>
        <div class="app-work-top__location" aria-label="当前位置">
          <span>{{ roleLabel }}</span><span aria-hidden="true">/</span><strong>{{ title }}</strong>
        </div>
        <button v-if="notices" class="app-icon-button app-work-top__notice" type="button" aria-label="消息中心" title="消息中心" @click="select(notices.path)">
          <Bell class="ocean-icon" aria-hidden="true" />
        </button>
        <AppAccount :name="name" :role-label="roleLabel" @profile="select('/auth/me')" @logout="emit('logout')" />
      </header>
      <slot />
    </div>

    <GlassDrawer v-if="!passenger && mobile" v-model="drawer" title="工作台导航" class="app-nav-drawer" dismiss-on-backdrop>
      <AppNavigation :entries="entries" :active="active" @select="select" />
    </GlassDrawer>
  </div>
</template>
