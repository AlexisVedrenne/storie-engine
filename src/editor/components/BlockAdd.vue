<template>
  <button
    type="button"
    class="block-add"
    :class="{ over, small: blocks.length }"
    :aria-label="t('appBuilder.add')"
    @click.stop="editor.choose($event.currentTarget, blocks, at())"
    @dragover="onDragOver"
    @dragleave="over = false"
    @drop="onDrop"
  >
    {{ blocks.length ? '+' : t('appBuilder.add') }}
  </button>
</template>

<script setup>
// The end of each list of blocks of an app: add one there, or drop one.
import { inject, ref } from 'vue'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  blocks: { type: Array, required: true },
  // What stays after it, if anything.
  before: { type: Object, default: null },
})
const editor = inject('blockEditor')
const { t } = useEditorI18n()
const over = ref(false)

const at = () => (props.before ? props.blocks.indexOf(props.before) : props.blocks.length)

function onDragOver(event) {
  if (!editor.canDrop(props.blocks)) return
  event.preventDefault()
  event.stopPropagation()
  over.value = true
}
function onDrop(event) {
  if (!over.value) return
  event.preventDefault()
  event.stopPropagation()
  over.value = false
  editor.drop(props.blocks, at())
}
</script>

<style scoped>
.block-add {
  flex-shrink: 0;
  align-self: stretch;
  min-width: 34px;
  min-height: 42px;
  padding: 4px 10px;
  border: 1.5px dashed rgba(255, 255, 255, 0.35);
  border-radius: 10px;
  background: none;
  color: rgba(255, 255, 255, 0.8);
  font: 400 14px var(--font-ui);
  cursor: pointer;
}

.block-add.small {
  min-height: 28px;
}

.block-add:hover,
.block-add.over {
  border-color: var(--color-accent);
  color: #fff;
}
</style>
