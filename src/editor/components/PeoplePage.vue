<template>
  <div ref="pageRef" class="people-page">
    <!-- everyone -->
    <div v-if="!person" class="people-grid-page">
      <div class="cards">
        <button
          v-for="c in contacts"
          :key="c.id"
          type="button"
          class="person-card"
          @click="emit('open', 'contacts', contacts.indexOf(c))"
        >
          <AppAvatar
            :name="nameOf(c)"
            :color="c.color || FALLBACK"
            :image="c.avatar || c.socialAvatar || ''"
            :size="72"
          />
          <b class="ellipsis">{{ nameOf(c) }}</b>
          <small>{{ countText(c.id) }}</small>
          <small class="ellipsis">{{
            c.id === 'me'
              ? t('people.holdsPhone')
              : c.hasSocial === false
                ? t('people.notOnPixly')
                : c.pseudo
                  ? `@${c.pseudo}`
                  : t('people.onPixly')
          }}</small>
        </button>
        <button type="button" class="person-card new" @click="createContact">
          <span>+</span>{{ t('people.newContact') }}
        </button>
      </div>

      <h2>{{ t('people.groups') }}</h2>
      <div class="cards">
        <button
          v-for="g in groups"
          :key="g.id"
          type="button"
          class="person-card"
          @click="emit('open', 'threads', groups.indexOf(g))"
        >
          <span class="stack">
            <AppAvatar
              v-for="m in membersOf(g).slice(0, 4)"
              :key="m.id"
              :name="nameOf(m)"
              :color="m.color || FALLBACK"
              :image="m.socialAvatar || ''"
              :size="52"
            />
          </span>
          <b class="ellipsis">{{ g.name || g.id }}</b>
          <small>{{ membersOf(g).map(nameOf).join(', ') || t('people.nobody') }}</small>
        </button>
        <button type="button" class="person-card new" @click="createGroup">
          <span>+</span>{{ t('people.newGroup') }}
        </button>
      </div>
    </div>

    <!-- one of them, as the player will see them -->
    <div v-else class="sheet">
      <div class="sheet-actions">
        <button v-if="!isGroup && !isMe" type="button" @click="duplicate">
          {{ t('chapterGraph.duplicate') }}
        </button>
        <button v-if="!isMe" type="button" class="danger" @click="remove">
          {{ t('common.delete') }}
        </button>
      </div>

      <div v-if="isGroup" class="halves">
        <section class="half">
          <h2>{{ t('people.inGroupChat') }}</h2>
          <div class="screen">
            <span class="stack">
              <AppAvatar
                v-for="m in membersOf(person).slice(0, 5)"
                :key="m.id"
                :name="nameOf(m)"
                :color="m.color || FALLBACK"
                :image="m.socialAvatar || ''"
                :size="56"
              />
            </span>
            <FlowText
              v-model="person.name"
              class="big-name"
              :placeholder="t('people.groupName')"
              :aria-label="t('people.groupName')"
              @keydown.enter.prevent
            />
            <SampleTalk :messages="sample('pixly')" :none="t('people.noMessage')" named />
          </div>
          <dl class="bubble-rows">
            <dt>{{ t('people.members') }}</dt>
            <dd class="members">
              <span v-for="m in membersOf(person)" :key="m.id" class="member">
                <i :style="{ background: m.color || FALLBACK }" />
                {{ nameOf(m) }}
                <button
                  type="button"
                  :aria-label="t('people.removeMember', { name: nameOf(m) })"
                  :title="t('people.removeMember', { name: nameOf(m) })"
                  @click="person.participants = person.participants.filter((id) => id !== m.id)"
                >
                  <q-icon name="close" size="14px" />
                </button>
              </span>
              <PickMenu
                v-if="newMembers.length"
                soft
                :options="newMembers"
                :placeholder="t('people.addMember')"
                @update:model-value="
                  (id) => (person.participants = [...(person.participants || ['me']), id])
                "
              />
            </dd>
          </dl>
          <p class="note">{{ t('people.groupNote') }}</p>
        </section>
      </div>

      <div v-else class="halves">
        <section class="half">
          <h2>{{ isMe ? t('chapterFlow.player') : t('people.inMessages') }}</h2>
          <div class="screen">
            <template v-if="isMe">
              <AppAvatar :name="nameOf(person)" color="#8e8796" :size="92" />
              <p class="empty">{{ t('people.playerNote') }}</p>
            </template>
            <template v-else>
              <AssetPick
                v-model="person.avatar"
                bare
                :none="t('people.changePhoto')"
                :label="t('people.changePhoto')"
                :contact-id="person.id"
              >
                <span class="photo">
                  <AppAvatar
                    :name="nameOf(person)"
                    :color="person.color || FALLBACK"
                    :image="person.avatar || ''"
                    :size="92"
                  />
                </span>
              </AssetPick>
              <FlowText
                v-model="person.name"
                class="big-name"
                :placeholder="t('people.name')"
                :aria-label="t('people.name')"
                @keydown.enter.prevent
              />
              <SampleTalk :messages="sample('sms')" :none="t('people.noSms')" />
            </template>
          </div>
          <dl v-if="!isMe" class="bubble-rows">
            <dt>{{ t('people.color') }}</dt>
            <dd class="colors">
              <button
                v-for="c in palette"
                :key="c"
                type="button"
                :style="{ background: c }"
                :aria-label="c"
                :aria-pressed="c === person.color"
                @click="person.color = c"
              />
              <label :title="t('people.otherColor')">
                <input
                  type="color"
                  :value="person.color || FALLBACK"
                  :aria-label="t('people.otherColor')"
                  @change="person.color = $event.target.value"
                />
              </label>
            </dd>
          </dl>
        </section>

        <section class="half">
          <h2>{{ t('people.onPixly') }}</h2>
          <div class="screen">
            <template v-if="person.hasSocial !== false">
              <AssetPick
                v-model="person.socialAvatar"
                bare
                :none="t('people.changePhoto')"
                :label="t('people.changePixlyPhoto')"
                :contact-id="person.id"
                :same-as="
                  person.avatar ? { path: person.avatar, label: t('people.samePhoto') } : null
                "
              >
                <span class="photo">
                  <AppAvatar
                    :name="nameOf(person)"
                    :color="isMe ? '#8e8796' : person.color || FALLBACK"
                    :image="person.socialAvatar || ''"
                    :size="92"
                  />
                </span>
              </AssetPick>
              <FlowText
                v-if="!isMe"
                v-model="person.pseudo"
                class="big-name"
                :placeholder="t('people.pseudo')"
                :aria-label="t('people.pseudo')"
                @keydown.enter.prevent
              />
              <div class="stats">
                <label v-for="key in ['followers', 'following']" :key="key">
                  <input
                    type="number"
                    min="0"
                    :value="person[key]"
                    :placeholder="t('stepSettings.random')"
                    @input="
                      person[key] =
                        $event.target.value === '' ? undefined : Number($event.target.value)
                    "
                  />
                  {{ t(`people.${key}`) }}
                </label>
              </div>
              <FlowText
                v-model="person.bio"
                class="bio"
                :placeholder="t('people.addBio')"
                :aria-label="t('people.bio')"
              />
            </template>
            <div v-else class="empty">
              {{ t('people.noAccount') }}
              <button type="button" @click="person.hasSocial = undefined">
                {{ t('people.createAccount') }}
              </button>
            </div>
          </div>
          <dl v-if="!isMe && person.hasSocial !== false" class="bubble-rows">
            <dt>{{ t('people.atStart') }}</dt>
            <dd>
              <PickMenu
                :model-value="person.followedByDefault !== false"
                :options="[
                  { value: true, label: t('people.followed') },
                  { value: false, label: t('people.notFollowed') },
                ]"
                @update:model-value="(v) => (person.followedByDefault = v ? undefined : false)"
              />
            </dd>
            <dt>{{ t('people.account') }}</dt>
            <dd>
              <PickMenu
                :model-value="true"
                :options="[
                  { value: true, label: t('people.hasAccount') },
                  { value: false, label: t('people.hasNoAccount') },
                ]"
                @update:model-value="(v) => (person.hasSocial = v ? undefined : false)"
              />
            </dd>
          </dl>
        </section>
      </div>

      <section ref="usesRef" class="uses" :class="{ flash }">
        <h2>{{ t('people.whereUsed', { name: isGroup ? person.name : nameOf(person) }) }}</h2>
        <p v-if="!uses.length" class="note">{{ t('people.unused') }}</p>
        <div v-else class="use-list">
          <button v-for="(use, i) in uses" :key="i" type="button" @click="emit('follow', use)">
            <span class="ellipsis">{{ useText(use).name }}</span>
            <small class="ellipsis">{{ useText(use).detail }}</small>
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
// The characters and the Pixly groups: a card each, then a sheet edited right
// on what the player will see (see docs/prototypes/characters-page.html).
import { computed, nextTick, ref, watch } from 'vue'
import { Dialog, Notify } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import { firstMessages, messageCounts, personUses } from '@/project/personUses'
import AppAvatar from '@/components/phone/AppAvatar.vue'
import AssetPick from '@/editor/components/AssetPick.vue'
import FlowText from '@/editor/components/FlowText.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import SampleTalk from '@/editor/components/SampleTalk.vue'
import { uniqueId } from '@/editor/utils/uniqueId'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  // 'contacts' or 'threads', and which one (null: everyone).
  list: { type: String, required: true },
  index: { type: Number, default: null },
})
// `open`: (list, index | null). `follow`: one of personUses(). `checkpoint`:
// what was done so far is a step of its own for undo.
const emit = defineEmits(['open', 'follow', 'checkpoint', 'undo'])
const { t } = useEditorI18n()
const story = useStoryStore()

