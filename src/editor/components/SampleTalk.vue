<template>
  <div class="sample-talk">
    <div v-for="(m, i) in messages" :key="i" class="sample" :class="{ me: m.from === 'me' }">
      <small v-if="named && m.from !== 'me' && messages[i - 1]?.from !== m.from">{{
        m.name
      }}</small>
      <span>{{ m.text }}</span>
    </div>
    <p v-if="!messages.length">{{ none }}</p>
  </div>
</template>

<script setup>
// The first messages of a conversation, as a glimpse of it. Not editable.
defineProps({
  // [{ from, name, text }]
  messages: { type: Array, required: true },
  none: { type: String, required: true },
  // Say who speaks (groups).
  named: { type: Boolean, default: false },
})
</script>

<style scoped>
.sample-talk {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
  margin-top: 10px;
}

.sample {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  max-width: 85%;
}

.sample.me {
  align-self: flex-end;
}

.sample span {
  padding: 7px 12px;
  border-radius: 16px;
  background: #322d3f;
  overflow-wrap: anywhere;
}

.sample.me span {
  background: #e9e5ee;
  color: #1d1b22;
}

small,
p {
  color: var(--color-text-muted);
}

p {
  margin: 12px 0;
  text-align: center;
}
</style>
