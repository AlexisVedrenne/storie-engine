<template>
  <div class="builder" @pointerdown="onPointerDown" @keydown.esc="closeSettings">
    <nav class="screens" :aria-label="t('appBuilder.screens')">
      <h2>{{ t('appBuilder.screens') }}</h2>
      <template v-for="(s, i) in app.screens" :key="s.id">
        <button
          type="button"
          class="screen-name"
          :data-screen="s.id"
          :aria-current="s === screen && !sheet"
          @click="show(s.id)"
        >
          {{ screenName(s) }}
          <small v-if="!i">{{ t('appBuilder.opensFirst') }}</small>
        </button>
        <div v-if="s === screen" class="sheets">
          <button
            v-for="w in sheetsOf(s)"
            :key="w.sheet.sheetId"
            type="button"
            class="screen-name"
            :data-sheet="w.sheet.sheetId"
            :aria-current="w.sheet === sheet"
            @click="show(s.id, w.sheet.sheetId)"
          >
            {{ w.sheet.sheetId || t('appBuilder.options.unnamed') }}
            <small>{{ t('appBuilder.window') }}</small>
          </button>
          <button type="button" class="new" @click="addSheet">
            {{ t('appBuilder.newWindow') }}
          </button>
        </div>
      </template>
      <button type="button" class="new" @click="addScreen">{{ t('appBuilder.newScreen') }}</button>
    </nav>

    <div class="stage">
      <div class="stage-bar">
        <button type="button" @click="openArea">
          {{ t(sheet ? 'appBuilder.thisWindow' : 'appBuilder.thisScreen') }}
        </button>
        <button type="button" @click="openStyle">
          {{ t('appBuilder.style') }}
        </button>
        <button type="button" class="try" @click="emit('try', screen.id, false)">
          <q-icon name="play_arrow" size="18px" /> {{ t('appBuilder.try') }}
        </button>
        <button
          type="button"
          :aria-label="t('appBuilder.more')"
          @click="openMore($event.currentTarget)"
        >
          <q-icon name="more_horiz" size="18px" />
        </button>
      </div>
      <div class="phone" :style="phoneStyle">
        <div class="glass"><CustomAppRenderer :key="sheet ? sheet.sheetId : screen.id" /></div>
        <i ref="anchorRef" class="anchor" />
      </div>
    </div>

    <FlowPopup ref="popupRef" :nodes="structure">
      <template #settings="{ subject }">
        <BlockSettings
          v-if="subject.block"
          :key="subject.key"
          :block="subject.block"
          :blocks="subject.blocks"
        />
        <template v-else>
          <SettingRows :rows="subject.rows()" />
          <div v-if="subject.actions" class="bubble-actions">
            <button
              v-for="a in subject.actions()"
              :key="a.label"
              type="button"
              class="area-action"
              :class="{ danger: a.danger }"
              @click="a.run"
            >
              {{ a.label }}
            </button>
          </div>
        </template>
      </template>
    </FlowPopup>
  </div>
</template>

<script setup>
// An app of the author, built on the phone itself: the screen shown is drawn
// by the game's own components, which find in `blockEditor` what makes them
// editable (see BlockList.vue and BlockText.vue).
import { computed, nextTick, onUnmounted, provide, ref, shallowRef, toRaw, watch } from 'vue'
import { Dialog, Notify } from 'quasar'
import { defaultBlock } from '@/engine/customApps/blockKinds'
import { BLOCK_PRESETS } from '@/engine/customApps/blockPresets'
import { usePhoneStore } from '@/engine/stores/phone'
import { countInside, fillLists, holdsList, sheetsOf, walkBlocks } from '@/project/appBlocks'
import CustomAppRenderer from '@/components/phone/customApps/CustomAppRenderer.vue'
import BlockAdd from '@/editor/components/BlockAdd.vue'
import BlockFrame from '@/editor/components/BlockFrame.vue'
import BlockSettings from '@/editor/components/BlockSettings.vue'
import BlockTextField from '@/editor/components/BlockTextField.vue'
import FlowPopup from '@/editor/components/FlowPopup.vue'
import SettingRows from '@/editor/components/SettingRows.vue'
import { useAppRows } from '@/editor/composables/useAppRows'
import { useBlockText } from '@/editor/composables/useBlockText'
import { uniqueId } from '@/editor/utils/uniqueId'

