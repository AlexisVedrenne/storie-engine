<template>
  <q-menu
    v-if="popup"
    :key="popup.key"
    ref="menuRef"
    :target="popup.el"
    :class="popup.subject ? 'bubble' : 'nav-menu pick-menu'"
    :anchor="popup.subject ? 'center right' : 'bottom left'"
    :self="popup.subject ? 'center left' : 'top left'"
    :offset="popup.subject ? [12, 0] : [0, 4]"
    :max-height="popup.subject ? '80vh' : '420px'"
    :persistent="!!popup.keepFocus"
    :no-focus="!!popup.keepFocus"
    no-parent-event
    no-refocus
    @hide="onHide(popup.key)"
  >
    <div v-if="popup.subject" v-resized>
      <div class="bubble-title">
        <span>{{ popup.title }}</span>
        <q-btn dense flat round icon="close" size="sm" @click="menuRef.hide()">
          <q-tooltip>{{ t('common.close') }}</q-tooltip>
        </q-btn>
      </div>
      <slot name="settings" :subject="popup.subject">
        <StepSettings
          :subject="popup.subject"
          @requires="(requires) => emit('requires', popup.subject, requires)"
        />
      </slot>
    </div>

    <template v-else>
      <div v-if="popup.searchable" class="pick-search">
        <input
          v-model="search"
          v-autofocus
          type="text"
          :placeholder="popup.searchable"
          :aria-label="popup.searchable"
          @keydown.enter.prevent="search.trim() && run(shown.find((o) => !o.section))"
        />
      </div>
      <q-list dense>
        <template v-for="(item, i) in shown" :key="i">
          <q-item-label v-if="item.section" header>{{ item.section }}</q-item-label>
          <q-item v-else clickable :class="{ danger: item.danger }" @click="run(item)">
            <q-item-section avatar class="item-icon"
              ><q-icon :name="item.icon" size="18px"
            /></q-item-section>
            <q-item-section>
              <q-item-label>{{ item.label }}</q-item-label>
              <q-item-label v-if="item.hint" caption>{{ item.hint }}</q-item-label>
            </q-item-section>
          </q-item>
        </template>
      </q-list>
      <div v-if="!shown.length" class="nothing">{{ t('pickMenu.empty') }}</div>
    </template>
  </q-menu>
</template>

<script setup>
// The diagram's single floating panel: a menu of actions, the list of steps
// that can be added, or the settings of one step. One for the whole chapter
// instead of one per message, which would be hundreds of them.
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import StepSettings from '@/editor/components/StepSettings.vue'
import { useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({
  // The diagram as drawn, to know when it changes.
  nodes: { type: Array, required: true },
})
const emit = defineEmits(['requires'])
const text = useFlowText()
const t = text.t

// Shallow: an element and functions have no business being made reactive.
const popup = shallowRef(null)
const menuRef = ref(null)
const search = ref('')
const vAutofocus = { mounted: (el) => requestAnimationFrame(() => el.focus()) }
// The panel grows as lines are added: keep all of it on screen.
const observers = new WeakMap()
const vResized = {
  mounted(el) {
    const observer = new ResizeObserver(() => menuRef.value?.updatePosition())
    observer.observe(el)
    observers.set(el, observer)
  },
  unmounted: (el) => observers.get(el)?.disconnect(),
}
let lastKey = 0

async function open(content) {
  search.value = ''
  popup.value = { key: ++lastKey, ...content }
  await nextTick()
  menuRef.value?.show()
}
function onHide(key) {
  if (popup.value?.key === key) popup.value = null
}

const shown = computed(() => {
  const items = popup.value?.items || []
  const q = search.value.trim().toLowerCase()
  return q
    ? items.filter((o) => !o.section && `${o.label} ${o.hint || ''}`.toLowerCase().includes(q))
    : items
})

// Closed first: what the action does may remove the button it hangs from.
function run(item) {
  if (!item) return
  const { pick } = popup.value
  menuRef.value.hide()
  popup.value = null
  if (item.run) item.run()
  else pick(item.value)
}

// The card it hangs from can be drawn anew while its settings change: follow
// it, or close if it is gone (deleted, or brought back by an undo).
watch(
  () => props.nodes,
  async () => {
    if (!popup.value?.subject) return
    await nextTick()
    const el = popup.value?.find()
    if (!el) popup.value = null
    else {
      popup.value = { ...popup.value, el }
      await nextTick()
      menuRef.value?.updatePosition()
    }
  },
  { flush: 'post' },
)

defineExpose({
  openMenu: (el, items) => open({ el, items: items.filter(Boolean) }),
  // A long list to choose from: `searchable` is what its search field says.
  openChoices: (el, items, searchable, pick) => open({ el, pick, items, searchable }),
  openSteps: (el, pick) =>
    open({ el, pick, items: text.stepOptions.value, searchable: t('chapterFlow.searchStep') }),
  // `find`: gives the element to hang from, as long as it exists.
  // `keepFocus`: for settings next to a text being written. Then only `close`
  // or its own button closes them.
  openSettings: (find, title, subject, keepFocus = false) =>
    open({ el: find(), find, title, subject, keepFocus }),
  isOpen: computed(() => !!popup.value),
  close: () => {
    popup.value = null
  },
})
</script>

<style scoped>
.pick-search {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: var(--space-2);
  background: var(--color-surface);
}

.pick-search input {
  width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
}

.item-icon {
  min-width: 32px;
  padding-right: var(--space-2);
}

.nothing {
  padding: var(--space-3);
  color: var(--color-text-muted);
}
</style>
