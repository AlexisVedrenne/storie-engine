<template>
  <div class="two">
    <div class="phone-side">
      <PhoneGlimpse>
        <div
          class="home"
          :style="
            game.wallpaper ? { backgroundImage: `url(${resolveAssetUrl(game.wallpaper)})` } : {}
          "
        >
          <div
            v-for="app in shownApps"
            :key="app.id"
            class="tile"
            :class="{ over: over === app.id }"
            draggable="true"
            @dragstart="onDragStart($event, app.id)"
            @dragend="dragged = null"
            @dragover.prevent="over = app.id"
            @dragleave="over = null"
            @drop.prevent="onDrop(app.id)"
          >
            <AppIcon :app="app" :size="58" />
            <span class="ellipsis">{{ appName(app) }}</span>
          </div>
        </div>
      </PhoneGlimpse>
      <p class="note">{{ t('phoneApps.dragHint') }}</p>
    </div>

    <div>
      <template v-for="part in parts" :key="part.id">
        <h2>{{ t(`phoneApps.${part.id}`) }}</h2>
        <p v-if="part.id === 'yours'" class="note">{{ t('phoneApps.yoursHint') }}</p>

        <div
          v-for="app in part.apps"
          :key="app.id"
          class="app-row"
          :class="{ off: isHidden(app.id) }"
          :data-app="app.id"
        >
          <AppIcon :app="app" :size="42" />
          <div class="about">
            <b class="ellipsis">{{ appName(app) }}</b>
            <small v-if="isHidden(app.id) && uses[app.id]" class="bad">{{
              t(uses[app.id] > 1 ? 'phoneApps.hiddenButUsed' : 'phoneApps.hiddenButUsedOnce', {
                n: uses[app.id],
              })
            }}</small>
            <small v-else>{{ about(app) }}</small>
          </div>
          <button
            v-if="part.id === 'yours'"
            type="button"
            class="open"
            @click="emit('open', customIndex(app.id))"
          >
            {{ t('phoneApps.open') }}
          </button>
          <PickMenu
            :soft="isHidden(app.id)"
            :model-value="!isHidden(app.id)"
            :options="[
              { value: true, label: t('phoneApps.shown') },
              { value: false, label: t('phoneApps.hidden') },
            ]"
            :aria-label="t('phoneApps.visibility', { name: appName(app) })"
            @update:model-value="(v) => setShown(app.id, v)"
          />
          <button
            type="button"
            class="icon"
            :disabled="order.indexOf(app.id) === 0"
            :aria-label="t('phoneApps.up', { name: appName(app) })"
            @click="move(app.id, order.indexOf(app.id) - 1)"
          >
            <q-icon name="arrow_upward" size="18px" />
          </button>
          <button
            type="button"
            class="icon"
            :disabled="order.indexOf(app.id) === order.length - 1"
            :aria-label="t('phoneApps.down', { name: appName(app) })"
            @click="move(app.id, order.indexOf(app.id) + 1)"
          >
            <q-icon name="arrow_downward" size="18px" />
          </button>
          <PickMenu
            v-if="part.id === 'yours'"
            plain
            :options="[
              { value: 'export', label: t('phoneApps.export') },
              { value: 'remove', label: t('common.delete'), danger: true },
            ]"
            :aria-label="t('chapterMap.options', { name: appName(app) })"
            @update:model-value="(v) => (v === 'export' ? exportApp(app.id) : remove(app.id))"
            ><q-icon name="more_horiz" size="18px"
          /></PickMenu>
        </div>

        <div v-if="part.id === 'yours'" class="foot">
          <button type="button" class="new" @click="create">{{ t('phoneApps.newApp') }}</button>
          <button type="button" @click="importApp">{{ t('phoneApps.import') }}</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
// The apps of the phone: which ones, in what order, and the way into those
// the author builds. Order and visibility live in game.js (`appOrder`,
// `disabledApps`); each built app is its own file, written right away when it
// is created, imported or deleted.
import { computed, ref } from 'vue'
import { Dialog, Notify } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import { ENTRY_TYPE_APP } from '@/engine/apps/appIds'
import { orderedAppList } from '@/engine/apps/appOrder'
import { resolveAssetUrl } from '@/engine/assets'
import { appUseCounts } from '@/project/appUses'
import AppIcon from '@/editor/components/AppIcon.vue'
import PhoneGlimpse from '@/editor/components/PhoneGlimpse.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useAppName } from '@/editor/composables/useAppName'
import { uniqueId } from '@/editor/utils/uniqueId'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({ game: { type: Object, required: true } })
// `open`: index in project.customApps. `checkpoint`: each click is a step of
// its own for undo, however fast they come.
const emit = defineEmits(['open', 'checkpoint'])
const { t } = useEditorI18n()
const story = useStoryStore()
const appName = useAppName()

const apps = computed(() => orderedAppList(story.mergedAppRegistry, props.game.appOrder))
const order = computed(() => apps.value.map((app) => app.id))
const isHidden = (id) => (props.game.disabledApps || []).includes(id)
const shownApps = computed(() => apps.value.filter((app) => !isHidden(app.id)))

const customIndex = (id) => (story.project.customApps || []).findIndex((app) => app.id === id)
const parts = computed(() => [
  { id: 'yours', apps: apps.value.filter((app) => customIndex(app.id) >= 0) },
  { id: 'builtIn', apps: apps.value.filter((app) => customIndex(app.id) < 0) },
])

