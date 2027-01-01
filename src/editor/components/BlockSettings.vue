<template>
  <SettingRows :rows="rows.main" />
  <button type="button" class="toggle" :aria-expanded="all" @click="all = !all">
    {{ t(all ? 'appBuilder.lessSettings' : 'appBuilder.moreSettings') }}
  </button>
  <SettingRows v-if="all" :rows="rows.more" />
  <div class="bubble-actions">
    <q-btn
      v-for="a in actions"
      :key="a.icon"
      dense
      flat
      round
      size="sm"
      :icon="a.icon"
      :aria-label="a.label"
      :disable="a.off"
      @click="a.run"
    >
      <q-tooltip>{{ a.label }}</q-tooltip>
    </q-btn>
    <span class="grow" />
    <q-btn
      dense
      flat
      no-caps
      color="negative"
      padding="4px 10px"
      :label="t('common.delete')"
      @click="editor.remove(block, blocks)"
    />
  </div>
</template>

<script setup>
// The settings of the selected block of an app. Its texts are written on the
// phone.
import { computed, inject, ref } from 'vue'
import SettingRows from '@/editor/components/SettingRows.vue'
import { useBlockRows } from '@/editor/composables/useBlockRows'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  block: { type: Object, required: true },
  blocks: { type: Array, required: true },
})
const editor = inject('blockEditor')
const { t } = useEditorI18n()
const rowsOf = useBlockRows(editor)
const rows = computed(() => rowsOf(props.block))
const all = ref(false)

const at = computed(() => props.blocks.indexOf(props.block))
const actions = computed(() => [
  {
    icon: 'arrow_upward',
    label: t('chapterFlow.moveUp'),
    off: at.value <= 0,
    run: () => editor.move(props.block, props.blocks, -1),
  },
  {
    icon: 'arrow_downward',
    label: t('chapterFlow.moveDown'),
    off: at.value >= props.blocks.length - 1,
    run: () => editor.move(props.block, props.blocks, 1),
  },
  {
    icon: 'content_copy',
    label: t('chapterGraph.duplicate'),
    run: () => editor.duplicate(props.block, props.blocks),
  },
])
</script>

<style scoped>
.toggle {
  margin: 4px 0;
  padding: 4px var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  cursor: pointer;
}

.toggle:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}
</style>
