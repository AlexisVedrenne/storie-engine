<template>
  <div ref="phoneRef" class="seed-phone">
    <div class="seed-title">
      {{ isPhotos ? t('phoneSeed.photos') : text.story.gameConfig.socialAppName || 'Pixly' }}
    </div>
    <p v-if="!shown.length" class="nothing">{{ t('phoneSeed.nothing') }}</p>
    <div :class="isPhotos ? 'photos' : 'posts'">
      <article v-for="(item, i) in shown" :key="i" :data-item="i">
        <header>
          <template v-if="!isPhotos">
            <AppAvatar
              :name="text.personName(item.author)"
              :color="contactOf(item.author)?.color"
              :image="contactOf(item.author)?.socialAvatar || ''"
              :size="30"
            />
            <button type="button" class="who" @click="openSettings(item)">
              <b class="ellipsis">{{ handle(item.author) }}</b>
              <small>{{ item.ts || daysAgo(item.daysAgo) }}</small>
            </button>
          </template>
          <button v-else type="button" class="who" @click="openSettings(item)">
            <small class="ellipsis">{{
              t('chapterFlow.from', { name: text.personName(item.from) })
            }}</small>
          </button>
          <button
            type="button"
            class="more"
            :aria-label="t('chapterFlow.stepOptions')"
            @click="openMenu($event.currentTarget, item)"
          >
            <q-icon name="more_horiz" size="18px" />
          </button>
        </header>
        <AssetPick
          bare
          class="picture"
          :model-value="item[IMAGE]"
          :none="t('phoneSeed.pickImage')"
          :label="t('phoneSeed.pickImage')"
          :contact-id="item.author || item.from"
          @update:model-value="
            (path) => (item[IMAGE] = path || (bucket === 'posts' ? undefined : ''))
          "
        >
          <img
            v-if="item[IMAGE]"
            :src="resolveAssetUrl(item[IMAGE])"
            :class="{ tall: bucket === 'reels' }"
            loading="lazy"
            alt=""
          />
          <span v-else class="no-picture">{{ t('phoneSeed.pickImage') }}</span>
        </AssetPick>
        <FlowText
          v-model="item[CAPTION]"
          class="caption"
          :placeholder="t('phoneSeed.caption')"
          :aria-label="t('phoneSeed.caption')"
        />
        <button v-if="!isPhotos" type="button" class="numbers" @click="openSettings(item)">
          {{ numbers(item) }}
        </button>
      </article>
    </div>
    <FlowPopup ref="popupRef" :nodes="shown" />
  </div>
  <div class="seed-actions">
    <button type="button" class="add" @click="add">{{ t(`phoneSeed.add.${bucket}`) }}</button>
  </div>
</template>

