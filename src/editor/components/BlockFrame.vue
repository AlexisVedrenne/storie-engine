<template>
  <div
    ref="rootRef"
    class="block-frame"
    :class="[{ selected: editor.isSelected(block), floating: block.type === 'overlay' }, drop]"
    :data-block="block.type"
    @click.stop="editor.select(block)"
    @dragover="onDragOver"
    @dragleave="drop = ''"
    @drop="onDrop"
  >
    <div v-if="INERT.includes(block.type)" inert><slot /></div>
    <slot v-else />
    <span v-if="empty" class="empty">{{ empty }}</span>
    <div v-if="marks.length" class="marks">
      <span v-for="(mark, i) in marks" :key="i">{{ mark }}</span>
    </div>
    <span
      v-if="block.type !== 'overlay'"
      class="grip"
      draggable="true"
      :title="t('appBuilder.dragToMove')"
      @dragstart.stop="onDragStart"
      @dragend="editor.drag.value = null"
    >
      <q-icon name="drag_indicator" size="18px" />
    </span>
  </div>
</template>

<script setup>
// Around each block of an app being built (see BlockList.vue): touching it
// selects it, its grip moves it, and what cannot be seen on the phone (a
// condition, what it does) is said under it.
import { computed, inject, onBeforeUnmount, ref, watchEffect } from 'vue'
import { useBlockText } from '@/editor/composables/useBlockText'

const props = defineProps({
  block: { type: Object, required: true },
  // The list it is in.
  blocks: { type: Array, required: true },
})
const editor = inject('blockEditor')
const { t, marksOf } = useBlockText()

// Their fields are for the player, not for the author.
const INERT = ['form', 'lookup', 'conversations', 'schedule', 'ledger']

const rootRef = ref(null)
watchEffect(() => editor.setElement(props.block, rootRef.value), { flush: 'post' })
onBeforeUnmount(() => editor.setElement(props.block, null))

const marks = computed(() => marksOf(props.block))
// Nothing would show otherwise.
const empty = computed(() => {
  const { type, src, tabs } = props.block
  if (type === 'image' && !src) return t('appBuilder.noImage')
  return ['tabs', 'tabPanel'].includes(type) && !tabs?.length ? t('appBuilder.noTab') : ''
})

// ---- moving
const drop = ref('')
function onDragStart(event) {
  editor.drag.value = { block: props.block, blocks: props.blocks }
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', '')
  event.dataTransfer.setDragImage(rootRef.value, 10, 10)
}
function onDragOver(event) {
  if (!editor.canDrop(props.blocks) || editor.drag.value.block === props.block) return
  event.preventDefault()
  event.stopPropagation()
  const { left, top, width, height } = rootRef.value.getBoundingClientRect()
  const inRow = getComputedStyle(rootRef.value.parentElement).flexDirection === 'row'
  const after = inRow ? event.clientX > left + width / 2 : event.clientY > top + height / 2
  drop.value = `${inRow ? 'row-' : ''}${after ? 'after' : 'before'}`
}
function onDrop(event) {
  if (!drop.value) return
  event.preventDefault()
  event.stopPropagation()
  const after = drop.value.endsWith('after') ? 1 : 0
  drop.value = ''
  editor.drop(props.blocks, props.blocks.indexOf(props.block) + after)
}
</script>

<style scoped>
.block-frame {
  position: relative;
  border-radius: 6px;
  cursor: pointer;
}

/* An overlay places itself against what holds it, not against this frame. */
.block-frame.floating {
  position: static;
}

.block-frame:hover:not(:has(.block-frame:hover), .floating) {
  outline: 1px solid rgba(255, 255, 255, 0.35);
  outline-offset: 3px;
}

.block-frame.selected:not(.floating),
.floating.selected > :deep(.overlay-block) {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 90px;
  border: 2px dashed rgba(255, 255, 255, 0.25);
  border-radius: 12px;
  color: rgba(255, 255, 255, 0.65);
  font-size: 14px;
}

.marks {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.marks span {
  max-width: 100%;
  padding: 1px 8px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 10px;
  color: rgba(255, 255, 255, 0.75);
  font: 400 12px var(--font-ui);
  overflow-wrap: anywhere;
}

.grip {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 2;
  display: flex;
  border-radius: 6px;
  background: #302c38;
  color: #fff;
  cursor: grab;
  /* Not hidden otherwise: an element that goes away cannot be dragged. */
  opacity: 0;
}

.block-frame:hover:not(:has(.block-frame:hover)) > .grip {
  opacity: 1;
}

.before::before,
.after::before,
.row-before::before,
.row-after::before {
  content: '';
  position: absolute;
  z-index: 3;
  border-radius: 2px;
  background: var(--color-accent);
}

.before::before,
.after::before {
  right: 0;
  left: 0;
  height: 3px;
}

.before::before {
  top: -6px;
}

.after::before {
  bottom: -6px;
}

.row-before::before,
.row-after::before {
  top: 0;
  bottom: 0;
  width: 3px;
}

.row-before::before {
  left: -5px;
}

.row-after::before {
  right: -5px;
}
</style>