const FALLBACK = '#999999'
// Dark enough for the white initials shown on them.
const PALETTE = [
  '#c2185b',
  '#8e44ad',
  '#5c6bc0',
  '#146eb7',
  '#00838f',
  '#2e7d32',
  '#827717',
  '#b26a00',
  '#c0392b',
  '#795548',
  '#607d8b',
]

const pageRef = ref(null)
watch(
  () => [props.list, props.index],
  () => (pageRef.value.scrollTop = 0),
  { flush: 'post' },
)

const contacts = computed(() => story.project.contacts)
const groups = computed(() => story.project.threads)
const isGroup = computed(() => props.list === 'threads')
const person = computed(() =>
  props.index === null ? null : (isGroup.value ? groups : contacts).value[props.index] || null,
)
const isMe = computed(() => !isGroup.value && person.value?.id === 'me')
const nameOf = (c) => (c.id === 'me' ? t('chapterFlow.player') : c.name || c.id)
const contactOf = (id) => contacts.value.find((c) => c.id === id) || { id, name: id }

const counts = computed(() => (person.value ? {} : messageCounts(story.project)))
function countText(id) {
  const n = counts.value[id]
  if (!n) return t('people.noMessage')
  return t(n > 1 ? 'chapterFlow.messages' : 'chapterFlow.message', { n })
}

