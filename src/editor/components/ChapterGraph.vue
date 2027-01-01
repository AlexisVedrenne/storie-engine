<template>
  <div class="chapter-graph">
    <div class="map-toolbar">
      <q-btn
        dense
        unelevated
        no-caps
        icon="add"
        :label="t('chapterGraph.newChapter')"
        color="primary"
        @click="newChapterDialog = true"
      />
      <q-btn
        v-if="chapters.length > 1"
        dense
        outline
        no-caps
        :label="t('chapterMap.tidy')"
        @click="tidy"
      >
        <q-tooltip>{{ t('chapterMap.tidyHint') }}</q-tooltip>
      </q-btn>
      <span v-if="chapters.length" class="map-hint">{{ t('chapterMap.hint') }}</span>
    </div>

    <!-- First thing a brand-new project shows — an empty canvas with only a
         floating "+" button explained nothing about what a chapter even is.
         Same onboarding-empty-state recipe as BlockBuilder.vue's root empty
         state (icon/title/detail, dashed border): purely decorative overlay,
         `pointer-events: none` on the wrapper so it never blocks dragging/
         right-clicking the canvas underneath, VueFlow keeps rendering behind
         it (no v-if on VueFlow itself — same "never unmount a live Teleport-
         adjacent canvas" caution as EditorPage.vue's own graph pane). -->
    <div v-if="!chapters.length" class="empty-state-overlay">
      <div class="empty-state">
        <q-icon name="auto_stories" size="28px" />
        <p>{{ t('chapterGraph.emptyTitle') }}</p>
        <p class="empty-state-detail">{{ t('chapterGraph.emptyDetail') }}</p>
      </div>
    </div>

    <VueFlow
      :nodes="displayNodes"
      :edges="displayEdges"
      :node-types="nodeTypes"
      :edge-types="edgeTypes"
      :nodes-draggable="true"
      :nodes-connectable="true"
      :edges-updatable="false"
      :edges-focusable="false"
      :connect-on-click="false"
      :min-zoom="0.2"
      class="flow"
      @nodes-initialized="showOnce"
      @connect="onConnect"
      @connect-start="onConnectStart"
      @connect-end="onConnectEnd"
      @node-drag-stop="onNodeDragStop"
      @edge-click="onEdgeClick"
      @pane-context-menu="onPaneContextMenu"
    >
      <Controls />
    </VueFlow>

    <q-dialog v-model="newChapterDialog">
      <q-card class="new-chapter-card">
        <q-card-section>
          <div class="text-subtitle1">{{ t('chapterGraph.newChapter') }}</div>
          <q-input
            dense
            outlined
            ref="newTitleInputRef"
            :label="t('chapterGraph.titleLabel')"
            v-model="newTitle"
            class="q-mt-sm"
            autofocus
          >
            <template #append>
              <EmojiPickerBtn
                @pick="(e) => (newTitle = insertEmojiAtCaret(newTitleInputRef, newTitle, e))"
              />
            </template>
          </q-input>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('common.cancel')" v-close-popup />
          <q-btn
            flat
            :label="t('common.create')"
            color="primary"
            :disable="!newTitle.trim()"
            @click="createChapter"
            v-close-popup
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { computed, markRaw, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { VueFlow, useVueFlow } from '@vue-flow/core'
import { Controls } from '@vue-flow/controls'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/controls/dist/style.css'
import { Dialog, Notify } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import {
  buildChapterGraph,
  chapterContent,
  newLinkIndex,
  tidyPositions,
} from '@/project/chapterGraph'
import { serializeChapter } from '@/project/serializeChapter'
import ChapterGraphNode from '@/editor/components/ChapterGraphNode.vue'
import ChapterGraphEdge from '@/editor/components/ChapterGraphEdge.vue'
import EmojiPickerBtn from '@/components/shared/EmojiPickerBtn.vue'
import { insertEmojiAtCaret } from '@/components/shared/emojiInsert'
import { useEditorI18n } from '@/editor/i18n'
import { generateChapterId } from '@/editor/utils/chapterId'

const { t } = useEditorI18n()

// `null` = nothing selected (the graph's default, full-bleed state driven
// by EditorPage.vue) — no strict `type` so Vue doesn't warn on that value.
// `active` — whether this graph is the thing actually on screen right now
// (EditorPage.vue's own v-show condition, passed through as a prop too):
// this component stays permanently mounted (v-show, never v-if, see
// EditorPage.vue's Teleport notes), so vue-flow's own `fit-view-on-init`
// only ever fires once, at first mount — switching back to this tab later
// (from another main tab, or "← Retour au graphe") left the pan/zoom
// wherever it happened to be. Re-fitting on every `active` transition
// instead covers both cases with one mechanism.
const props = defineProps({
  modelValue: { default: null },
  active: { type: Boolean, default: true },
})
const emit = defineEmits(['update:modelValue', 'preview-from'])
const story = useStoryStore()
const { fitView, screenToFlowCoordinate, getViewport, setViewport, dimensions } = useVueFlow()

// Below this zoom the cards can no longer be read.
const READABLE_ZOOM = 0.7

// The whole map if it stays readable, otherwise its beginning. This component
// stays mounted while hidden, so coming back from a chapter finds the map
// exactly as it was left.
async function showMap(duration = 0) {
  await fitView({ padding: 0.1, maxZoom: 1, duration: 0 })
  if (getViewport().zoom >= READABLE_ZOOM) return
  const start = graph.value.nodes.find((n) => n.data.isStart)
  if (!start) return
  setViewport(
    {
      x: 40 - start.position.x * READABLE_ZOOM,
      y: dimensions.value.height / 2 - (start.position.y + 44) * READABLE_ZOOM,
      zoom: READABLE_ZOOM,
    },
    { duration },
  )
}

// The cards only have a size, which fitView() needs, a little after this
// component is mounted.
let shown = false
function showOnce() {
  if (shown || !props.active) return
  shown = true
  showMap()
}
watch(
  () => props.active,
  (active) => active && nextTick(showOnce),
)

const chapters = story.project.chapters

// markRaw — vue-flow's node-types map is read once, no need for the
// component itself to be reactive (it never changes).
const nodeTypes = { chapter: markRaw(ChapterGraphNode) }
const edgeTypes = { chapterLink: markRaw(ChapterGraphEdge) }

// Recomputed whenever chapters (their `next`/`position`/timeline) change —
// buildChapterGraph is pure (src/project/chapterGraph.js), reading the
// reactive `chapters` array inside a computed gives fine-grained
// reactivity for free.
const graph = computed(() => buildChapterGraph(chapters, story.project.manifest?.entryChapterId))

function findChapter(id) {
  return chapters.find((c) => c.id === id)
}

// Every graph edit (drag, connect, edge condition, edge delete, cascade on
// chapter delete) writes through here immediately — no dirty/Save button
// flow like EditorPage.vue's forms, so a failure here used to vanish
// silently (no try/catch at any call site): the node still LOOKS moved/
// connected on screen, but nothing hit disk, and the author has no way to
// know. Centralized here rather than wrapping each call site individually.
async function persistChapter(chapter) {
  try {
    await window.storieAPI.saveChapter({
      rootPath: story.project.rootPath,
      sourceFile: chapter.__sourceFile,
      source: serializeChapter(chapter),
    })
  } catch (err) {
    Notify.create({ type: 'negative', message: err.message || String(err) })
  }
}

// Edits made in a bubble come in bursts: one write once they settle, and at
// the latest when the bubble closes or the map goes away.
const pendingSaves = new Map()
function persistSoon(chapter) {
  clearTimeout(pendingSaves.get(chapter))
  pendingSaves.set(
    chapter,
    setTimeout(() => flush(chapter), 600),
  )
}
function flush(chapter) {
  if (!pendingSaves.has(chapter)) return
  clearTimeout(pendingSaves.get(chapter))
  pendingSaves.delete(chapter)
  persistChapter(chapter)
}
const flushAll = () => [...pendingSaves.keys()].forEach(flush)
onBeforeUnmount(flushAll)
watch(
  () => props.active,
  (active) => !active && flushAll(),
)

// ---- links between chapters
// Id of the link whose settings are open ("chapter->index").
const openLink = ref(null)
const nameOf = (chapter) => chapter?.title || chapter?.id || ''
const targets = computed(() => chapters.map((c) => ({ value: c.id, label: nameOf(c) })))

// Links `chapter` to `to`, or opens the existing link: two links to the same
// chapter would only ever use the first one that matches.
function linkTo(chapter, to) {
  if (!chapter.next) chapter.next = []
  let index = chapter.next.findIndex((link) => link.to === to)
  if (index < 0) {
    index = newLinkIndex(chapter.next)
    chapter.next.splice(index, 0, { to })
    persistSoon(chapter)
  }
  // The arrow has to exist before its bubble can be anchored to it.
  nextTick(() => (openLink.value = `${chapter.id}->${index}`))
}

async function linkToNew(chapter, position) {
  const at = position || freeSpotAfter(chapter)
  const id = await createAt(at)
  if (id) linkTo(chapter, id)
}

// Right of the chapter, moved down until nothing is in the way.
function freeSpotAfter(chapter) {
  const spots = graph.value.nodes.map((n) => n.position)
  const from = graph.value.nodes.find((n) => n.id === chapter.id).position
  const at = { x: from.x + 440, y: from.y }
  while (spots.some((p) => Math.abs(p.x - at.x) < 230 && Math.abs(p.y - at.y) < 100)) at.y += 120
  return at
}

function onConnect({ source, target }) {
  if (source === target) return
  const chapter = findChapter(source)
  if (chapter) linkTo(chapter, target)
}

// Dropping an arrow on the empty canvas creates the chapter it leads to.
let dragFrom = null
function onConnectStart({ nodeId }) {
  dragFrom = nodeId
}
function onConnectEnd(event) {
  const chapter = findChapter(dragFrom)
  dragFrom = null
  if (!chapter || !event?.target?.classList?.contains('vue-flow__pane')) return
  const { x, y } = screenToFlowCoordinate({ x: event.clientX, y: event.clientY })
  linkToNew(chapter, { x, y: y - 44 })
}

const displayEdges = computed(() =>
  graph.value.edges.map((edge) => {
    const { chapterId, index, link, count } = edge.data
    const chapter = findChapter(chapterId)
    return {
      ...edge,
      data: {
        link,
        index,
        count,
        from: nameOf(chapter),
        to: nameOf(findChapter(link.to)) || link.to,
        targets: targets.value.filter((c) => c.value !== chapterId),
        isOpen: openLink.value === edge.id,
        onOpen: (open) => {
          if (open) openLink.value = edge.id
          else if (openLink.value === edge.id) openLink.value = null
          if (!open) flush(chapter)
        },
        onEdit: (change) => {
          Object.assign(link, change)
          persistSoon(chapter)
        },
        onMove: (step) => {
          chapter.next.splice(index + step, 0, ...chapter.next.splice(index, 1))
          openLink.value = `${chapterId}->${index + step}`
          persistSoon(chapter)
        },
        onRemove: () => removeLink(chapter, index),
      },
    }
  }),
)

function removeLink(chapter, index) {
  openLink.value = null
  const [link] = chapter.next.splice(index, 1)
  persistChapter(chapter)
  notifyUndo(t('chapterMap.linkRemoved', { name: nameOf(findChapter(link.to)) || link.to }), () => {
    chapter.next.splice(index, 0, link)
    persistChapter(chapter)
  })
}

// The map writes to disk as it goes and is outside the editor's undo history
// (see EditorPage.vue), so what would be tedious to redo offers its own way
// back.
function notifyUndo(message, undo) {
  Notify.create({
    message,
    timeout: 7000,
    actions: [{ label: t('chapterMap.undo'), color: 'primary', handler: undo }],
  })
}

function onEdgeClick({ edge }) {
  openLink.value = edge.id
}

async function tidy() {
  const before = new Map(chapters.map((c) => [c.id, c.position]))
  const apply = async (positions) => {
    for (const chapter of chapters) {
      const next = positions.get(chapter.id)
      const same = next?.x === chapter.position?.x && next?.y === chapter.position?.y
      if (same) continue
      if (next) chapter.position = { x: next.x, y: next.y }
      else delete chapter.position
      await persistChapter(chapter)
    }
    nextTick(() => showMap(300))
  }
  await apply(tidyPositions(chapters))
  notifyUndo(t('chapterMap.tidied'), () => apply(before))
}

async function startHere(chapter) {
  const manifest = { ...story.project.manifest, entryChapterId: chapter.id }
  try {
    await window.storieAPI.saveManifest({
      rootPath: story.project.rootPath,
      manifest: JSON.parse(JSON.stringify(manifest)),
    })
    story.project.manifest = manifest
  } catch (err) {
    Notify.create({ type: 'negative', message: err.message || String(err) })
  }
}

// ---- what each card says. Only refreshed when the map comes back on screen:
// this component stays mounted while a chapter is being written, and walking
// every timeline again on each keystroke would be wasted work.
const contents = ref(new Map())
watch(
  [() => props.active, () => chapters.length],
  ([active]) => {
    if (active) contents.value = new Map(chapters.map((c) => [c.id, chapterContent(c)]))
  },
  { immediate: true },
)
function summaryOf(chapter) {
  const c = contents.value.get(chapter.id)
  if (!c || c.empty) return t('chapterMap.empty')
  const names = c.contactIds.slice(0, 3).map((id) => story.getContact(id)?.name || id)
  const more = c.contactIds.length > 3 ? '…' : ''
  return [
    names.length && names.join(', ') + more,
    c.messages &&
      t(c.messages > 1 ? 'chapterMap.messages' : 'chapterMap.message', { n: c.messages }),
    c.choices && t(c.choices > 1 ? 'chapterMap.choices' : 'chapterMap.choice', { n: c.choices }),
  ]
    .filter(Boolean)
    .join(', ')
}

async function onNodeDragStop({ node }) {
  const chapter = findChapter(node.id)
  if (!chapter) return
  chapter.position = { x: node.position.x, y: node.position.y }
  await persistChapter(chapter)
}

function previewFrom(chapter) {
  emit('preview-from', chapter.id)
}

function confirmDelete(chapter) {
  Dialog.create({
    title: t('chapterGraph.confirmDeleteTitle'),
    message: t('chapterGraph.confirmDeleteMessage', { title: chapter.title || chapter.id }),
    cancel: true,
    persistent: true,
    color: 'negative',
  }).onOk(async () => {
    const idx = chapters.findIndex((c) => c.id === chapter.id)
    await window.storieAPI.deleteChapter({
      rootPath: story.project.rootPath,
      sourceFile: chapter.__sourceFile,
      id: chapter.id,
    })
    chapters.splice(idx, 1)

    // Strip any arrow left pointing at the now-deleted chapter, on every
    // other chapter that had one — otherwise `next[].to` would dangle.
    const affected = chapters.filter((c) => (c.next || []).some((link) => link.to === chapter.id))
    for (const other of affected) {
      other.next = other.next.filter((link) => link.to !== chapter.id)
      await persistChapter(other)
    }

    Notify.create({
      type: 'positive',
      message: !affected.length
        ? t('chapterGraph.deletedNoEdges')
        : affected.length === 1
          ? t('chapterGraph.deletedWithEdgesOne')
          : t('chapterGraph.deletedWithEdgesMany', { n: affected.length }),
    })
  })
}

// Full deep copy — timeline, next (same outgoing arrows/conditions/labels
// as the original), everything — the author almost always wants a variant
// to tweak, not a blank chapter with the same title. Dropped just below
// and to the right of the original (same cascading idea as a brand new
// chapter) so the two don't sit exactly on top of each other on the graph.
async function duplicateChapter(chapter) {
  const title = `${chapter.title || chapter.id} (copie)`
  const id = generateChapterId(title, chapters)
  // eslint-disable-next-line no-unused-vars
  const { __sourceFile, position, ...rest } = chapter
  const clone = JSON.parse(JSON.stringify(rest))
  clone.id = id
  clone.title = title
  clone.position = position
    ? { x: position.x + 40, y: position.y + 40 }
    : { x: 40 * chapters.length, y: 40 * (chapters.length % 5) }
  const ok = await persistNewChapter(clone)
  if (ok) emit('update:modelValue', chapters.length - 1)
}

// Enriches buildChapterGraph()'s plain {chapter,isEnding} data with the
// callbacks the node component needs — kept out of chapterGraph.js on
// purpose (it stays a pure, Vue/story-free module).
const displayNodes = computed(() =>
  graph.value.nodes.map((node) => {
    const { chapter } = node.data
    const index = chapters.indexOf(chapter)
    return {
      ...node,
      data: {
        ...node.data,
        summary: summaryOf(chapter),
        targets: targets.value,
        // Reflects the CURRENT preview session only — story.visitedChapterIds
        // resets with every fresh story.startChapter()/preview restart, same
        // scope as the Journal app's own progress rail (which reads the same
        // array) — not a persistent "has this ever been tested" record.
        isVisited: story.visitedChapterIds.includes(chapter.id),
        onSelect: () => emit('update:modelValue', index),
        onPreview: () => previewFrom(chapter),
        onDuplicate: () => duplicateChapter(chapter),
        onDelete: () => confirmDelete(chapter),
        onStartHere: () => startHere(chapter),
        onLink: (to) => (to ? linkTo(chapter, to) : linkToNew(chapter)),
        onEndOpen: () => {
          if (!chapter.endScreen) chapter.endScreen = {}
        },
        onEndSave: () => persistChapter(chapter),
      },
    }
  }),
)

const newChapterDialog = ref(false)
const newTitle = ref('')
const newTitleInputRef = ref(null)

// Shared by both creation paths below — persists to disk, pushes into the
// in-memory chapters array, and reports success/failure. Whether to then
// navigate into it (the "+ Nouveau chapitre" button) or leave the graph
// alone (right-click on empty canvas) is the caller's own call.
async function persistNewChapter(chapter) {
  try {
    const result = await window.storieAPI.createChapter({
      rootPath: story.project.rootPath,
      id: chapter.id,
      source: serializeChapter(chapter),
    })
    chapters.push({ ...chapter, __sourceFile: result.sourceFile })
    story.project.manifest = result.manifest
    Notify.create({ type: 'positive', message: t('chapterGraph.chapterCreated') })
    return true
  } catch (err) {
    Notify.create({ type: 'negative', message: err.message || String(err) })
    return false
  }
}

async function createChapter() {
  const title = newTitle.value.trim()
  if (!title) return
  const id = generateChapterId(title, chapters)
  // Small cascading offset so freshly-created chapters don't stack exactly
  // on top of each other — the author drags it wherever it actually
  // belongs right after creating it anyway.
  const position = { x: 40 * chapters.length, y: 40 * (chapters.length % 5) }
  const chapter = { id, title, timeline: [], next: [], position }
  const ok = await persistNewChapter(chapter)
  if (ok) {
    // Opens straight into the new chapter's form — same expectation as
    // clicking any other node, and you almost always want to start writing
    // it immediately after creating it.
    emit('update:modelValue', chapters.length - 1)
    newTitle.value = ''
  }
}

// Right-click-on-canvas creation — dropped exactly under the cursor (no
// title prompt, no navigating in) so it doesn't interrupt whatever the
// author was doing on the graph; they rename/wire it up in place after.
async function onPaneContextMenu(event) {
  event.preventDefault()
  await createAt(screenToFlowCoordinate({ x: event.clientX, y: event.clientY }))
}

// Returns the new chapter's id, or null if it could not be written.
async function createAt(position) {
  const title = t('chapterGraph.newChapter')
  const id = generateChapterId(title, chapters)
  return (await persistNewChapter({ id, title, timeline: [], next: [], position })) ? id : null
}
</script>

<style scoped>
.chapter-graph {
  position: relative;
  width: 100%;
  height: 100%;
}

.flow {
  width: 100%;
  height: 100%;
}

.empty-state-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 1;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-1);
  padding: var(--space-6) var(--space-3);
  max-width: 360px;
  color: var(--color-text-muted);
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
}

.empty-state p {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text);
}

.empty-state-detail {
  font-size: var(--text-xs) !important;
  color: var(--color-text-muted) !important;
  max-width: 34ch;
}

.map-toolbar {
  position: absolute;
  top: var(--space-4);
  left: var(--space-4);
  right: var(--space-4);
  z-index: 5;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  pointer-events: none;
}

.map-toolbar .q-btn {
  flex-shrink: 0;
  padding: 0 var(--space-3);
  background: var(--color-bg);
  pointer-events: all;
}

.map-hint {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.new-chapter-card {
  min-width: 320px;
  background: var(--color-surface);
  color: var(--color-text);
}
</style>
