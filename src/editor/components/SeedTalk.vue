<template>
  <div ref="phoneRef" class="seed-phone">
    <div class="seed-title">
      <AppAvatar
        v-if="!group"
        :name="text.personName(talk)"
        :color="contact?.color"
        :image="(social ? contact?.socialAvatar : contact?.avatar) || ''"
        :size="32"
      />
      {{ group ? group.name : text.personName(talk) }}
    </div>
    <div class="seed-lines">
      <template v-for="(row, i) in rows" :key="i">
        <button
          v-if="row.day"
          type="button"
          class="day"
          :data-day="i"
          :title="t('phoneSeed.changeDay')"
          @click="openDay(i)"
        >
          {{ row.day }}
        </button>
        <TalkLine
          v-model="row.entry.text"
          :line-id="i"
          :from="row.entry.from"
          :follows="!row.day && rows[i - 1]?.entry.from === row.entry.from"
          :named="!!group"
          :social="social"
          :image="row.entry.image"
          :writing="writing === i"
          @writing="writing = i"
          @next="add(i + 1, row.entry.from)"
          @remove="remove(i)"
          @menu="(el) => openMenu(el, i)"
        />
      </template>
      <p v-if="!rows.length" class="nothing">{{ t('phoneSeed.emptyTalk') }}</p>
    </div>
    <FlowPopup ref="popupRef" :nodes="rows" />
  </div>
  <div class="seed-actions">
    <TalkBar
      :talk="talk"
      :present="messages.map((m) => m.from)"
      @say="(from) => add(messages.length, from)"
    />
    <button type="button" class="remove-talk" @click="emit('remove')">
      {{ t('phoneSeed.removeTalk') }}
    </button>
  </div>
</template>

<script setup>
// A conversation that took place before the story.
import { computed, nextTick, onMounted, ref } from 'vue'
import AppAvatar from '@/components/phone/AppAvatar.vue'
import FlowPopup from '@/editor/components/FlowPopup.vue'
import TalkBar from '@/editor/components/TalkBar.vue'
import TalkLine from '@/editor/components/TalkLine.vue'
import { useDaysAgo } from '@/editor/composables/useDaysAgo'
import { useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({
  // The contact or the group talked to.
  talk: { type: String, required: true },
  messages: { type: Array, required: true },
  social: { type: Boolean, default: false },
})
const emit = defineEmits(['checkpoint', 'undo', 'remove'])
const text = useFlowText()
const t = text.t
const daysAgo = useDaysAgo()

const group = computed(() => text.groupOf(props.talk))
const contact = computed(() => text.story.project.contacts.find((c) => c.id === props.talk))

// `day`: said above the first message of each day.
const rows = computed(() => {
  let last = null
  return props.messages.map((entry) => {
    const day = daysAgo(entry.daysAgo, true)
    const isNew = day !== last
    last = day
    return { entry, day: isNew ? day : '' }
  })
})

const phoneRef = ref(null)
onMounted(() => (phoneRef.value.scrollTop = phoneRef.value.scrollHeight))

const writing = ref(null)
const lineAt = (i) => phoneRef.value?.querySelector(`[data-text="${i}"]`)
async function focus(i) {
  await nextTick()
  lineAt(i)?.focus()
}

function add(at, from) {
  emit('checkpoint')
  const near = props.messages[at - 1] || props.messages[at]
  props.messages.splice(at, 0, { from, text: '', daysAgo: near?.daysAgo ?? 1 })
  focus(at)
}
function remove(i) {
  emit('checkpoint')
  props.messages.splice(i, 1)
  focus(Math.max(0, i - 1))
}
function move(i, by) {
  emit('checkpoint')
  props.messages.splice(i + by, 0, ...props.messages.splice(i, 1))
  focus(i + by)
}

const popupRef = ref(null)
// By the message and not its place: it can move while its settings are open.
const findLine = (entry) => lineAt(props.messages.indexOf(entry))

function openMenu(el, i) {
  const entry = props.messages[i]
  popupRef.value.openMenu(el, [
    {
      icon: 'tune',
      label: t('chapterFlow.settings'),
      run: () =>
        popupRef.value.openSettings(() => findLine(entry), text.messageName(entry.from), {
          type: 'there',
          bucket: 'messages',
          entry,
          people: speakers.value,
        }),
    },
    i > 0 && { icon: 'arrow_upward', label: t('chapterFlow.moveUp'), run: () => move(i, -1) },
    i < props.messages.length - 1 && {
      icon: 'arrow_downward',
      label: t('chapterFlow.moveDown'),
      run: () => move(i, 1),
    },
    { icon: 'delete', label: t('common.delete'), danger: true, run: () => remove(i) },
  ])
}
const speakers = computed(() => {
  const people = text.peopleOptions(true)
  return group.value ? people : people.filter((o) => [props.talk, 'me'].includes(o.value))
})

// All the messages of a day move together.
function openDay(i) {
  let end = i + 1
  while (end < rows.value.length && !rows.value[end].day) end++
  const entries = props.messages.slice(i, end)
  popupRef.value.openSettings(
    () => {
      const at = props.messages.indexOf(entries[0])
      return phoneRef.value?.querySelector(`[data-day="${at}"]`) || lineAt(at)
    },
    t('phoneSeed.day'),
    { type: 'day', entries },
  )
}
</script>

<style scoped>
.seed-lines {
  display: flex;
  flex-direction: column;
  padding: 4px 0 20px;
}

.day {
  align-self: center;
  margin: 12px 0 2px;
  padding: 2px 10px;
  border: 0;
  border-radius: 99px;
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-sm);
  cursor: pointer;
}

.day:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.remove-talk {
  margin-top: 10px;
  padding: 4px 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-danger);
  font: inherit;
  cursor: pointer;
}

.remove-talk:hover {
  background: var(--color-surface-hover);
}
</style>