// ---- groups: the player is always one of them, and not worth repeating
const membersOf = (g) => (g.participants || []).filter((id) => id !== 'me').map(contactOf)
const newMembers = computed(() =>
  contacts.value
    .filter((c) => c.id !== 'me' && !person.value.participants?.includes(c.id))
    .map((c) => ({ value: c.id, label: nameOf(c), color: c.color })),
)

const palette = computed(() => {
  const { color } = person.value
  return color && !PALETTE.includes(color) ? [color, ...PALETTE] : PALETTE
})

const sample = (app) =>
  firstMessages(story.project, app, person.value.id).map((m) => ({
    ...m,
    name: nameOf(contactOf(m.from)),
  }))

// ---- where it is used
const uses = computed(() => personUses(story.project, person.value.id))
function useText(use) {
  const times = t(use.count > 1 ? 'people.times' : 'people.once', { n: use.count })
  if (use.kind === 'chapter') {
    return { name: use.scene || use.label, detail: use.scene ? `${use.label}, ${times}` : times }
  }
  return {
    name:
      use.kind === 'seed'
        ? t(`people.seed.${use.bucket}`)
        : use.label || t('people.place.settings'),
    detail: t(`people.place.${use.kind}`),
  }
}

// ---- create, duplicate, delete
function askName(title, placeholder, done) {
  Dialog.create({
    title,
    prompt: { model: '', type: 'text', label: placeholder, isValid: (v) => !!v.trim() },
    cancel: true,
  }).onOk((name) => done(name.trim()))
}
// Contacts and groups share their ids: a private conversation is named after
// the contact.
const newId = (name) =>
  uniqueId(
    name,
    [...contacts.value, ...groups.value].map((x) => x.id),
    'perso',
  )

// The list must be the one on screen before it changes: that is the one being
// watched for saving and undo.
async function add(list, item) {
  emit('open', list, null)
  await nextTick()
  emit('checkpoint')
  const target = (list === 'threads' ? groups : contacts).value
  target.push(item)
  emit('open', list, target.length - 1)
}
function createContact() {
  askName(t('people.newContact'), t('people.name'), (name) => {
    const taken = contacts.value.map((c) => c.color)
    const color =
      PALETTE.find((c) => !taken.includes(c)) || PALETTE[contacts.value.length % PALETTE.length]
    add('contacts', { id: newId(name), name, color })
  })
}
function createGroup() {
  askName(t('people.newGroup'), t('people.groupName'), (name) =>
    add('threads', { id: newId(name), name, participants: ['me'], group: true }),
  )
}
function duplicate() {
  const copy = JSON.parse(JSON.stringify(person.value))
  copy.name = t('people.copyOf', { name: nameOf(person.value) })
  copy.id = newId(copy.name)
  add('contacts', copy)
}

const usesRef = ref(null)
const flash = ref(false)
function remove() {
  const name = isGroup.value ? person.value.name : nameOf(person.value)
  if (uses.value.length) {
    Notify.create({ type: 'warning', message: t('people.stillUsed', { name }) })
    usesRef.value.scrollIntoView({ block: 'center', behavior: 'smooth' })
    flash.value = true
    setTimeout(() => (flash.value = false), 1600)
    return
  }
  const list = (isGroup.value ? groups : contacts).value
  const { index } = props
  emit('checkpoint')
  emit('open', props.list, null)
  list.splice(index, 1)
  Notify.create({
    message: t('chapterFlow.removed', { name }),
    timeout: 7000,
    actions: [{ label: t('chapterMap.undo'), color: 'primary', handler: () => emit('undo') }],
  })
}
</script>

