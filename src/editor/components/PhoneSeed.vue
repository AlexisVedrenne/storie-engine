<template>
  <div class="seed-page">
    <p class="lead">{{ t('phoneSeed.hint') }}</p>

    <div class="seed-columns">
      <nav class="seed-list" :aria-label="t('editorNav.tabs.seed')">
        <template v-for="b in buckets" :key="b.id">
          <button
            type="button"
            :data-bucket="b.id"
            :aria-current="b.id === bucket"
            @click="emit('show', b.id, '')"
          >
            <q-icon :name="b.icon" size="18px" />
            <span>{{ b.name }}</span>
            <small>{{ b.count || '' }}</small>
          </button>
          <div v-if="b.id === bucket && isTalks" class="talks">
            <button
              v-for="id in talkIds"
              :key="id"
              type="button"
              :data-talk="id"
              :aria-current="id === current"
              @click="emit('show', bucket, id)"
            >
              <span>{{ talkName(id) }}</span>
            </button>
            <PickMenu
              v-if="newTalks.length"
              soft
              :options="newTalks"
              :placeholder="t('phoneSeed.newTalk')"
              @update:model-value="createTalk"
            />
          </div>
        </template>
      </nav>

      <div class="seed-stage">
        <p v-if="hiddenApp" class="off-app">{{ t('phoneSeed.hiddenApp') }}</p>
        <SeedTalk
          v-if="isTalks && current"
          :key="`${bucket}:${current}`"
          :talk="current"
          :social="bucket === 'dms'"
          :messages="content[current]"
          @checkpoint="emit('checkpoint')"
          @undo="emit('undo')"
          @remove="removeTalk"
        />
        <div v-else-if="isTalks" class="seed-phone">
          <p class="nothing">{{ t('phoneSeed.noTalk') }}</p>
        </div>
        <SeedFeed
          v-else
          :key="bucket"
          :bucket="bucket"
          :items="content"
          @checkpoint="emit('checkpoint')"
          @undo="emit('undo')"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
// What the phone already holds before the first chapter (project.seed), shown
// as the player will find it.
import { computed } from 'vue'
import { Notify } from 'quasar'
import { ENTRY_TYPE_APP } from '@/engine/apps/appIds'
import PickMenu from '@/editor/components/PickMenu.vue'
import SeedFeed from '@/editor/components/SeedFeed.vue'
import SeedTalk from '@/editor/components/SeedTalk.vue'
import { useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({
  // 'messages', 'dms', 'posts', 'reels' or 'photos'.
  bucket: { type: String, required: true },
  // The conversation open in the first two; '' for the first one.
  talk: { type: String, default: '' },
})
// `show`: (bucket, talk). `checkpoint`: what was done so far is a step of its
// own for undo.
const emit = defineEmits(['show', 'checkpoint', 'undo'])
const text = useFlowText()
const t = text.t

const BUCKETS = {
  messages: { icon: 'sms', type: 'message' },
  dms: { icon: 'send', type: 'dm' },
  posts: { icon: 'dynamic_feed', type: 'post' },
  reels: { icon: 'movie', type: 'reel' },
  photos: { icon: 'photo', type: 'photo' },
}

const seed = computed(() => text.story.project.seed)
const content = computed(() => seed.value[props.bucket])
const isTalks = computed(() => !Array.isArray(content.value))
const filled = (talks) => Object.keys(talks).filter((id) => talks[id]?.length)

const buckets = computed(() =>
  Object.entries(BUCKETS).map(([id, { icon }]) => ({
    id,
    icon,
    name: t(`phoneSeed.${id}`, { app: text.story.gameConfig.socialAppName || 'Pixly' }),
    count: Array.isArray(seed.value[id]) ? seed.value[id].length : filled(seed.value[id]).length,
  })),
)
const hiddenApp = computed(
  () => !text.story.enabledAppIds.includes(ENTRY_TYPE_APP[BUCKETS[props.bucket].type]),
)

// An open conversation stays listed once emptied, to be written again.
const talkIds = computed(() =>
  Object.keys(content.value).filter((id) => content.value[id]?.length || id === props.talk),
)
const current = computed(() =>
  talkIds.value.includes(props.talk) ? props.talk : talkIds.value[0] || '',
)
const talkName = (id) => text.groupOf(id)?.name || text.personName(id)

const newTalks = computed(() => {
  const noAccount = (id) =>
    text.story.project.contacts.find((c) => c.id === id)?.hasSocial === false
  return text
    .talkOptions(props.bucket === 'messages' ? 'sms' : 'pixly')
    .filter((o) => !talkIds.value.includes(o.value))
    .filter((o) => props.bucket === 'messages' || !noAccount(o.value))
})
function createTalk(id) {
  emit('checkpoint')
  const members = text.groupOf(id)?.participants?.filter((p) => p !== 'me')
  content.value[id] = [{ from: members ? members[0] || 'me' : id, text: '', daysAgo: 1 }]
  emit('show', props.bucket, id)
}
function removeTalk() {
  const id = current.value
  const { bucket } = props
  emit('checkpoint')
  delete content.value[id]
  emit('show', props.bucket, '')
  Notify.create({
    message: t('chapterFlow.removed', { name: talkName(id) }),
    timeout: 7000,
    actions: [
      {
        label: t('chapterMap.undo'),
        color: 'primary',
        handler() {
          emit('undo')
          emit('show', bucket, id)
        },
      },
    ],
  })
}
</script>

<style scoped>
.seed-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 460px;
}

.lead {
  margin: 0 0 24px;
  color: var(--color-text-muted);
}

.seed-columns {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 32px;
  flex: 1;
  min-height: 0;
}

.seed-list {
  min-height: 0;
  overflow-y: auto;
}

.seed-list button:not(.pick-btn) {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 38px;
  padding: 6px 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.seed-list button:hover {
  background: var(--color-surface-hover);
}

.seed-list button[aria-current='true'] {
  background: var(--color-accent-tint);
  font-weight: 650;
}

/* The open conversation stands out, not the list it belongs to. */
.seed-list button[data-bucket]:has(+ .talks [data-talk]):not(:hover) {
  background: none;
}

.seed-list button span {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.seed-list small {
  color: var(--color-text-muted);
}

.talks {
  margin: 2px 0 10px 28px;
}

.seed-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  min-height: 0;
}

.off-app {
  margin: 0;
  color: var(--color-danger);
}

/* Keeps the look of the phone: this is what the player finds. */
.seed-stage :deep(.seed-phone) {
  flex: 1;
  width: 100%;
  max-width: 460px;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  border: 7px solid #08070a;
  border-radius: 34px;
  background: #15121d;
}

.seed-stage :deep(.nothing) {
  margin: 0;
  padding: 80px 24px;
  color: var(--color-text-muted);
  text-align: center;
}

.seed-stage :deep(.seed-title) {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px 14px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.13);
  background: #15121d;
  font: 650 17px var(--font-title);
}

.seed-stage :deep(.seed-actions) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 16px;
}
</style>
