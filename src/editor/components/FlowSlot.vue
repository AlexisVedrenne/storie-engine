<template>
  <div
    class="slot-line"
    :class="{ target: flow.dragging.value, over }"
    @dragover.prevent="over = true"
    @dragleave="over = false"
    @drop.prevent="onDrop"
  >
    <button
      type="button"
      :class="{ big: label }"
      :aria-label="label || t('chapterFlow.addHere')"
      :title="label ? undefined : t('chapterFlow.addHere')"
      @click="flow.pickStep($event.currentTarget, at, channel)"
    >
      + {{ label }}
    </button>
  </div>
</template>

<script setup>
// The line between two steps, with its "+": add a step there, or drop one.
import { inject, ref } from 'vue'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  // See src/project/chapterFlow.js
  at: { type: Object, required: true },
  // The conversation a message added here would most likely belong to.
  channel: { type: Object, default: null },
  label: { type: String, default: '' },
})
const { t } = useEditorI18n()
const flow = inject('chapterFlow')
const over = ref(false)

function onDrop() {
  over.value = false
  flow.drop(props.at)
}
</script>

<style scoped>
.slot-line {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 52px;
  flex-shrink: 0;
  background: linear-gradient(var(--path, #8d8696), var(--path, #8d8696)) center / 2px 100%
    no-repeat;
}

button {
  min-width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 99px;
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
  line-height: 1;
  cursor: pointer;
}

button:hover,
.over button {
  border-color: var(--color-accent);
  background: var(--color-surface-hover);
}

button.big {
  height: 40px;
  padding: 0 18px;
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-weight: 650;
}

/* Nothing inside takes the pointer: it would end the hover of the line. */
.target button {
  pointer-events: none;
  min-width: 120px;
  height: 36px;
  border: 2px dashed var(--color-accent);
}
</style>
