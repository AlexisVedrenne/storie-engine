<template>
  <div class="emoji-text">
    <FlowText
      ref="fieldRef"
      class="field"
      :model-value="modelValue"
      :placeholder="placeholder"
      :aria-label="label"
      @update:model-value="(v) => emit('update:modelValue', v)"
    />
    <EmojiPickerBtn @pick="insert" />
  </div>
</template>

<script setup>
// A text read by the player, with the emoji picker next to it.
import { ref } from 'vue'
import EmojiPickerBtn from '@/components/shared/EmojiPickerBtn.vue'
import { insertEmojiAtCaret } from '@/components/shared/emojiInsert'
import FlowText from '@/editor/components/FlowText.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '' },
  label: { type: String, required: true },
})
const emit = defineEmits(['update:modelValue'])
const fieldRef = ref(null)

const insert = (emoji) =>
  emit(
    'update:modelValue',
    insertEmojiAtCaret({ nativeEl: fieldRef.value.$el }, props.modelValue, emoji),
  )
</script>

<style scoped>
.emoji-text {
  display: flex;
  align-items: flex-start;
}

.field {
  flex: 1;
  min-width: 0;
  padding: 5px var(--space-2);
  font-weight: 600;
}

.field:hover {
  background: var(--color-surface-hover);
}

.field::placeholder {
  font-weight: 400;
}
</style>
