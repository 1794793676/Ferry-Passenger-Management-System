<script setup lang="ts">
import { onMounted, onUnmounted, ref, useId } from "vue";
import { ArrowDown, SwitchButton, User } from "@element-plus/icons-vue";

defineProps<{ name?: string; roleLabel: string }>();
const emit = defineEmits<{ profile: []; logout: [] }>();
const expanded = ref(false);
const root = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
const panelId = useId();

function close(restoreFocus = false) {
  expanded.value = false;
  if (restoreFocus) trigger.value?.focus();
}

function onOutside(event: PointerEvent) {
  if (expanded.value && root.value && !event.composedPath().includes(root.value)) close();
}

function onEscape(event: KeyboardEvent) {
  if (event.key !== "Escape" || !expanded.value) return;
  event.preventDefault();
  close(true);
}

function onFocusOut(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !root.value?.contains(event.relatedTarget)) close();
}

onMounted(() => document.addEventListener("pointerdown", onOutside, { passive: true }));
onUnmounted(() => document.removeEventListener("pointerdown", onOutside));
</script>

<template>
  <div ref="root" class="app-account" @keydown="onEscape" @focusout="onFocusOut">
    <button ref="trigger" class="app-account__trigger" type="button" aria-label="账号菜单"
      :aria-expanded="expanded" :aria-controls="panelId" @click="expanded = !expanded">
      <span class="app-account__avatar" aria-hidden="true"><User class="ocean-icon" /></span>
      <span class="app-account__name" data-account-private>{{ name || roleLabel }}</span>
      <ArrowDown class="ocean-icon app-account__arrow" aria-hidden="true" />
    </button>
    <div v-show="expanded" :id="panelId" class="app-account__panel ocean-glass ocean-glass--float"
      data-ocean-light data-ocean-refraction aria-label="账号操作">
      <div class="app-account__identity">
        <strong data-account-private>{{ name || roleLabel }}</strong>
        <span>{{ roleLabel }}</span>
      </div>
      <button type="button" @click="close(true); emit('profile')"><User class="ocean-icon" aria-hidden="true" />个人中心</button>
      <button type="button" @click="close(true); emit('logout')"><SwitchButton class="ocean-icon" aria-hidden="true" />退出</button>
    </div>
  </div>
</template>
