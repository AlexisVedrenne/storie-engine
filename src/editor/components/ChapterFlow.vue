<template>
  <div class="chapter-flow">
    <div
      ref="viewRef"
      class="flow-view"
      :class="{ panning }"
      tabindex="0"
      :aria-label="t('chapterFlow.diagram', { name: chapter.title || chapter.id })"
      @wheel="onWheel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="panning = null"
      @pointercancel="panning = null"
    >
      <div ref="flowRef" class="flow-sheet" :style="{ zoom: scale }">
        <div class="pill">{{ t('chapterFlow.start') }}</div>
        <ChapterFlowNodes stem :nodes="nodes" :opened="opened" @toggle="toggle" />
        <div class="stem" />
        <div v-if="!nodes.length" class="pill muted">{{ t('chapterFlow.emptyChapter') }}</div>
        <div v-if="!nodes.length" class="stem" />

        <div class="ending">
          <template v-if="exits.length">
            <button
              v-for="(exit, i) in exits"
              :key="i"
              type="button"
              class="exit"
              :title="t('chapterFlow.openChapter')"
              @click="emit('open', exit.to)"
            >
              <b>{{ t('chapterFlow.nextChapter', { name: exit.name }) }}</b>
              <span v-if="exit.when">{{ exit.when }}</span>
            </button>
          </template>
          <template v-else>
            <b>{{ t('chapterFlow.storyEnd') }}</b>
            <span>{{ chapter.endScreen?.title || t('chapterMap.defaultEnd') }}</span>
          </template>
        </div>
      </div>
    </div>

    <div class="flow-tools">
      <template v-if="scenes.length">
        <button type="button" class="text" @click="toggleAll">
          {{ t(allOpen ? 'chapterFlow.foldAll' : 'chapterFlow.openAll') }}
        </button>
        <span class="sep" />
      </template>
      <button type="button" :aria-label="t('chapterFlow.zoomOut')" @click="zoomTo(scale - 0.1)">
        −
      </button>
      <span class="level">{{ Math.round(scale * 100) }} %</span>
      <button type="button" :aria-label="t('chapterFlow.zoomIn')" @click="zoomTo(scale + 0.1)">
        +
      </button>
      <button type="button" class="text" @click="fit()">{{ t('chapterFlow.fit') }}</button>
    </div>
  </div>
</template>

<script setup>
// A whole chapter as a diagram, from its first step to the chapters it leads
// to. Read only for now: writing still happens in TimelineEditor.vue.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useStoryStore } from '@/engine/stores/story'
import { buildFlow, listScenes } from '@/project/chapterFlow'
import { describeRequires, hasAnyCondition } from '@/project/conditions'
import { useEditorI18n } from '@/editor/i18n'
import ChapterFlowNodes from '@/editor/components/ChapterFlowNodes.vue'

const props = defineProps({ chapter: { type: Object, required: true } })
const emit = defineEmits(['open'])
const { t } = useEditorI18n()
const story = useStoryStore()

const nodes = computed(() => buildFlow(props.chapter.timeline))

const exits = computed(() => {
  const links = (props.chapter.next || []).filter((link) => link?.to)
  return links.map((link, i) => {
    const target = story.project?.chapters?.find((c) => c.id === link.to)
    return {
      to: link.to,
      name: target?.title || link.to,
      when: hasAnyCondition(link.requires)
        ? t('chapterMap.ifText', { text: describeRequires(link.requires, story.project, t) })
        : i
          ? t('chapterMap.otherwise')
          : '',
    }
  })
})

// ---- scenes: folded at first when there are several, as a table of contents
const scenes = computed(() => listScenes(nodes.value))
const opened = ref(new Set())
const allOpen = computed(() => scenes.value.every((s) => opened.value.has(s.id)))

function toggle(id) {
  const next = new Set(opened.value)
  if (!next.delete(id)) next.add(id)
  keepInPlace(flowRef.value.querySelector(`[data-node="${id}"]`), () => (opened.value = next))
}
function toggleAll() {
  const next = new Set(allOpen.value ? [] : scenes.value.map((s) => s.id))
  keepInPlace(flowRef.value.firstElementChild, () => (opened.value = next))
}

// Unfolding changes the width of the diagram: scroll so that what was clicked
// stays under the pointer.
async function keepInPlace(el, change) {
  const before = el.getBoundingClientRect()
  change()
  await nextTick()
  if (!el.isConnected) return
  // Closed from its far end: bring its title back.
  const box = viewRef.value.getBoundingClientRect()
  if (before.top < box.top || before.top > box.bottom) {
    el.scrollIntoView({ block: 'center', inline: 'center' })
    return
  }
  const after = el.getBoundingClientRect()
  viewRef.value.scrollLeft += after.left + after.width / 2 - before.left - before.width / 2
  viewRef.value.scrollTop += after.top - before.top
}

