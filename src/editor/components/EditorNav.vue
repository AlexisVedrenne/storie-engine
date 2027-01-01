<template>
  <nav class="editor-nav" :class="{ compact }" :aria-label="t('editorNav.menuLabel')">
    <button type="button" class="project-btn" :aria-label="projectName">
      <q-icon v-if="compact" name="menu" size="22px" />
      <template v-else>
        <span class="project-name">{{ projectName }}</span>
        <q-icon name="expand_more" size="18px" />
      </template>
      <q-tooltip v-if="compact" anchor="center right" self="center left">{{
        projectName
      }}</q-tooltip>
      <q-menu class="nav-menu">
        <q-list>
          <q-item
            v-for="item in PROJECT_ITEMS"
            :key="item.event"
            v-close-popup
            clickable
            @click="emit(item.event)"
          >
            <q-item-section avatar><q-icon :name="item.icon" /></q-item-section>
            <q-item-section>
              <q-item-label>{{ t(`editorNav.${item.key}`) }}</q-item-label>
              <q-item-label caption>{{ t(`editorNav.${item.key}Hint`) }}</q-item-label>
            </q-item-section>
          </q-item>
        </q-list>
      </q-menu>
    </button>

    <button
      v-for="section in SECTIONS"
      :key="section.id"
      type="button"
      class="section-btn"
      :data-section="section.id"
      :aria-current="section.id === current ? 'page' : null"
      @click="emit('go', section.id)"
    >
      <q-icon :name="section.icon" size="22px" />
      <span class="section-text">
        <span class="section-name">{{
          t(`editorNav.sections.${section.id}.${compact ? 'short' : 'name'}`)
        }}</span>
        <span v-if="!compact" class="section-hint">{{
          t(`editorNav.sections.${section.id}.hint`)
        }}</span>
      </span>
      <q-tooltip v-if="compact" anchor="center right" self="center left">
        {{ t(`editorNav.sections.${section.id}.hint`) }}
      </q-tooltip>
    </button>
  </nav>
</template>

<script setup>
// The fixed left menu. Purely presentational: it says where the user wants to
// go, EditorPage.vue owns the actual view state (see utils/sections.js).
import { SECTIONS } from '@/editor/utils/sections'
import { useEditorI18n } from '@/editor/i18n'

defineProps({
  current: { type: String, required: true },
  projectName: { type: String, required: true },
  // Narrow windows: icon above a short name, same order and same place.
  compact: { type: Boolean, default: false },
})
const emit = defineEmits(['go', 'open-game', 'open-settings', 'open-concepts', 'switch-project'])
const { t } = useEditorI18n()

const PROJECT_ITEMS = [
  { event: 'open-game', key: 'game', icon: 'tune' },
  { event: 'open-settings', key: 'settings', icon: 'settings' },
  { event: 'open-concepts', key: 'concepts', icon: 'menu_book' },
  { event: 'switch-project', key: 'switchProject', icon: 'folder_open' },
]
</script>

<style scoped>
.editor-nav {
  width: var(--nav-width);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
  overflow-y: auto;
  background: var(--color-nav);
}

.editor-nav.compact {
  width: var(--nav-width-compact);
  padding: var(--space-2);
}

button {
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--transition-fast);
}

button:hover {
  background: var(--color-surface-hover);
}

.project-btn {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--row-height);
  padding: var(--space-2) var(--space-3);
  margin-bottom: var(--space-2);
}

.compact .project-btn {
  justify-content: center;
}

.project-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-title);
  font-size: 18px;
  font-weight: 650;
}

.section-btn {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
}

.section-text {
  min-width: 0;
}

.section-name {
  display: block;
  font-size: 15px;
  font-weight: 600;
  line-height: 22px;
}

.section-hint {
  display: block;
  font-size: 12px;
  line-height: 1.35;
  color: var(--color-text-muted);
}

.section-btn[aria-current] {
  background: var(--color-surface);
  box-shadow: inset 3px 0 var(--color-accent);
}

.section-btn[aria-current] .q-icon {
  color: var(--color-accent);
}

.compact .section-btn {
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: var(--space-2) 2px;
  text-align: center;
}

.compact .section-name {
  font-size: 11px;
  line-height: 1.25;
}
</style>
