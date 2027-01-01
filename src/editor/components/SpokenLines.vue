<template>
  <div class="spoken">
    <div v-for="(line, i) in modelValue || []" :key="i" class="spoken-line">
      <PickMenu
        :model-value="line[who]"
        :options="people"
        :aria-label="t('stepSettings.speaker')"
        @update:model-value="(id) => patch(i, { [who]: id })"
      />
      <button
        type="button"
        class="remove"
        :aria-label="t('stepSettings.removeLine')"
        :title="t('stepSettings.removeLine')"
        @click="commit(modelValue.filter((_, j) => j !== i))"
      >
        <q-icon name="close" size="14px" />
      </button>
      <EmojiText
        ref="textRefs"
        class="spoken-text"
        :model-value="line.text"
        :placeholder="t('chapterFlow.write')"
        :label="t('stepSettings.lineN', { n: i + 1 })"
        @update:model-value="(text) => patch(i, { text })"
        @keydown.enter.exact.prevent="add(i + 1)"
      />
    </div>
    <button type="button" class="add" @click="add((modelValue || []).length)">
      {{ addLabel }}
    </button>
  </div>
</template>

<script setup>
// A short list of "who says what" that is not a conversation of its own: the
// lines of a call, false messages, comments.
import { nextTick, onBeforeUnmount, ref } from 'vue'
import EmojiText from '@/editor/components/EmojiText.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  // The key holding the speaker: `from`, or `author` for comments.
  who: { type: String, default: 'from' },
  people: { type: Array, required: true },
  // Two people taking turns: a new line goes to the other one.
  turns: { type: Array, required: true },
  addLabel: { type: String, required: true },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useEditorI18n()
const textRefs = ref([])

const commit = (lines) => emit('update:modelValue', lines)
const patch = (i, change) =>
  commit(props.modelValue.map((line, j) => (j === i ? { ...line, ...change } : line)))

async function add(at) {
  const lines = [...(props.modelValue || [])]
  const before = lines[at - 1]?.[props.who]
  const speaker = before === props.turns[0] ? props.turns[1] : props.turns[0]
  lines.splice(at, 0, { [props.who]: speaker, text: '' })
  commit(lines)
  await nextTick()
  textRefs.value[at]?.$el.querySelector('textarea').focus()
}

// Nothing written in it: it was never a line.
onBeforeUnmount(() => {
  const written = (props.modelValue || []).filter((line) => line.text?.trim())
  if (written.length !== (props.modelValue || []).length) commit(written)
})
</script>

<style scoped>
.spoken {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.spoken-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  width: 100%;
}

.spoken-line > :first-child {
  justify-self: start;
}

.spoken-text {
  grid-column: 1 / -1;
}

.remove,
.add {
  padding: var(--space-1) var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  cursor: pointer;
}

.remove:hover,
.add:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}
</style>