const props = defineProps({
  app: { type: Object, required: true },
  // { screen, sheet }: ids of what is open; the first screen by default.
  place: { type: Object, required: true },
})
// `try`: (screen id, with made-up data). `checkpoint`: what was done so far is
// a step of its own for undo.
const emit = defineEmits(['update:place', 'try', 'checkpoint', 'undo'])
const { t, story, kindName, screenName, choices } = useBlockText()
const phone = usePhoneStore()
const appRows = useAppRows()

// On the raw object: opening an app is not a change to save.
fillLists(toRaw(props.app))

const screen = computed(
  () => props.app.screens.find((s) => s.id === props.place.screen) || props.app.screens[0],
)
const sheets = computed(() => sheetsOf(screen.value))
const openWindow = computed(
  () => sheets.value.find((w) => w.sheet.sheetId === props.place.sheet) || null,
)
const sheet = computed(() => (props.place.sheet && openWindow.value?.sheet) || null)
const area = computed(() => sheet.value || screen.value)

// For the values shown while trying the app (VariableInspectorPanel.vue).
watch(screen, (s) => (phone.editorActiveScreen = s), { immediate: true })
onUnmounted(() => (phone.editorActiveScreen = null))

function show(screenId, sheetId = '') {
  closeSettings()
  emit('update:place', { screen: screenId, sheet: sheetId })
}

// ---- what is selected, and its settings next to the phone
const popupRef = ref(null)
const anchorRef = ref(null)
const selected = shallowRef(null)
const elements = new Map()

function closeSettings() {
  selected.value = null
  popupRef.value?.close()
}
// The settings hang from the edge of the phone, level with the block.
function anchorFor(block) {
  const el = elements.get(toRaw(block))
  if (!el?.isConnected) return null
  const overlay = el.querySelector(':scope > .overlay-block')
  const box = (overlay || el).getBoundingClientRect()
  const frame = anchorRef.value.parentElement.getBoundingClientRect()
  const top = Math.min(Math.max(box.top, frame.top), frame.bottom - 20)
  Object.assign(anchorRef.value.style, {
    top: `${top - frame.top}px`,
    height: `${Math.max(1, Math.min(box.bottom, frame.bottom) - top)}px`,
  })
  return anchorRef.value
}
let opened = 0
function select(block) {
  if (isSelected(block)) return
  let blocks = null
  walkBlocks(area.value.blocks, (b, list) => {
    if (toRaw(b) === toRaw(block)) blocks = list
  })
  if (!blocks) return
  selected.value = toRaw(block)
  popupRef.value.openSettings(
    () => anchorFor(block),
    kindName(block.type),
    { block, blocks, key: ++opened },
    true,
  )
}
const isSelected = (block) => selected.value === toRaw(block)

// Anything but the phone: the settings themselves are not inside this page.
function onPointerDown(event) {
  if (selected.value && !event.target.closest('.block-frame')) closeSettings()
}

// Changes whenever a block comes, goes or moves.
const structure = computed(() => {
  const all = []
  walkBlocks(area.value.blocks, (block) => all.push(block))
  return all
})
// Closed by its own button, or because its block is gone.
watch(
  () => popupRef.value?.isOpen,
  (open) => {
    if (!open) selected.value = null
  },
)

// ---- changing the blocks
const removed = (name) =>
  Notify.create({
    message: t('chapterFlow.removed', { name }),
    timeout: 7000,
    actions: [{ label: t('chapterMap.undo'), color: 'primary', handler: () => emit('undo') }],
  })

function newBlocks(kind) {
  if (kind.startsWith('+')) return BLOCK_PRESETS.find((p) => `+${p.id}` === kind).build()
  const block = defaultBlock(kind)
  // Something to see and to change, not an empty shell.
  if (kind === 'tabs') {
    block.tabs = props.app.screens.map((s) => ({ label: screenName(s), screenId: s.id }))
  }
  if (kind === 'list') {
    block.template = [{ ...defaultBlock('row'), label: '{item:name}' }]
  }
  return block
}
async function insert(blocks, at, block) {
  emit('checkpoint')
  blocks.splice(at, 0, block)
  await nextTick()
  const el = elements.get(toRaw(blocks[at]))
  el?.scrollIntoView({ block: 'nearest' })
  select(blocks[at])
  el?.querySelector('textarea')?.focus()
}
function choose(el, blocks, at) {
  closeSettings()
  popupRef.value.openChoices(el, choices.value, t('appBuilder.searchBlock'), (kind) =>
    insert(blocks, at, newBlocks(kind)),
  )
}
function move(block, blocks, by) {
  const at = blocks.indexOf(block)
  emit('checkpoint')
  blocks.splice(at + by, 0, ...blocks.splice(at, 1))
}
function remove(block, blocks) {
  const inside = countInside(block)
  closeSettings()
  emit('checkpoint')
  blocks.splice(blocks.indexOf(block), 1)
  const name = kindName(block.type)
  removed(inside ? t('appBuilder.withInside', { name, n: inside }) : name)
}

