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
        <ChapterFlowNodes
          :nodes="nodes"
          :end="{ list: chapter.timeline, before: null, group: null }"
          :opened="opened"
          :empty-label="nodes.length ? '' : t('chapterFlow.addFirst')"
        />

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
          <button v-else type="button" class="exit" data-end="end" @click="settings.end()">
            <b>{{ t('chapterFlow.storyEnd') }}</b>
            <span>{{ chapter.endScreen?.title || t('chapterMap.defaultEnd') }}</span>
          </button>
        </div>
      </div>
    </div>

    <FlowPopup ref="popupRef" :nodes="nodes" @requires="changeRequires" />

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
// to, written in place. The steps are drawn by ChapterFlowNodes.vue; every
// change goes through src/project/chapterEdit.js.
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { Notify } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import { buildFlow, idOf, listScenes } from '@/project/chapterFlow'
import {
  duplicateEntries,
  insertAfterLine,
  insertAt,
  makeScene,
  moveEntries,
  newChoice,
  newLine,
  removeEntries,
  setChannel,
  setRequires,
  slotAfterLine,
  swapLines,
} from '@/project/chapterEdit'
import { describeRequires, hasAnyCondition } from '@/project/conditions'
import { useEditorI18n } from '@/editor/i18n'
import ChapterFlowNodes from '@/editor/components/ChapterFlowNodes.vue'
import FlowPopup from '@/editor/components/FlowPopup.vue'
import { newEntry } from '@/editor/utils/entryTypes'
import { parseChannel, useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({ chapter: { type: Object, required: true } })
// `checkpoint`: about to change the structure, what was typed so far is a step
// of its own for undo. `undo`: take the last change back.
const emit = defineEmits(['open', 'checkpoint', 'undo'])
const { t } = useEditorI18n()
const story = useStoryStore()
const text = useFlowText()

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

// ---- changes
const popupRef = ref(null)
const root = () => props.chapter.timeline
const entriesOf = (node) =>
  node.kind === 'talk' ? node.lines.map((l) => l.entry) : node.entries || [node.entry]
const newGroupId = () => `g-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

function change(action) {
  emit('checkpoint')
  return action()
}
const refuse = () => Notify.create({ type: 'warning', message: t('chapterFlow.cannotMove') })

const find = (attribute, id) => flowRef.value.querySelector(`[data-${attribute}="${id}"]`)
async function focusText(id, atEnd = false) {
  await nextTick()
  const el = find('text', id)
  el?.focus()
  if (atEnd) el?.setSelectionRange(el.value.length, el.value.length)
}

const groupOf = (id) => story.project?.threads?.find((g) => g.id === id)
function defaultChannel() {
  const contact = story.contactsList.find((c) => c.id !== 'me')?.id
  return { app: story.enabledAppIds.includes('messages') ? 'sms' : 'pixly', with: contact }
}
const someoneIn = (channel) => {
  const group = groupOf(channel.with)
  return group ? (group.participants || []).find((id) => id !== 'me') || 'me' : channel.with
}

async function addStep(at, near, type) {
  const channel = near || defaultChannel()
  const entry = change(() =>
    insertAt(
      root(),
      at,
      type === 'talk'
        ? newLine(channel, someoneIn(channel))
        : type === 'choice'
          ? newChoice(channel, 2)
          : newEntry(type, story),
    ),
  )
  if (type === 'talk') focusText(idOf(entry))
  else if (type === 'choice') focusText(idOf(entry.options[0]))
  else {
    await nextTick()
    settings.step({ id: idOf(entry), entry })
  }
}

// ---- settings, always in a bubble next to what they belong to
function openSettings(attribute, id, title, subject) {
  const el = find(attribute, id)
  if (!el) return
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  popupRef.value.openSettings(() => find(attribute, id), title, subject)
}
const settings = {
  step: ({ id, entry }) =>
    openSettings('node', id, text.kindName(entry.type), { type: 'step', entry }),
  choice: ({ id, entry }) =>
    openSettings('node', id, t('chapterFlow.playerChooses'), { type: 'choice', entry }),
  talk: (node) =>
    openSettings('node', node.id, text.channelText(node.channel), {
      type: 'talk',
      entries: entriesOf(node),
    }),
  line: ({ id, from, entry, option }) =>
    openSettings('text', id, text.messageName(from), {
      type: 'line',
      entry,
      option,
    }),
  answer: (entry, index) =>
    openSettings(
      'text',
      idOf(entry.options[index]),
      entry.options[index].text || t('chapterFlow.answerN', { n: index + 1 }),
      { type: 'answer', entry, option: entry.options[index] },
    ),
  result: (arm, entry) =>
    openSettings('arm', arm.id, t(`chapterFlow.${arm.result}`), {
      type: 'result',
      entry,
      branch: arm.result === 'won' ? 'onWin' : 'onLose',
    }),
  end: () =>
    openSettings('end', 'end', t('chapterFlow.storyEnd'), { type: 'end', chapter: props.chapter }),
}
const changeRequires = ({ entry, entries }, requires) =>
  setRequires(root(), entries || [entry], requires)

// Always with a way back: a branch can hold a lot of writing.
function remove(entries, isScene, name, quiet = false) {
  const lost = change(() => removeEntries(root(), entries, isScene))
  if (quiet && !lost) return
  const message = t('chapterFlow.removed', { name })
  Notify.create({
    message: lost ? `${message} ${t('chapterFlow.removedWith', { n: lost })}` : message,
    timeout: 7000,
    actions: [{ label: t('chapterMap.undo'), color: 'primary', handler: () => emit('undo') }],
  })
}

const dragging = ref(null)

provide('chapterFlow', {
  dragging,
  // Later than the event itself: changing the page right away cancels the drag.
  dragStart: (node) => setTimeout(() => (dragging.value = node)),
  dragEnd: () => (dragging.value = null),
  drop(at) {
    const node = dragging.value
    dragging.value = null
    if (!node || (node.slot.before === at.before && at.before)) return
    const ok = change(() => moveEntries(root(), entriesOf(node), at, node.kind === 'scene'))
    if (!ok && !entriesOf(node).includes(at.before)) refuse()
  },

  toggle,
  settings,
  focusAnswer: (arm) => arm && focusText(arm.id),
  openMenu: (el, items) => popupRef.value.openMenu(el, items),
  pickStep: (el, at, channel) => popupRef.value.openSteps(el, (type) => addStep(at, channel, type)),
  pickStepAfter: (line, channel) =>
    popupRef.value.openSteps(find('text', line.id), (type) =>
      addStep(slotAfterLine(root(), line.entry), channel, type),
    ),

  addLine(node, index, from) {
    const added = change(() =>
      insertAfterLine(root(), node.lines[index].entry, newLine(node.channel, from)),
    )
    focusText(idOf(added))
  },
  // By the menu, something was there to lose; by Backspace, it was empty.
  removeLine(node, index, withNotice = false) {
    const { entry } = node.lines[index]
    const near = node.lines[index - 1] || node.lines[index + 1]
    if (withNotice) remove([entry], false, t('chapterFlow.aMessage'))
    else if (!entry.image) {
      remove([entry], false, t('chapterFlow.aMessage'), true)
      if (near) focusText(near.id, true)
    }
  },
  swap(a, b) {
    if (!change(() => swapLines(root(), a.entry, b.entry))) refuse()
  },

  addAnswer(entry) {
    change(() => entry.options.push({ text: '', then: [] }))
    focusText(idOf(entry.options[entry.options.length - 1]))
  },
  answerMenu(el, entry, index) {
    const { options } = entry
    const shift = (by) => change(() => options.splice(index + by, 0, options.splice(index, 1)[0]))
    popupRef.value.openMenu(el, [
      {
        icon: 'tune',
        label: t('chapterFlow.settings'),
        run: () => settings.answer(entry, index),
      },
      index > 0 && {
        icon: 'arrow_back',
        label: t('chapterFlow.moveLeft'),
        run: () => shift(-1),
      },
      index < options.length - 1 && {
        icon: 'arrow_forward',
        label: t('chapterFlow.moveRight'),
        run: () => shift(1),
      },
      {
        icon: 'delete',
        label: t('common.delete'),
        danger: true,
        run() {
          change(() => options.splice(index, 1))
          Notify.create({
            message: t('chapterFlow.removed', { name: t('chapterFlow.anAnswer') }),
            timeout: 7000,
            actions: [
              { label: t('chapterMap.undo'), color: 'primary', handler: () => emit('undo') },
            ],
          })
        },
      },
    ])
  },

  setChannel(node, value) {
    const channel = parseChannel(value)
    const group = !!groupOf(channel.with)
    change(() => entriesOf(node).forEach((entry) => setChannel(entry, channel, group)))
  },

  renameScene(node, label) {
    change(() => node.entries.forEach((entry) => (entry.group.label = label.trim())))
  },
  nodeMenu(el, node) {
    const isScene = node.kind === 'scene'
    popupRef.value.openMenu(el, [
      !isScene && {
        icon: 'tune',
        label: t(
          ['talk', 'choice'].includes(node.kind) ? 'chapterFlow.when' : 'chapterFlow.settings',
        ),
        run: () => (settings[node.kind] || settings.step)(node),
      },
      {
        icon: 'content_copy',
        label: t('chapterGraph.duplicate'),
        run: () =>
          change(() => duplicateEntries(root(), entriesOf(node), isScene ? newGroupId() : null)),
      },
      !isScene &&
        !node.slot.group && {
          icon: 'create_new_folder',
          label: t('chapterFlow.putInScene'),
          async run() {
            const id = newGroupId()
            if (!change(() => makeScene(root(), entriesOf(node), { id, label: '' }))) {
              refuse()
              return
            }
            opened.value = new Set([...opened.value, `s-${id}`])
            await nextTick()
            find('node', `s-${id}`)?.querySelector('input').focus()
          },
        },
      isScene && {
        icon: 'folder_off',
        label: t('chapterFlow.undoScene'),
        run: () => change(() => node.entries.forEach((entry) => delete entry.group)),
      },
      {
        icon: 'delete',
        label: t('common.delete'),
        danger: true,
        run: () =>
          remove(
            entriesOf(node),
            isScene,
            isScene ? `« ${node.label || t('chapterFlow.scene')} »` : t('chapterFlow.aStep'),
          ),
      },
    ])
  },
})

// Shows one step, wherever it is hidden: opens the scenes around it and puts
// it in the middle of the view.
async function reveal(entry) {
  const holds = (list) =>
    list.some((node) => {
      if (node.kind === 'talk') return node.lines.some((l) => l.entry === entry)
      if (node.entry === entry) return true
      return holds(node.nodes || []) || (node.arms || []).some((arm) => holds(arm.nodes))
    })
  const around = scenes.value.filter((s) => holds(s.nodes)).map((s) => s.id)
  opened.value = new Set([...opened.value, ...around])
  await nextTick()
  const el = find('text', idOf(entry)) || find('node', idOf(entry))
  if (!el) return
  el.scrollIntoView({ block: 'center', inline: 'center' })
  el.classList.add('revealed')
  setTimeout(() => el.classList.remove('revealed'), 1800)
}
defineExpose({ reveal })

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
  if (ev.button || ev.target.closest('.card, .answer, .ending, button, .talk-bar')) return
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
  popupRef.value?.close()
  opened.value = new Set(scenes.value.length > 1 ? [] : scenes.value.map((s) => s.id))
  centered = false
  nextTick(centerOnce)
}
function centerOnce() {
  if (centered || !viewRef.value?.clientWidth) return
  centered = true
  fit(0.8)
}
// (Undo can put an equal copy in place of the same chapter: stay there.)
watch(
  () => props.chapter,
  (now, before) => {
    if (now.id !== before.id) reset()
  },
)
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
  /* A selection would be dragged instead of the card. Fields are not concerned. */
  user-select: none;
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

.flow-sheet :deep(.revealed) {
  outline: 3px solid var(--color-accent);
  outline-offset: 2px;
}

.flow-sheet :deep(.card),
.flow-sheet :deep(.answer) {
  cursor: default;
}

.pill {
  padding: 8px 18px;
  border: 1px solid var(--color-border);
  border-radius: 99px;
  background: var(--color-surface);
  font-weight: 600;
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
