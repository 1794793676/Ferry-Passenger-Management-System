<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import { createCaustics } from "./caustics";

const props = defineProps<{ mode: "immersive" | "abstract"; composition?: "auth" | "journey"; quiet?: boolean }>();
const canvas = ref<HTMLCanvasElement>();
const photoReady = ref(false);
const ferryPhoto = new URL("./assets/bay-ferry.webp", import.meta.url).href;
let cleanup = () => {};

onMounted(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const slowDisplay = matchMedia("(update: slow)");
  const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || matchMedia("(pointer: coarse)").matches;
  const paint = createCaustics(canvas.value!, lowPower);
  if (!paint) return;

  let frame = 0;
  let lastPaint = 0;
  let elapsed = 0;

  function render(now: number) {
    if (!lastPaint) lastPaint = now;
    const interval = 1000 / (props.mode === "immersive" ? (lowPower ? 10 : 16) : (lowPower ? 5 : 8));
    if (now - lastPaint >= interval) {
      elapsed += Math.min(now - lastPaint, interval + 50) / 1000;
      paint?.(elapsed);
      lastPaint = now;
    }
    frame = requestAnimationFrame(render);
  }

  function sync() {
    cancelAnimationFrame(frame);
    lastPaint = 0;
    if (!props.quiet && !document.hidden && !reduced.matches && !slowDisplay.matches) {
      frame = requestAnimationFrame(render);
    }
  }

  paint(elapsed);
  sync();
  const stopQuiet = watch(() => props.quiet, sync);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  slowDisplay.addEventListener("change", sync);
  cleanup = () => {
    cancelAnimationFrame(frame);
    stopQuiet();
    document.removeEventListener("visibilitychange", sync);
    reduced.removeEventListener("change", sync);
    slowDisplay.removeEventListener("change", sync);
  };
});

onUnmounted(() => cleanup());
</script>

<template>
  <div class="ocean-scene" :data-scene="mode" :data-ocean-composition="composition" :data-ocean-quiet="quiet || undefined"
    :data-ocean-photo="photoReady && mode === 'immersive' || undefined" aria-hidden="true">
    <div class="ocean-scene-sea"></div>
    <div class="ocean-scene-air"></div>
    <svg class="ocean-coast" :viewBox="composition === 'journey' ? '0 145 1440 510' : '0 0 1440 900'"
      :preserveAspectRatio="composition === 'journey' ? 'xMidYMid slice' : 'xMinYMid slice'" focusable="false">
      <defs>
        <linearGradient id="ocean-island-far" x2="0" y2="1">
          <stop stop-color="#6fa1b5"/><stop offset="1" stop-color="#aecbd2"/>
        </linearGradient>
        <linearGradient id="ocean-island-near" x2="0" y2="1">
          <stop stop-color="#446f85"/><stop offset="1" stop-color="#80a9b5"/>
        </linearGradient>
        <linearGradient id="ocean-boat-hull" x2="0" y2="1">
          <stop stop-color="#fcfdff"/><stop offset=".59" stop-color="#e0f1f6"/><stop offset=".61" stop-color="#2f6f8e"/><stop offset="1" stop-color="#214d68"/>
        </linearGradient>
        <linearGradient id="ocean-wake" x2="1" y2="0"><stop stop-color="#f7ffff" stop-opacity="0"/><stop offset=".8" stop-color="#f7ffff" stop-opacity=".65"/><stop offset="1" stop-color="#f7ffff" stop-opacity="0"/></linearGradient>
      </defs>
      <path class="ocean-distant-coast" fill="#95b8c8" opacity=".58"
        d="M270 419c86-7 126-27 172-42 33-11 50-12 70-8 22 4 36 18 53 18 25 0 36-7 65 1 30 9 46 22 90 26l112 15H314Z" />
      <path fill="url(#ocean-island-far)" d="M0 393 42 381 80 384 108 372 148 375 174 359 199 354 234 368 265 367 308 389 355 386 385 399 448 411 530 426H0Z"/>
      <path fill="url(#ocean-island-near)" d="M0 376 28 369 57 377 85 388 103 386 128 398 157 399 185 413 221 424 260 428H0Z"/>
      <path fill="#dceef1" opacity=".6" d="M0 430c100-9 195-5 288-2 66 2 144 4 214-3-93 13-204 9-285 7-79-3-160 9-217 11Z"/>
      <g class="ocean-vessel">
        <path fill="url(#ocean-wake)" d="M90 544c142-12 308-12 642-31-209 20-364 29-642 31Z"/>
        <path fill="url(#ocean-wake)" opacity=".7" d="M138 561c121-5 248-10 441-31-118 20-286 30-441 31Z"/>
        <path fill="url(#ocean-boat-hull)" d="M357 485h208l112-18-55 47c-4 4-12 7-19 7H400c-18 0-33-17-43-36Z"/>
        <path fill="#f9fdff" d="M382 485l19-24h52l25-23h75l28 22h29l22 17-68 9Z"/>
        <path fill="#c4dfe9" d="M396 467h180l31 10-43 4H388Z"/>
        <path fill="#356783" d="m467 455 17-12h59l19 12Zm-57 14h156l17 5H405Z"/>
        <path fill="#3e7892" d="M456 471h4v9h-4Zm51 0h4v9h-4Zm52 0h4v9h-4Z"/>
        <path stroke="#5a8498" stroke-width="1.8" d="M511 439v-21m0 4 10 4m-14 5h8" fill="none"/>
        <path fill="none" stroke="#f6ffff" stroke-opacity=".75" stroke-width="2" d="M342 525c137 3 239 4 300-8"/>
      </g>
    </svg>
    <img v-if="mode === 'immersive'" class="ocean-scene-photo" :src="ferryPhoto" alt="" decoding="async"
      @load="photoReady = true" @error="photoReady = false" />
    <div class="ocean-ambient"><i></i><i></i><i></i><i></i></div>
    <div class="ocean-sun-trail"></div>
    <canvas ref="canvas" class="ocean-caustics"></canvas>
    <div class="ocean-grain"></div>
  </div>
</template>
