<template>
  <div class="color-pick">
    <input
      type="color"
      :value="/^#[0-9a-f]{6}$/i.test(modelValue || '') ? modelValue : fallback"
      :aria-label="label"
      @input="emit('update:modelValue', $event.target.value)"
    />
    <button v-if="modelValue" type="button" @click="emit('update:modelValue', undefined)">
      {{ t('colorPick.reset') }}
    </button>
    <span v-else>{{ none }}</span>
  </div>
</template>

<script setup>
// A color, or nothing: the game then picks its own.
import { useEditorI18n } from '@/editor/i18n'

defineProps({
  modelValue: { type: String, default: '' },
  // What is used without a choice, and how to say it.
  fallback: { type: String, required: true },
  none: { type: String, required: true },
  label: { type: String, required: true },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useEditorI18n()
</script>

<style scoped>
.color-pick {
  display: flex;
  align-items: center;
  gap: 4px;
}

input {
  width: 36px;
  height: 28px;
  margin-left: var(--space-2);
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}

span,
button {
  padding: var(--space-1) var(--space-2);
  color: var(--color-text-muted);
}

button {
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  font: inherit;
  cursor: pointer;
}

button:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}
</style>
