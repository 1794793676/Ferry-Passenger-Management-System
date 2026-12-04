<script setup lang="ts">
import { ref, useId, watch, type Component } from "vue";
import { Hide, View } from "@element-plus/icons-vue";
import GlassInput from "../GlassInput.vue";

const props = defineProps<{
  label: string;
  icon: Component;
  name: string;
  password?: boolean;
  autocomplete?: string;
  inputmode?: "text" | "tel";
}>();
const model = defineModel<string | number>();
const id = useId();
const revealed = ref(false);

watch(() => props.autocomplete, () => { revealed.value = false; });
watch(model, value => { if (!value) revealed.value = false; });
</script>

<template>
  <div class="auth-field" :class="{ 'auth-field--password': password }">
    <label :for="id">{{ label }}</label>
    <div class="auth-field__control">
      <component :is="icon" class="ocean-icon auth-field__icon" aria-hidden="true" />
      <GlassInput :id="id" v-model="model" :name="name" :type="password && !revealed ? 'password' : 'text'"
        :autocomplete="autocomplete" :inputmode="inputmode" required />
      <button v-if="password" type="button" class="auth-field__reveal" :aria-controls="id"
        :aria-label="revealed ? '隐藏密码' : '显示密码'" @click="revealed = !revealed">
        <component :is="revealed ? Hide : View" class="ocean-icon" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