const uses = computed(() => appUseCounts(story.project, ENTRY_TYPE_APP))
const KNOWN = ['messages', 'social', 'gallery', 'calls', 'email', 'journal', 'settings']
function about(app) {
  const index = customIndex(app.id)
  if (index < 0) return KNOWN.includes(app.id) ? t(`phoneApps.about.${app.id}`) : ''
  const n = story.project.customApps[index].screens?.length || 0
  return t(n > 1 ? 'phoneApps.screens' : 'phoneApps.screen', { n })
}

// ---- order and visibility
function setShown(id, shown) {
  emit('checkpoint')
  const hidden = new Set(props.game.disabledApps || [])
  if (shown) hidden.delete(id)
  else hidden.add(id)
  props.game.disabledApps = hidden.size ? [...hidden] : undefined
}
function move(id, to) {
  emit('checkpoint')
  const ids = order.value.filter((x) => x !== id)
  ids.splice(to, 0, id)
  props.game.appOrder = ids
}
const dragged = ref(null)
const over = ref(null)
function onDragStart(ev, id) {
  dragged.value = id
  ev.dataTransfer.effectAllowed = 'move'
  ev.dataTransfer.setData('text/plain', id)
}
function onDrop(id) {
  over.value = null
  if (dragged.value && dragged.value !== id) move(dragged.value, order.value.indexOf(id))
  dragged.value = null
}

// ---- the author's own apps
const rootPath = () => story.project.rootPath
async function attempt(action) {
  try {
    return await action()
  } catch (err) {
    Notify.create({ type: 'negative', message: err.message || String(err) })
    return null
  }
}
function customApps() {
  story.project.customApps ??= []
  return story.project.customApps
}

function create() {
  Dialog.create({
    title: t('phoneApps.newAppTitle'),
    prompt: {
      model: '',
      type: 'text',
      label: t('people.name'),
      isValid: (v) => !!v.trim(),
    },
    cancel: true,
  }).onOk((raw) =>
    attempt(async () => {
      const label = raw.trim()
      const data = {
        id: uniqueId(label, order.value, 'app'),
        label,
        icon: 'widgets',
        color: '#4c8bf5',
        screens: [{ id: 'home', label: '', blocks: [] }],
      }
      const { sourceFile } = await window.storieAPI.createCustomApp({
        rootPath: rootPath(),
        id: data.id,
        data,
      })
      customApps().push({ ...data, __sourceFile: sourceFile })
      emit('open', customApps().length - 1)
    }),
  )
}
const importApp = () =>
  attempt(async () => {
    const imported = await window.storieAPI.importCustomApp({ rootPath: rootPath() })
    if (!imported) return
    customApps().push(imported)
    emit('open', customApps().length - 1)
  })
const exportApp = (id) =>
  attempt(async () => {
    const done = await window.storieAPI.exportCustomApp({
      rootPath: rootPath(),
      sourceFile: customApps()[customIndex(id)].__sourceFile,
    })
    if (done) Notify.create({ type: 'positive', message: t('phoneApps.exported') })
  })

function remove(id) {
  const app = customApps()[customIndex(id)]
  const name = app.label || app.id
  if (uses.value[id]) {
    Notify.create({
      type: 'warning',
      message: t('phoneApps.stillUsed', { name, n: uses.value[id] }),
    })
    return
  }
  // Its file goes at once: undo cannot bring it back.
  Dialog.create({
    title: t('phoneApps.deleteTitle', { name }),
    message: t('phoneApps.deleteHint'),
    cancel: true,
    ok: { label: t('common.delete'), color: 'negative', flat: true },
  }).onOk(() =>
    attempt(async () => {
      await window.storieAPI.deleteCustomApp({
        rootPath: rootPath(),
        sourceFile: app.__sourceFile,
      })
      customApps().splice(customIndex(id), 1)
      Notify.create({ type: 'positive', message: t('chapterFlow.removed', { name }) })
    }),
  )
}
</script>

<style scoped>
.two {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 48px;
  align-items: start;
}

.phone-side {
  position: sticky;
  top: 0;
}

.note {
  margin: 10px 0;
  color: var(--color-text-muted);
}

.phone-side .note {
  text-align: center;
}

h2 {
  margin: 0 0 6px;
  font: 650 19px / 1.3 var(--font-title);
}

.foot + h2 {
  margin: 36px 0 12px;
}

.home {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  align-content: start;
  gap: 20px 10px;
  height: 100%;
  padding: 60px 18px;
  background: linear-gradient(180deg, #1f1a3a 0%, #0d0d17 100%) center / cover;
}

.tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 4px 0;
  border-radius: 14px;
  cursor: grab;
}

.tile span {
  max-width: 100%;
  font-size: 12px;
}

.tile.over {
  background: rgba(255, 200, 87, 0.35);
}

.app-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  padding: 10px 14px;
  border-radius: 14px;
  background: var(--color-surface);
}

.app-row.off > :first-child {
  filter: grayscale(1);
  opacity: 0.45;
}

.about {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.about small {
  color: var(--color-text-muted);
}

.about .bad {
  color: var(--color-danger);
}

.app-row button.open,
.app-row button.icon,
.foot button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.app-row button.icon {
  display: flex;
  padding: 6px;
  border-color: transparent;
}

.app-row button:disabled {
  opacity: 0.25;
  cursor: default;
}

.app-row button.open:hover,
.app-row button.icon:not(:disabled):hover,
.foot button:hover {
  background: var(--color-surface-hover);
}

.foot {
  display: flex;
  justify-content: space-between;
}

.foot button {
  border-color: transparent;
  color: var(--color-text-muted);
}

.foot .new {
  color: var(--color-accent);
}
</style>
