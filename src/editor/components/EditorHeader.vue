<template>
  <header class="editor-header">
    <div class="header-row">
      <button v-if="backLabel" type="button" class="back-btn" @click="emit('back')">
        <q-icon name="undo" size="16px" />
        <span class="ellipsis">{{ t('editorNav.backTo', { name: backLabel }) }}</span>
      </button>

      <!-- Where am I: the section, then the chapter being written. The
           section name goes back up, the arrow switches to another chapter
           without going back first. -->
      <template v-if="item">
        <button type="button" class="crumb" @click="emit('up')">{{ title }}</button>
        <span class="crumb-sep" aria-hidden="true">›</span>
        <button
          type="button"
          class="title item-title"
          :aria-label="t('editorNav.switchItem', { name: item })"
        >
          <span class="ellipsis">{{ item }}</span>
          <q-icon name="expand_more" size="20px" />
          <q-menu class="nav-menu">
            <q-list>
              <q-item
                v-for="s in siblings"
                :key="s.value"
                v-close-popup
                clickable
                :active="s.active"
                @click="emit('pick', s.value)"
              >
                <q-item-section>{{ s.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>
      </template>
      <h1 v-else class="title">{{ title }}</h1>

      <div class="spacer" />
      <slot name="actions" />
    </div>

    <div v-if="tabs.length > 1" class="tabs" role="tablist" :aria-label="title">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        :data-tab="tab.id"
        :aria-selected="tab.id === currentTab"
        @click="emit('tab', tab.id)"
      >
        {{ tab.label }}
      </button>
    </div>
  </header>
</template>

<script setup>
import { useEditorI18n } from '@/editor/i18n'

defineProps({
  // Name of the current section.
  title: { type: String, required: true },
  // Name of the item open inside it ('' = the section itself).
  item: { type: String, default: '' },
  // [{ value, label, active }], what the arrow next to the item offers.
  siblings: { type: Array, default: () => [] },
  // [{ id, label }]
  tabs: { type: Array, default: () => [] },
  currentTab: { type: String, default: '' },
  // Name of the place a link was followed from ('' = no back button).
  backLabel: { type: String, default: '' },
})
const emit = defineEmits(['up', 'pick', 'tab', 'back'])
const { t } = useEditorI18n()
</script>

<style scoped>
.editor-header {
  flex-shrink: 0;
  border-bottom: 1px solid var(--color-border);
}

.header-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: var(--header-height);
  padding: 0 var(--space-4);
}

button {
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.title {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-title);
  font-size: 20px;
  font-weight: 650;
  line-height: 1.3;
}

.item-title {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-md);
}

.item-title:hover {
  background: var(--color-surface-hover);
}

.crumb {
  flex-shrink: 0;
  padding: var(--space-1) 0;
  color: var(--color-text-muted);
}

.crumb:hover {
  color: var(--color-text);
}

.crumb-sep {
  color: var(--color-text-muted);
}

.back-btn {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  max-width: 260px;
  margin-right: var(--space-2);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-text);
  color: var(--color-bg);
  font-weight: 600;
}

.spacer {
  flex: 1;
}

.tabs {
  display: flex;
  gap: var(--space-1);
  padding: 0 var(--space-2);
  overflow-x: auto;
}

.tabs button {
  flex-shrink: 0;
  padding: var(--space-2) var(--space-3);
  border-bottom: 3px solid transparent;
  color: var(--color-text-muted);
}

.tabs button:hover {
  color: var(--color-text);
}

.tabs [aria-selected='true'] {
  border-bottom-color: var(--color-accent);
  color: var(--color-text);
  font-weight: 600;
}
</style>
