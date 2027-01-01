<template>
  <div class="tabs-block">
    <component
      :is="editor ? 'div' : 'button'"
      v-for="(tab, i) in block.tabs || []"
      :key="i"
      type="button"
      class="tab-btn"
      :class="{ active: tab.screenId === activeScreenId }"
      @click="navigate(tab.screenId)"
    >
      <BlockText :target="tab" field="label" />
    </component>
  </div>
</template>

<script setup>
// Pure navigation between the custom app's own screens — no game state
// touched, deliberately kept in the "visual" v1 scope (see plan §1).
import { inject, ref } from 'vue'
import BlockText from './BlockText.vue'

defineProps({ block: { type: Object, required: true } })

const navigate = inject('customAppNavigate', () => {})
const activeScreenId = inject('customAppActiveScreenId', ref(null))
const editor = inject('blockEditor', null)

</script>

<style scoped>
.tabs-block {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 11px;
  background: var(--app-surface);
}

.tab-btn {
  text-align: center;
  flex: 1;
  background: none;
  border: none;
  border-radius: 9px;
  color: rgba(255, 255, 255, 0.55);
  font-size: 13px;
  font-weight: 600;
  padding: 8px 0;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.tab-btn.active {
  background: rgba(var(--app-primary-rgb), 0.35);
  color: var(--app-text);
}
</style>