// ---- zoom and position
const MIN = 0.2
const MAX = 1.3
const SIDE = 16
const viewRef = ref(null)
const flowRef = ref(null)
const scale = ref(1)

// Zooms around a point of the view, its centre by default.
async function zoomTo(value, x, y) {
  const view = viewRef.value
  const px = x ?? view.clientWidth / 2
  const py = y ?? view.clientHeight / 2
  const old = scale.value
  const next = Math.min(MAX, Math.max(MIN, Math.round(value * 100) / 100))
  const left = (view.scrollLeft + px) / old
  const top = (view.scrollTop + py) / old
  scale.value = next
  await nextTick()
  view.scrollLeft = left * next - px
  view.scrollTop = top * next - py
}

function center() {
  const view = viewRef.value
  view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
  view.scrollTop = 0
}

// Every branch side by side on screen. Height is left alone: a whole chapter
// squeezed into one screen could not be read.
async function fit(smallest = MIN) {
  // Measured on the steps: the diagram itself is never narrower than the view.
  const widths = [...flowRef.value.children].map((c) => c.getBoundingClientRect().width)
  const ratio = viewRef.value.clientWidth / (Math.max(...widths) / scale.value + 2 * SIDE)
  scale.value = Math.min(1, Math.max(smallest, Math.floor(ratio * 100) / 100))
  await nextTick()
  center()
}

function onWheel(ev) {
  if (!ev.ctrlKey) return
  ev.preventDefault()
  const box = viewRef.value.getBoundingClientRect()
  zoomTo(scale.value * (ev.deltaY < 0 ? 1.1 : 1 / 1.1), ev.clientX - box.left, ev.clientY - box.top)
}

// Dragging the background moves the diagram.
const panning = ref(null)
function onPointerDown(ev) {
  if (ev.button || ev.target.closest('.card, .answer, .ending, button')) return
  const view = viewRef.value
  // On a scrollbar: let it scroll.
  const box = view.getBoundingClientRect()
  if (ev.clientX > box.left + view.clientWidth || ev.clientY > box.top + view.clientHeight) return
  panning.value = { x: ev.clientX + view.scrollLeft, y: ev.clientY + view.scrollTop }
  view.setPointerCapture(ev.pointerId)
}
function onPointerMove(ev) {
  if (!panning.value) return
  viewRef.value.scrollLeft = panning.value.x - ev.clientX
  viewRef.value.scrollTop = panning.value.y - ev.clientY
}

// Another chapter: start from its top. The view may still be hidden at that
// point (size 0), hence the observer.
let centered = false
function reset() {
  opened.value = new Set(scenes.value.length > 1 ? [] : scenes.value.map((s) => s.id))
  centered = false
  nextTick(centerOnce)
}
function centerOnce() {
  if (centered || !viewRef.value?.clientWidth) return
  centered = true
  fit(0.8)
}
watch(() => props.chapter, reset)
let observer
onMounted(() => {
  reset()
  observer = new ResizeObserver(centerOnce)
  observer.observe(viewRef.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.chapter-flow {
  position: relative;
  height: 100%;
  min-height: 0;
}

.flow-view {
  height: 100%;
  overflow: auto;
  scrollbar-gutter: stable;
  cursor: grab;
  outline-offset: -2px;
}

.flow-view.panning {
  cursor: grabbing;
  user-select: none;
}

.flow-sheet {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: max-content;
  min-width: 100%;
  padding: 28px 16px 90px;
}

.flow-sheet :deep(.card),
.flow-sheet :deep(.answer) {
  cursor: default;
}

.stem {
  width: 2px;
  height: 28px;
  background: #8d8696;
}

.pill {
  padding: 8px 18px;
  border: 1px solid var(--color-border);
  border-radius: 99px;
  background: var(--color-surface);
  font-weight: 600;
}

.pill.muted {
  color: var(--color-text-muted);
  font-weight: 400;
}

.ending {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 380px;
  padding: 8px;
  border: 2px dashed var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
  text-align: center;
  cursor: default;
}

.ending span {
  color: var(--color-text-muted);
}

.exit {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  padding: 6px 12px;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.exit:hover {
  background: var(--color-surface-hover);
}

.flow-tools {
  position: absolute;
  left: 16px;
  bottom: 20px;
  display: flex;
  align-items: center;
  padding: 2px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
}

.flow-tools button {
  min-width: 32px;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.flow-tools button:hover {
  background: var(--color-surface-hover);
}

.level {
  min-width: 48px;
  text-align: center;
}

.sep {
  width: 1px;
  height: 20px;
  margin: 0 4px;
  background: var(--color-border);
}
</style>
