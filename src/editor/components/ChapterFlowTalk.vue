<template>
  <div
    v-for="(line, j) in node.lines"
    :key="line.id"
    class="line"
    :class="{ me: line.from === 'me', next: node.lines[j - 1]?.from === line.from }"
  >
    <template v-if="line.from !== 'me'">
      <AppAvatar
        v-if="node.lines[j - 1]?.from !== line.from"
        :name="text.personName(line.from)"
        :color="contactOf(line.from)?.color"
        :image="contactOf(line.from)?.avatar || ''"
        :size="28"
      />
      <span v-else />
    </template>
    <div class="said">
      <small v-if="line.from !== 'me' && group && node.lines[j - 1]?.from !== line.from">{{
        text.personName(line.from)
      }}</small>
      <div class="said-row">
        <FlowText
          :model-value="line.option ? line.option.text : line.entry.text"
          :data-text="line.id"
          class="bubble-text"
          :placeholder="t('chapterFlow.write')"
          :aria-label="text.messageName(line.from)"
          @update:model-value="(v) => ((line.option || line.entry).text = v)"
          @focus="writing = line.id"
          @keydown="(ev) => onKey(ev, line, j)"
        />
        <EmojiPickerBtn
          v-if="writing === line.id"
          class="line-emoji"
          @pick="(emoji) => insertEmoji(line, emoji)"
        />
        <button
          type="button"
          class="line-menu"
          :aria-label="t('chapterFlow.lineOptions')"
          @click="openMenu($event.currentTarget, line, j)"
        >
          <q-icon name="more_horiz" size="18px" />
        </button>
      </div>
      <img
        v-if="line.entry.image"
        class="line-image"
        :src="resolveAssetUrl(line.entry.image)"
        loading="lazy"
        alt=""
      />
      <button
        v-for="m in marks(line)"
        :key="m"
        type="button"
        class="mark"
        @click="flow.settings.line(line)"
      >
        {{ m }}
      </button>
    </div>
  </div>

  <div class="talk-bar">
    <span>{{ t('chapterFlow.makeSpeak') }}</span>
    <button v-for="id in speakers" :key="id" type="button" class="speaker" @click="say(id)">
      <i :style="{ background: id === 'me' ? '#e9e5ee' : contactOf(id)?.color || '#999' }" />
      {{ text.personName(id) }}
    </button>
    <PickMenu
      v-if="others.length"
      :options="others"
      :placeholder="t('chapterFlow.someoneElse')"
      @update:model-value="say"
    />
  </div>
</template>

<script setup>
// The messages of one conversation, written in place. Enter goes on to the
// next message, Backspace in an empty one removes it.
import { computed, inject, ref } from 'vue'
import AppAvatar from '@/components/phone/AppAvatar.vue'
import EmojiPickerBtn from '@/components/shared/EmojiPickerBtn.vue'
import { insertEmojiAtCaret } from '@/components/shared/emojiInsert'
import { resolveAssetUrl } from '@/engine/assets'
import FlowText from '@/editor/components/FlowText.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({ node: { type: Object, required: true } })
const flow = inject('chapterFlow')
const text = useFlowText()
const t = text.t

// The message last written in: the only one with an emoji button, a picker for
// each of them would be far too many.
const writing = ref(null)
function insertEmoji(line, emoji) {
  const nativeEl = document.querySelector(`[data-text="${line.id}"]`)
  const target = line.option || line.entry
  target.text = insertEmojiAtCaret({ nativeEl }, target.text, emoji)
}

const contactOf = (id) => text.story.project?.contacts?.find((c) => c.id === id)
const group = computed(() => text.groupOf(props.node.channel.with))

// Only in a group can someone other than the contact speak.
const speakers = computed(() => {
  if (!group.value) return [props.node.channel.with, 'me']
  const members = [...(group.value.participants || []), ...props.node.lines.map((l) => l.from)]
  return [...new Set(members.filter((id) => id && id !== 'me'))].slice(0, 5).concat('me')
})
const others = computed(() =>
  group.value
    ? text.story.project.contacts
        .filter((c) => c.id !== 'me' && !speakers.value.includes(c.id))
        .map((c) => ({ value: c.id, label: c.name, color: c.color }))
    : [],
)

const say = (from) => flow.addLine(props.node, props.node.lines.length - 1, from)

function onKey(ev, line, j) {
  if (ev.isComposing) return
  if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey) {
    ev.preventDefault()
    flow.addLine(props.node, j, line.from)
  } else if (ev.key === 'Backspace' && !ev.target.value && !ev.repeat) {
    ev.preventDefault()
    flow.removeLine(props.node, j)
  }
}

function openMenu(el, line, j) {
  flow.openMenu(el, [
    {
      icon: 'tune',
      label: t('chapterFlow.settings'),
      run: () => flow.settings.line(line),
    },
    line.option && {
      icon: 'call_split',
      label: t('chapterFlow.otherAnswer'),
      run: () => flow.addAnswer(line.entry),
    },
    {
      icon: 'add',
      label: t('chapterFlow.insertAfter'),
      run: () => flow.pickStepAfter(line, props.node.channel),
    },
    j > 0 && {
      icon: 'arrow_upward',
      label: t('chapterFlow.moveUp'),
      run: () => flow.swap(line, props.node.lines[j - 1]),
    },
    j < props.node.lines.length - 1 && {
      icon: 'arrow_downward',
      label: t('chapterFlow.moveDown'),
      run: () => flow.swap(line, props.node.lines[j + 1]),
    },
    {
      icon: 'delete',
      label: t('common.delete'),
      danger: true,
      run: () => flow.removeLine(props.node, j, true),
    },
  ])
}

function marks({ entry, option }) {
  return [
    entry.deleteAfter && t('chapterFlow.vanishes', { time: text.seconds(entry.deleteAfter) }),
    option && entry.prompt && t('chapterFlow.question', { text: entry.prompt }),
    option && text.conditionText([option.requires]),
    ...(option ? text.effectTexts(option.effects) : []),
  ].filter(Boolean)
}
</script>

<style scoped>
.line {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 8px;
  padding: 7px 14px 0 12px;
}

.line.next {
  padding-top: 3px;
}

.line.me {
  grid-template-columns: minmax(0, 1fr);
  padding-left: 30px;
  padding-right: 12px;
}

.said {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}

.me .said {
  align-items: flex-end;
}

.said small {
  color: var(--color-text-muted);
}

.said-row {
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
}

.me .said-row {
  flex-direction: row-reverse;
}

.bubble-text {
  min-width: 60px;
  padding: 6px 12px;
  border-radius: 15px;
  background: #403b4a;
}

.me .bubble-text {
  background: #e9e5ee;
  color: #1d1b22;
}

.line-menu {
  flex-shrink: 0;
  padding: 2px 4px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
  opacity: 0;
}

.line:hover .line-menu,
.line:focus-within .line-menu {
  opacity: 1;
}

.line-emoji {
  color: var(--color-text-muted);
}

.line:not(:hover, :focus-within) .line-emoji {
  visibility: hidden;
}

.line-menu:hover {
  background: var(--color-surface-hover);
}

.mark {
  display: inline-block;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
  max-width: 100%;
  padding: 1px 8px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  color: var(--color-text-muted);
  font-size: 12.5px;
  overflow-wrap: anywhere;
}

.line-image {
  max-width: 160px;
  max-height: 160px;
  border-radius: 12px;
}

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
