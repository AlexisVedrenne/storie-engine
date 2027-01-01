<template>
  <q-menu
    v-if="popup"
    :key="popup.key"
    ref="menuRef"
    :target="popup.el"
    :class="popup.entry ? 'bubble' : 'nav-menu pick-menu'"
    :anchor="popup.entry ? 'center right' : 'bottom left'"
    :self="popup.entry ? 'center left' : 'top left'"
    :offset="popup.entry ? [12, 0] : [0, 4]"
    :max-height="popup.entry ? '80vh' : '420px'"
    no-parent-event
    no-refocus
    @hide="onHide(popup.key)"
  >
    <template v-if="popup.entry">
      <div class="bubble-title">
        <span>{{ text.kindName(popup.entry.type) }}</span>
        <q-btn dense flat round icon="close" size="sm" @click="menuRef.hide()">
          <q-tooltip>{{ t('common.close') }}</q-tooltip>
        </q-btn>
      </div>
      <component :is="form" v-if="form" :entry="popup.entry" class="step-form" />
      <dl class="bubble-rows">
        <template v-if="popup.entry.type === 'interaction'">
          <dt>{{ t('chapterFlow.gesture') }}</dt>
          <dd>
            <PickMenu
              :model-value="popup.entry.interactionId"
              :options="gestures"
              :placeholder="t('chapterFlow.noGesture')"
              @update:model-value="(id) => (popup.entry.interactionId = id)"
            />
          </dd>
        </template>
        <dt>{{ t('chapterMap.onlyIf') }}</dt>
        <dd>
          <ConditionSentences
            :model-value="popup.entry.requires || null"
            :none="t('chapterMap.always')"
            @update:model-value="(requires) => (popup.entry.requires = requires || undefined)"
          />
        </dd>
      </dl>
    </template>

    <template v-else>
      <div v-if="popup.searchable" class="pick-search">
        <input
          v-model="search"
          v-autofocus
          type="text"
          :placeholder="t('chapterFlow.searchStep')"
          :aria-label="t('chapterFlow.searchStep')"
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
            <q-item-section>{{ item.label }}</q-item-section>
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
import { computed, nextTick, ref } from 'vue'
import { useStoryStore } from '@/engine/stores/story'
import ConditionSentences from '@/editor/components/ConditionSentences.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { STEP_FORMS } from '@/editor/utils/entryTypes'
import { useFlowText } from '@/editor/composables/useFlowText'

const story = useStoryStore()
const text = useFlowText()
const t = text.t

const popup = ref(null)
const menuRef = ref(null)
const search = ref('')
const vAutofocus = { mounted: (el) => requestAnimationFrame(() => el.focus()) }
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
  return q ? items.filter((o) => !o.section && o.label.toLowerCase().includes(q)) : items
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

const form = computed(() => STEP_FORMS[popup.value?.entry?.type])
const gestures = computed(() =>
  (story.project?.gameConfig?.interactions || []).map((g) => ({
    value: g.id,
    label: g.name || g.id,
  })),
)

defineExpose({
  openMenu: (el, items) => open({ el, items: items.filter(Boolean) }),
  openSteps: (el, pick) => open({ el, pick, items: text.stepOptions.value, searchable: true }),
  openSettings: (el, entry) => open({ el, entry }),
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

.step-form {
  padding: var(--space-1) var(--space-2) var(--space-3);
}
</style>
