<template>
  <textarea
    class="flow-text"
    rows="1"
    :value="modelValue"
    @input="emit('update:modelValue', $event.target.value)"
  />
</template>

<script setup>
// A text edited right where it is read: no frame, as tall as what it holds.
defineProps({ modelValue: { type: String, default: '' } })
const emit = defineEmits(['update:modelValue'])
</script>

<style scoped>
.flow-text {
  display: block;
  field-sizing: content;
  max-width: 100%;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: inherit;
  font: inherit;
  resize: none;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.flow-text::placeholder {
  color: inherit;
  opacity: 0.65;
}

.flow-text:focus {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
