<template>
  <component :is="editor.text" v-if="editor" :target="target" :field="field" />
  <template v-else>{{ shown }}</template>
</template>

<script setup>
// A text of a block as the player reads it. In the editor's app builder
// (which provides `blockEditor`) it is written right there instead.
import { computed, inject } from 'vue'
import { useStoryStore } from '@/engine/stores/story'
import { resolveDynamicText } from '@/engine/customApps/resolveDynamicText'

const props = defineProps({
  // The block, or the tab, holding the text under `field`.
  target: { type: Object, required: true },
  field: { type: String, required: true },
})
const editor = inject('blockEditor', null)
const story = useStoryStore()
const listItem = inject('customAppListItem', null)
const shown = computed(() => resolveDynamicText(props.target[props.field], story, listItem) || '')
</script>
