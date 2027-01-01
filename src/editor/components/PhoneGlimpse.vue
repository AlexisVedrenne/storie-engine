<template>
  <div class="glimpse" :style="frameStyle">
    <div class="glass">
      <div class="canvas" :inert="screen ? true : undefined">
        <LockScreen v-if="screen === 'lock'" />
        <HomeScreen v-else-if="screen === 'home'" />
        <slot v-else />
      </div>
    </div>
  </div>
</template>

<script setup>
// One screen of the phone, smaller. The lock and home screens are the game's
// own components, not a drawing of them: what is set here is exactly what the
// player gets. Nothing in them can be clicked.
import { computed } from 'vue'
import { useStoryStore } from '@/engine/stores/story'
import HomeScreen from '@/components/phone/HomeScreen.vue'
import LockScreen from '@/components/phone/LockScreen.vue'

defineProps({
  // 'lock', 'home', or '' to show the slot.
  screen: { type: String, default: '' },
})
const story = useStoryStore()

// Same variables as PhoneShell.vue sets on the real phone.
const frameStyle = computed(() => {
  const { accentColor, caseColor } = story.gameConfig || {}
  return {
    ...(accentColor ? { '--phone-accent': accentColor } : {}),
    ...(caseColor ? { '--phone-case': caseColor } : {}),
  }
})
</script>

<style scoped>
/* The game's screens are drawn for a width of 390px. */
.glimpse {
  --scale: 0.72;

  width: calc(390px * var(--scale) + 20px);
  height: calc(760px * var(--scale) + 20px);
  margin: 0 auto;
  padding: 10px;
  border: 1px solid var(--color-border);
  border-radius: 44px;
  background: var(--phone-case, #0b0b12);
}

.glass {
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 34px;
}

.canvas {
  width: 390px;
  height: 760px;
  background: #15121d;
  color: #fff;
  font-family: Roboto, sans-serif;
  transform: scale(var(--scale));
  transform-origin: 0 0;
}
</style>
