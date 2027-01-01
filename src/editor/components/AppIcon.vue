<template>
  <span
    class="app-icon-tile"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      background: app.iconImage ? 'transparent' : app.color,
    }"
  >
    <img v-if="app.iconImage" :src="app.iconImage" alt="" />
    <q-icon v-else :name="app.icon" :size="`${Math.round(size * 0.52)}px`" color="white" />
  </span>
</template>

<script setup>
// The icon of an app, as on the phone's home screen.
defineProps({
  // An item of the store's `mergedAppRegistry`.
  app: { type: Object, required: true },
  size: { type: Number, default: 42 },
})
</script>

<style scoped>
.app-icon-tile {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 26%;
}

img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
