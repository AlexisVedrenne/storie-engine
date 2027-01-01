<template>
  <button ref="buttonRef" type="button" class="pick-btn" :class="{ soft }" :aria-label="ariaLabel">
    <span v-if="current?.color" class="dot" :style="{ background: current.color }" />
    <span class="pick-label"
      ><slot>{{ current?.label ?? placeholder }}</slot></span
    >
    <q-icon v-if="!plain" name="expand_more" size="16px" />
    <q-menu
      ref="menuRef"
      class="nav-menu pick-menu"
      max-height="360px"
      no-refocus
      @before-show="search = ''"
      @escape-key="buttonRef.focus()"
    >
      <div v-if="options.length > 8" class="pick-search">
        <input
          v-model="search"
          v-autofocus
          type="text"
          :placeholder="t('pickMenu.search')"
          :aria-label="t('pickMenu.search')"
          @keydown.enter.prevent="pickFirst"
        />
      </div>
      <q-list dense>
        <template v-for="o in shown" :key="o.section ? `s:${o.section}` : o.value">
          <q-item-label v-if="o.section" header>{{ o.section }}</q-item-label>
          <q-item
            v-else
            ref="itemRefs"
            clickable
            :active="o.value === modelValue"
            :class="{ danger: o.danger }"
            @click="choose(o.value)"
          >
            <q-item-section v-if="o.color || o.thumb" side>
              <img v-if="o.thumb" class="thumb" :src="o.thumb" loading="lazy" alt="" />
              <span v-else class="dot" :style="{ background: o.color }" />
            </q-item-section>
            <q-item-section>{{ o.label }}</q-item-section>
          </q-item>
        </template>
        <div v-if="!shown.length" class="pick-empty">{{ t('pickMenu.empty') }}</div>
      </q-list>
    </q-menu>
  </button>
</template>

<script setup>
// The editor's one dropdown: the current value as plain text, a menu under
// it. Searchable as soon as the list is long.
import { computed, ref } from 'vue'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  modelValue: { type: [String, Number, Boolean], default: null },
  // [{ value, label, color?, thumb?, danger? } | { section }]
  options: { type: Array, required: true },
  placeholder: { type: String, default: '' },
  ariaLabel: { type: String, default: undefined },
  soft: { type: Boolean, default: false },
  plain: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useEditorI18n()

const search = ref('')
const menuRef = ref(null)
const buttonRef = ref(null)
// Not v-close-popup: it looks the menu up from the clicked item, and choosing
// an option can remove that very item from the list first.
// Focus comes back right away, not by Quasar once the menu has faded out: by
// then the author may already be typing somewhere else.
function choose(value) {
  menuRef.value.hide()
  buttonRef.value.focus()
  emit('update:modelValue', value)
}
const vAutofocus = { mounted: (el) => requestAnimationFrame(() => el.focus()) }
const current = computed(() =>
  props.options.find((o) => !o.section && o.value === props.modelValue),
)
const shown = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return props.options
  return props.options.filter((o) => !o.section && o.label.toLowerCase().includes(q))
})

const itemRefs = ref([])
function pickFirst() {
  if (search.value.trim()) itemRefs.value[0]?.$el.click()
}
</script>

<style scoped>
.pick-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  max-width: 100%;
  padding: var(--space-1) var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.pick-btn:hover {
  background: var(--color-surface-hover);
}

.pick-btn.soft {
  font-weight: 400;
  color: var(--color-text-muted);
}

.pick-label {
  min-width: 0;
  overflow-wrap: anywhere;
}

.pick-btn .q-icon {
  color: var(--color-text-muted);
}

.dot {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.thumb {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-sm);
  object-fit: cover;
}

.pick-search {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: var(--space-2);
  background: var(--color-surface);
}

.pick-search input {
  width: 100%;
  padding: var(--space-1) var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
}

.pick-empty {
  padding: var(--space-2) var(--space-4);
  color: var(--color-text-muted);
}

.danger {
  color: var(--color-danger);
}
</style>
