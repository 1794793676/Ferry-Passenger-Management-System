<template>
  <svg class="ocean-optics" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <filter id="ocean-surface-displacement" x="-10%" y="-20%" width="120%" height="140%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.013 0.027" numOctaves="1" seed="9" result="surface" />
        <feDisplacementMap in="SourceGraphic" in2="surface" scale="3" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>
</template>
