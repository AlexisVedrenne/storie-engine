<template>
  <div class="line" :class="{ me: from === 'me', next: follows }">
    <template v-if="from !== 'me'">
      <AppAvatar
        v-if="!follows"
        :name="text.personName(from)"
        :color="contact?.color"
        :image="(social ? contact?.socialAvatar : contact?.avatar) || ''"
        :size="28"
      />
      <span v-else />
    </template>
    <div class="said">
      <small v-if="from !== 'me' && named && !follows">{{ text.personName(from) }}</small>
      <div class="said-row">
        <FlowText
          ref="fieldRef"
          :model-value="modelValue"
          :data-text="lineId"
          class="bubble-text"
          :placeholder="t('chapterFlow.write')"
          :aria-label="text.messageName(from)"
          @update:model-value="(v) => emit('update:modelValue', v)"
          @focus="emit('writing')"
          @keydown="onKey"
        />
        <EmojiPickerBtn v-if="writing" class="line-emoji" @pick="insertEmoji" />
        <button
          type="button"
          class="line-menu"
          :aria-label="t('chapterFlow.lineOptions')"
          @click="emit('menu', $event.currentTarget)"
        >
          <q-icon name="more_horiz" size="18px" />
        </button>
      </div>
      <img v-if="image" class="line-image" :src="resolveAssetUrl(image)" loading="lazy" alt="" />
      <slot />
    </div>
  </div>
</template>

<script setup>
// One message of a conversation, written in place. Enter asks for the next
// message, Backspace in an empty one removes it.
import { computed, ref } from 'vue'
import AppAvatar from '@/components/phone/AppAvatar.vue'
import EmojiPickerBtn from '@/components/shared/EmojiPickerBtn.vue'
import { insertEmojiAtCaret } from '@/components/shared/emojiInsert'
import { resolveAssetUrl } from '@/engine/assets'
import FlowText from '@/editor/components/FlowText.vue'
import { useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({
  modelValue: { type: String, default: '' },
  from: { type: String, default: '' },
  // Written as `data-text`, to find the field again.
  lineId: { type: [String, Number], required: true },
  // Same speaker as the message above.
  follows: { type: Boolean, default: false },
  // Say who speaks (groups).
  named: { type: Boolean, default: false },
  // Show the Pixly photo instead of the one in the phone's contacts.
  social: { type: Boolean, default: false },
  image: { type: String, default: '' },
  // The message last written in: the only one with an emoji button, a picker
  // for each of them would be far too many.
  writing: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'writing', 'menu', 'next', 'remove'])
const text = useFlowText()
const t = text.t

const contact = computed(() => text.story.project?.contacts?.find((c) => c.id === props.from))

const fieldRef = ref(null)
const insertEmoji = (emoji) =>
  emit(
    'update:modelValue',
    insertEmojiAtCaret({ nativeEl: fieldRef.value.$el }, props.modelValue, emoji),
  )

function onKey(ev) {
  if (ev.isComposing) return
  if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey) {
    ev.preventDefault()
    emit('next')
  } else if (ev.key === 'Backspace' && !ev.target.value && !ev.repeat) {
    ev.preventDefault()
    emit('remove')
  }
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

.line-image {
  max-width: 160px;
  max-height: 160px;
  border-radius: 12px;
}
</style>