<style scoped>
.people-page {
  height: 100%;
  padding: 32px 40px 60px;
  overflow-y: auto;
  font-size: 15px;
}

h2 {
  margin: 0 0 14px;
  font: 650 19px / 1.3 var(--font-title);
  overflow-wrap: anywhere;
}

.cards + h2 {
  margin-top: 36px;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 16px;
}

.person-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-height: 190px;
  padding: 24px 14px 18px;
  border: 1px solid transparent;
  border-radius: 16px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  text-align: center;
  cursor: pointer;
}

.person-card:hover {
  background: var(--color-surface-hover);
}

.person-card b {
  max-width: 100%;
  margin-top: 12px;
  font: 650 17px var(--font-title);
}

.person-card small {
  max-width: 100%;
  color: var(--color-text-muted);
}

.person-card.new {
  justify-content: center;
  border: 2px dashed var(--color-border);
  background: none;
  color: var(--color-text-muted);
}

.person-card.new:hover {
  border-color: var(--color-accent);
  color: var(--color-text);
}

.person-card.new span {
  font-size: 30px;
  line-height: 1.2;
}

.stack {
  display: flex;
  min-height: 52px;
}

.stack > * + * {
  margin-left: -16px;
}

.stack > * {
  border: 3px solid var(--color-surface);
  box-sizing: content-box;
}

.sheet-actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  margin: -14px 0 6px;
}

.sheet-actions button,
.screen .empty button {
  padding: 6px 12px;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  cursor: pointer;
}

.sheet-actions button:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.sheet-actions .danger {
  color: var(--color-danger);
}

.halves {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 40px 9%;
}

.half {
  flex: 0 1 420px;
  min-width: 0;
}

/* Sheets keep the look of the phone: this is what the player sees. */
.screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-height: 340px;
  margin-bottom: 16px;
  padding: 24px 18px;
  border: 7px solid #08070a;
  border-radius: 34px;
  background: #15121d;
}

.screen .empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  margin: auto;
  color: var(--color-text-muted);
  text-align: center;
}

.screen .empty button {
  border: 1px solid var(--color-border);
  color: var(--color-text);
}

.photo {
  position: relative;
  display: block;
}

.photo::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
}

.photo:hover::after {
  box-shadow: inset 0 0 0 3px var(--color-accent);
}

.big-name,
.bio {
  padding: 4px 8px;
  text-align: center;
}

.big-name {
  font: 650 22px / 1.3 var(--font-title);
}

.big-name:hover,
.bio:hover {
  background: rgba(255, 255, 255, 0.08);
}

.stats {
  display: flex;
  gap: 18px;
}

.stats label {
  display: flex;
  flex-direction: column;
  align-items: center;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.stats input {
  width: 100px;
  padding: 2px 4px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text);
  font: 700 17px var(--font-ui);
  text-align: center;
  appearance: textfield;
}

.stats input::-webkit-inner-spin-button {
  display: none;
}

.stats input::placeholder {
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 400;
}

.stats input:hover {
  background: rgba(255, 255, 255, 0.08);
}

.stats input:focus {
  outline: 2px solid var(--color-accent);
}

.colors,
.members {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
}

.colors button,
.colors label {
  position: relative;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
}

.colors button[aria-pressed='true'] {
  box-shadow:
    0 0 0 2px var(--color-bg),
    0 0 0 4px var(--color-text);
}

.colors label {
  background: conic-gradient(#f88, #fd8, #8f9, #8df, #a9f, #f8c, #f88);
}

.colors input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.colors label:focus-within {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.member {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 4px 3px 8px;
  border: 1px solid var(--color-border);
  border-radius: 99px;
}

.member i {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}

.member button {
  display: flex;
  padding: 3px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
}

.member button:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.note {
  color: var(--color-text-muted);
}

.uses {
  margin-top: 40px;
  border-radius: var(--radius-lg);
  transition: box-shadow var(--transition-base);
}

.uses.flash {
  box-shadow: 0 0 0 8px var(--color-accent-tint);
}

.use-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  column-gap: 24px;
}

.use-list button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 42px;
  padding: 6px 10px;
  border: 0;
  border-bottom: 1px solid var(--color-border);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.use-list button:hover {
  background: var(--color-surface-hover);
}

.use-list small {
  flex-shrink: 0;
  max-width: 60%;
  color: var(--color-text-muted);
  font-weight: 400;
}
</style>
