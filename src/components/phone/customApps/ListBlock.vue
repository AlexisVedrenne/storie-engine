<template>
  <div class="list-block">
    <ListItemScope
      v-for="(c, i) in shown"
      :key="`${c.id ?? c.key}${editor && i ? '+' : ''}`"
      :item="c"
      :ghost="!!editor && i > 0"
      :class="{ ghost: editor && i > 0 }"
      :inert="editor && i > 0 ? true : undefined"
      :blocks="block.template || []"
    />
  </div>
</template>

<script setup>
// Four data sources (see blockKinds.js): `'contacts'` (project.contacts,
// optionally filtered to only followed via story.isFollowing(), the same
// follow state the social Fil already gates on), `'flagCollection'` (a
// collection flag's key->value map, story.collectionItems(flagKey) — a
// growing history/log/inventory the author builds via `effects.collections`,
// see EffectsBuilder.vue), `'entity'` (instances of an author-defined
// schema, story.entityItems(schemaId) — a structured multi-field record a
// flat collection can't hold, see the Schémas tab), or `'entityCollection'`
// (ONE entity instance's own `type: 'collection'` field, story.
// entityCollectionItems — same key->value shape as flagCollection, just
// scoped to a single record instead of a project-wide flag). Each item is rendered
// through ListItemScope so the block's own `template` (a block subtree,
// authored once) can read `{item:...}` for the current item — see
// resolveDynamicText.js for which token set applies to which source.
import { computed, inject } from 'vue'
import { useStoryStore } from '@/engine/stores/story'
import ListItemScope from './ListItemScope.vue'

const props = defineProps({ block: { type: Object, required: true } })
const story = useStoryStore()

const items = computed(() => {
  if (props.block.source === 'flagCollection') return story.collectionItems(props.block.flagKey)
  if (props.block.source === 'entity') return story.entityItems(props.block.schemaId)
  if (props.block.source === 'entityCollection')
    return story.entityCollectionItems(
      props.block.schemaId,
      props.block.entityId || '*',
      props.block.fieldKey,
    )
  const all = story.project?.contacts || []
  if (!props.block.onlyFollowed) return all
  return all.filter((c) => story.isFollowing(c.id))
})
// Being built: the model even when there is nothing to list, and a few items.
const editor = inject('blockEditor', null)
const shown = computed(() =>
  editor ? (items.value.length ? items.value.slice(0, 3) : [{}]) : items.value,
)
</script>

<style scoped>
.list-block {
  display: flex;
  flex-direction: column;
}

.ghost {
  opacity: 0.4;
}
</style>