<script setup>
// The posts, short videos or photos that were there before the story, as the
// player scrolls through them: the last of the list comes first.
import { computed, nextTick, ref } from 'vue'
import { Notify } from 'quasar'
import { resolveAssetUrl } from '@/engine/assets'
import AppAvatar from '@/components/phone/AppAvatar.vue'
import AssetPick from '@/editor/components/AssetPick.vue'
import FlowPopup from '@/editor/components/FlowPopup.vue'
import FlowText from '@/editor/components/FlowText.vue'
import { useDaysAgo } from '@/editor/composables/useDaysAgo'
import { useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({
  // 'posts', 'reels' or 'photos'.
  bucket: { type: String, required: true },
  items: { type: Array, required: true },
})
const emit = defineEmits(['checkpoint', 'undo'])
const text = useFlowText()
const t = text.t
const daysAgo = useDaysAgo()

// Where each kind keeps the same things.
const IMAGE = { posts: 'image', reels: 'media', photos: 'url' }[props.bucket]
const CAPTION = props.bucket === 'posts' ? 'content' : 'caption'
const WHO = props.bucket === 'photos' ? 'from' : 'author'
const isPhotos = props.bucket === 'photos'

const shown = computed(() => [...props.items].reverse())
const contactOf = (id) => text.story.project.contacts.find((c) => c.id === id)
const handle = (id) =>
  id !== 'me' && contactOf(id) ? text.story.socialHandle(contactOf(id)) : text.personName(id)

function numbers(item) {
  const n = item.commentsCount ?? item.comments?.length ?? 0
  const likes =
    item.likes === undefined ? t('phoneSeed.randomLikes') : t('phoneSeed.likes', { n: item.likes })
  return `${likes}, ${t(n > 1 ? 'phoneSeed.comments' : 'phoneSeed.comment', { n })}`
}

const phoneRef = ref(null)
const popupRef = ref(null)
const find = (item) =>
  phoneRef.value?.querySelector(`[data-item="${shown.value.indexOf(item)}"] header`)
const nameOf = (item) =>
  t('phoneSeed.itemOf', {
    kind: t(`phoneSeed.one.${props.bucket}`),
    name: text.personName(item[WHO]),
  })

const openSettings = (item) =>
  popupRef.value.openSettings(() => find(item), nameOf(item), {
    type: 'there',
    bucket: props.bucket,
    entry: item,
    people: text.peopleOptions(true),
  })

async function add() {
  emit('checkpoint')
  const last = props.items[props.items.length - 1]
  const who = last?.[WHO] || text.peopleOptions()[0]?.value || 'me'
  props.items.push(
    isPhotos ? { from: who, url: '', caption: '' } : { author: who, [CAPTION]: '', daysAgo: 1 },
  )
  await nextTick()
  phoneRef.value.scrollTop = 0
  phoneRef.value.querySelector('[data-item="0"] textarea').focus()
}
// Shown in reverse: going up on screen is going down in the list.
function move(item, by) {
  const at = props.items.indexOf(item)
  emit('checkpoint')
  props.items.splice(at - by, 0, ...props.items.splice(at, 1))
}
function remove(item) {
  const name = nameOf(item)
  emit('checkpoint')
  props.items.splice(props.items.indexOf(item), 1)
  Notify.create({
    message: t('chapterFlow.removed', { name }),
    timeout: 7000,
    actions: [{ label: t('chapterMap.undo'), color: 'primary', handler: () => emit('undo') }],
  })
}
function openMenu(el, item) {
  const i = shown.value.indexOf(item)
  popupRef.value.openMenu(el, [
    { icon: 'tune', label: t('chapterFlow.settings'), run: () => openSettings(item) },
    i > 0 && { icon: 'arrow_upward', label: t('chapterFlow.moveUp'), run: () => move(item, -1) },
    i < shown.value.length - 1 && {
      icon: 'arrow_downward',
      label: t('chapterFlow.moveDown'),
      run: () => move(item, 1),
    },
    { icon: 'delete', label: t('common.delete'), danger: true, run: () => remove(item) },
  ])
}
</script>

<style scoped>
.posts {
  display: grid;
  gap: 22px;
  padding: 12px 0 24px;
}

.photos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 12px;
  padding: 12px;
}

header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
}

.photos header {
  padding: 0;
}

.who {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  padding: 2px 6px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.who b,
.who small {
  max-width: 100%;
}

small,
.numbers {
  color: var(--color-text-muted);
}

.more {
  padding: 3px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
}

.who:hover,
.more:hover,
.numbers:hover {
  background: rgba(255, 255, 255, 0.08);
}

.picture {
  display: block;
}

.picture :deep(.pick-btn) {
  display: block;
  width: 100%;
  padding: 0;
  border-radius: 0;
}

.picture img {
  display: block;
  width: 100%;
  max-height: 420px;
  object-fit: cover;
}

.picture img.tall {
  aspect-ratio: 9 / 14;
  max-height: none;
}

.photos .picture img,
.photos .no-picture {
  aspect-ratio: 1;
}

.no-picture {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 110px;
  margin: 0 10px;
  border: 2px dashed var(--color-border);
  border-radius: 12px;
  color: var(--color-text-muted);
  font-weight: 400;
}

.photos .no-picture {
  margin: 0;
}

.caption {
  width: calc(100% - 20px);
  margin: 6px 10px 0;
  padding: 3px 6px;
}

.photos .caption {
  width: 100%;
  margin: 4px 0 0;
}

.caption:hover {
  background: rgba(255, 255, 255, 0.08);
}

.numbers {
  margin: 2px 10px 0;
  padding: 2px 6px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: var(--text-sm);
  cursor: pointer;
}

.add {
  min-height: 40px;
  padding: 0 20px;
  border: 0;
  border-radius: 99px;
  background: var(--color-accent);
  color: var(--color-on-accent);
  font: inherit;
  font-weight: 650;
  cursor: pointer;
}
</style>