const drag = shallowRef(null)
const canDrop = (blocks) => !!drag.value && !holdsList(toRaw(drag.value.block), toRaw(blocks))
function drop(blocks, at) {
  const { block, blocks: from } = drag.value
  drag.value = null
  const was = from.indexOf(block)
  closeSettings()
  emit('checkpoint')
  from.splice(was, 1)
  blocks.splice(from === blocks && was < at ? at - 1 : at, 0, block)
}

const editor = {
  frame: BlockFrame,
  add: BlockAdd,
  text: BlockTextField,
  app: computed(() => props.app),
  screen,
  sheet,
  sheets,
  drag,
  checkpoint: () => emit('checkpoint'),
  setElement: (block, el) => (el ? elements.set(toRaw(block), el) : elements.delete(toRaw(block))),
  // The list whose model a text or a block is part of.
  listAround(target) {
    let found = null
    walkBlocks(area.value.blocks, (block, list, around) => {
      if (
        toRaw(block) === toRaw(target) ||
        block.tabs?.some((tab) => toRaw(tab) === toRaw(target))
      ) {
        found = around
      }
    })
    return found
  },
  select,
  isSelected,
  choose,
  canDrop,
  drop,
  move,
  remove,
  duplicate: (block, blocks) =>
    insert(blocks, blocks.indexOf(block) + 1, JSON.parse(JSON.stringify(block))),
}
provide('blockEditor', editor)

// ---- screens and windows
function askName(title, done) {
  Dialog.create({
    title,
    prompt: { model: '', type: 'text', isValid: (v) => !!v.trim() },
    cancel: true,
  }).onOk((name) => done(name.trim()))
}
function addScreen() {
  askName(t('appBuilder.newScreenTitle'), (label) => {
    const taken = props.app.screens.map((s) => s.id)
    const id = uniqueId(label, taken, 'screen')
    emit('checkpoint')
    props.app.screens.push({ id, label, blocks: [] })
    show(id)
  })
}
function addSheet() {
  askName(t('appBuilder.newWindowTitle'), (name) => {
    const taken = props.app.screens.flatMap(sheetsOf).map((w) => w.sheet.sheetId)
    let sheetId = name
    for (let n = 2; taken.includes(sheetId); n++) sheetId = `${name} ${n}`
    emit('checkpoint')
    screen.value.blocks.push({ ...defaultBlock('sheet'), sheetId })
    show(screen.value.id, sheetId)
  })
}
function duplicateScreen() {
  const copy = JSON.parse(JSON.stringify(screen.value))
  copy.label = t('people.copyOf', { name: screenName(screen.value) })
  copy.id = uniqueId(
    copy.label,
    props.app.screens.map((s) => s.id),
    'screen',
  )
  // Two windows cannot have the same name.
  for (const { sheet: w, list } of sheetsOf(copy)) list.splice(list.indexOf(w), 1)
  emit('checkpoint')
  props.app.screens.splice(props.app.screens.indexOf(screen.value) + 1, 0, copy)
  show(copy.id)
}
function removeScreen() {
  const gone = screen.value
  show('')
  emit('checkpoint')
  props.app.screens.splice(props.app.screens.indexOf(gone), 1)
  removed(screenName(gone))
}
function removeSheet() {
  const { sheet: gone, list } = openWindow.value
  show(screen.value.id)
  emit('checkpoint')
  list.splice(list.indexOf(gone), 1)
  removed(gone.sheetId)
}
function openFirst() {
  const { screens } = props.app
  emit('checkpoint')
  screens.unshift(...screens.splice(screens.indexOf(screen.value), 1))
  closeSettings()
}

