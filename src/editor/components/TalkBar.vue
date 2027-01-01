<template>
  <div class="talk-bar">
    <span>{{ t('chapterFlow.makeSpeak') }}</span>
    <button v-for="id in speakers" :key="id" type="button" class="speaker" @click="emit('say', id)">
      <i :style="{ background: id === 'me' ? '#e9e5ee' : contactOf(id)?.color || '#999' }" />
      {{ text.personName(id) }}
    </button>
    <PickMenu
      v-if="others.length"
      :options="others"
      :placeholder="t('chapterFlow.someoneElse')"
      @update:model-value="(id) => emit('say', id)"
    />
  </div>
</template>

<script setup>
// Under a conversation: one button per person who can speak in it.
import { computed } from 'vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({
  // The contact or the group talked to.
  talk: { type: String, required: true },
  // Who already speaks in it: may have left the group since.
  present: { type: Array, default: () => [] },
})
const emit = defineEmits(['say'])
const text = useFlowText()
const t = text.t

const contactOf = (id) => text.story.project?.contacts?.find((c) => c.id === id)
const group = computed(() => text.groupOf(props.talk))

// Only in a group can someone other than the contact speak.
const speakers = computed(() => {
  if (!group.value) return [props.talk, 'me']
  const members = [...(group.value.participants || []), ...props.present]
  return [...new Set(members.filter((id) => id && id !== 'me'))].slice(0, 5).concat('me')
})
const others = computed(() =>
  group.value ? text.peopleOptions().filter((o) => !speakers.value.includes(o.value)) : [],
)
</script>

<style scoped>
.talk-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 10px 10px 0;
}

.talk-bar > span {
  margin: 0 2px 0 4px;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.speaker {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px 3px 5px;
  border: 1px solid var(--color-border);
  border-radius: 99px;
  background: none;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.speaker:hover {
  border-color: var(--color-accent);
  background: var(--color-surface-hover);
}

.speaker i {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}
</style>
