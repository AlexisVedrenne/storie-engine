<template>
  <FlowText
    class="block-text"
    :class="field"
    :model-value="values.toShown(target[field], around)"
    :placeholder="placeholder"
    :aria-label="placeholder"
    @update:model-value="(text) => (target[field] = values.toStored(text, around))"
    @keydown.enter="onEnter"
  />
</template>

<script setup>
// A text of an app, written right on the phone (see BlockText.vue). A value
// of the game shows by its name: "{Money} €".
import { computed, inject } from 'vue'
import FlowText from '@/editor/components/FlowText.vue'
import { useAppValues } from '@/editor/composables/useAppValues'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  target: { type: Object, required: true },
  field: { type: String, required: true },
})
const { t } = useEditorI18n()
const values = useAppValues()
const editor = inject('blockEditor')

const around = computed(() => editor.listAround(props.target))
// A tab has no type of its own.
const placeholder = computed(() =>
  t(
    props.field === 'sublabel'
      ? 'appBuilder.write.detail'
      : `appBuilder.write.${props.target.type || 'tab'}`,
  ),
)
// Only a paragraph has several lines.
function onEnter(event) {
  if (props.field !== 'content' && !event.isComposing) event.preventDefault()
}
</script>

<style scoped>
.block-text {
  display: inline-block;
  min-width: 24px;
  vertical-align: top;
  letter-spacing: inherit;
  text-align: inherit;
}

.block-text.content {
  width: 100%;
}
</style>