// Next to the top of the phone: what changes is seen at once.
const openRows = (title, rows, actions) => {
  closeSettings()
  popupRef.value.openSettings(
    () => {
      Object.assign(anchorRef.value.style, { top: '0px', height: '300px' })
      return anchorRef.value
    },
    title,
    { rows, actions },
  )
}
function openArea() {
  if (sheet.value) {
    openRows(
      t('appBuilder.thisWindow'),
      () =>
        sheet.value
          ? appRows.sheet(sheet.value, props.app, (name) =>
              emit('update:place', { screen: screen.value.id, sheet: name }),
            )
          : [],
      () => [{ label: t('common.delete'), danger: true, run: removeSheet }],
    )
    return
  }
  openRows(
    t('appBuilder.thisScreen'),
    () => appRows.screen(screen.value),
    () =>
      [
        screen.value !== props.app.screens[0] && {
          label: t('appBuilder.openFirst'),
          run: openFirst,
        },
        { label: t('chapterGraph.duplicate'), run: duplicateScreen },
        props.app.screens.length > 1 && {
          label: t('common.delete'),
          danger: true,
          run: removeScreen,
        },
      ].filter(Boolean),
  )
}
function openStyle() {
  openRows(
    t('appBuilder.style'),
    () => appRows.style(props.app),
    () => [
      { label: t('appBuilder.saveStyle'), run: () => styleFile('exportTheme') },
      { label: t('appBuilder.loadStyle'), run: () => styleFile('importTheme') },
    ],
  )
}
async function styleFile(call) {
  try {
    const theme = JSON.parse(JSON.stringify(props.app.theme || {}))
    const done = await window.storieAPI[call]({ theme })
    if (!done) return
    if (call === 'exportTheme') {
      Notify.create({ type: 'positive', message: t('appBuilder.styleSaved') })
      return
    }
    emit('checkpoint')
    props.app.theme = done
  } catch (err) {
    Notify.create({ type: 'negative', message: err.message || String(err) })
  }
}
function openMore(el) {
  closeSettings()
  popupRef.value.openMenu(el, [
    {
      icon: 'auto_fix_high',
      label: t('appBuilder.trySample'),
      hint: t('appBuilder.trySampleHint'),
      run: () => emit('try', screen.value.id, true),
    },
  ])
}

const phoneStyle = computed(() => {
  const { caseColor } = story.gameConfig
  return caseColor ? { '--phone-case': caseColor } : {}
})
</script>

<style scoped>
.builder {
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr);
  gap: 32px;
  height: 100%;
  min-height: 480px;
}

h2 {
  margin: 0 0 10px;
  font: 650 19px / 1.3 var(--font-title);
}

.screens {
  min-height: 0;
  overflow-y: auto;
}

.screens button {
  display: flex;
  flex-direction: column;
  width: 100%;
  padding: 8px 12px;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.screens button:hover {
  background: var(--color-surface-hover);
}

.screens button[aria-current='true'] {
  background: var(--color-accent-tint);
  font-weight: 650;
}

.screens small {
  color: var(--color-text-muted);
  font-weight: 400;
}

.screens .new {
  color: var(--color-text-muted);
}

.sheets {
  margin: 2px 0 8px 14px;
  padding-left: 8px;
  border-left: 1px solid var(--color-border);
}

.stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  min-height: 0;
  /* Leaves room for the settings on the right of the phone. */
  padding-right: min(360px, 24%);
}

.stage-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.stage-bar button {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.stage-bar button:hover {
  background: var(--color-surface-hover);
}

.stage-bar .try {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-weight: 650;
}

/* As wide as the game draws it, and as tall as there is room. */
.phone {
  position: relative;
  flex: 1;
  width: 410px;
  max-width: 100%;
  min-height: 0;
  max-height: 780px;
  padding: 10px;
  border: 1px solid var(--color-border);
  border-radius: 44px;
  background: var(--phone-case, #0b0b12);
}

.glass {
  height: 100%;
  overflow: hidden;
  border-radius: 34px;
  background: #15121d;
  color: #fff;
  font-family: Roboto, sans-serif;
}

.glass :deep(.app-screen-scroll) {
  padding-top: 20px;
  scrollbar-width: thin;
}

.anchor {
  position: absolute;
  right: 0;
  width: 1px;
  pointer-events: none;
}

.area-action {
  padding: 4px 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.area-action:hover {
  background: var(--color-surface-hover);
}

.area-action.danger {
  margin-left: auto;
  color: var(--color-danger);
}
</style>
