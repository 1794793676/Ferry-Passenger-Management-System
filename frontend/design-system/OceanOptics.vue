<template>
  <svg class="ocean-optics" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <filter id="ocean-surface-displacement" x="-10%" y="-20%" width="120%" height="140%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.012 0.075" numOctaves="2" seed="9" result="surface" />
        <feDisplacementMap in="SourceGraphic" in2="surface" scale="13" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>
</template>
