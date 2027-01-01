<template>
  <BlockList :blocks="blocks" />
</template>

<script setup>
// One instance per repeated item (see ListBlock.vue's v-for) — `provide()`
// is scoped to the calling component instance, so this wrapper exists
// purely to give each iteration its own `customAppListItem` value for
// descendant leaf blocks (TextBlock.vue etc) to `inject()`. A single
// provide() call inside ListBlock itself would only ever see the LAST
// item, since ListBlock's own setup() runs once, not once per v-for row.
import { provide, shallowReactive, watch } from 'vue'
import BlockList from './BlockList.vue'

const props = defineProps({
  item: { type: Object, required: true },
  blocks: { type: Array, default: () => [] },
  // In the editor, the model is written on the first item: the others only
  // show what it gives.
  ghost: { type: Boolean, default: false },
})
if (props.ghost) provide('blockEditor', null)

// `props.item` is a NEW object each time the list recomputes, while injectors
// keep the one they got at mount: mirror it into a single reactive object, or
// a row whose value changes under the same key would go on showing the old one.
const current = shallowReactive({ ...props.item })
watch(
  () => props.item,
  (item) => {
    for (const key of Object.keys(current)) if (!(key in item)) delete current[key]
    Object.assign(current, item)
  },
)
provide('customAppListItem', current)
</script>
