<template>
  <dl class="bubble-rows">
    <template v-for="row in rows" :key="row.id">
      <dt :class="{ above: row.wide }">{{ row.label }}</dt>
      <dd :class="{ wide: row.wide }">
        <PickMenu
          v-if="row.kind === 'pick'"
          :model-value="row.value ?? null"
          :options="row.options"
          :placeholder="row.none"
          :aria-label="row.label"
          @update:model-value="row.set"
        />
        <input
          v-else-if="row.kind === 'text'"
          class="text-value"
          type="text"
          :value="row.value"
          :placeholder="row.none"
          :aria-label="row.label"
          @input="row.set($event.target.value)"
        />
        <EmojiText
          v-else-if="row.kind === 'said'"
          :model-value="row.value"
          :placeholder="row.none"
          :label="row.label"
          @update:model-value="row.set"
        />
        <div v-else-if="row.kind === 'number'" class="number">
          <input
            class="text-value"
            type="number"
            step="any"
            min="0"
            :value="row.value"
            :placeholder="row.none"
            :aria-label="row.label"
            @input="row.set(readNumber($event.target.value))"
          />
          <span v-if="row.unit && row.value !== undefined">{{ row.unit }}</span>
        </div>
        <ColorPick
          v-else-if="row.kind === 'color'"
          :model-value="row.value"
          fallback="#6a4c7d"
          :none="t('stepSettings.automatic')"
          :label="row.label"
          @update:model-value="row.set"
        />
        <AssetPick
          v-else-if="row.kind === 'file'"
          :model-value="row.value"
          :kinds="[row.accept || 'image']"
          :none="t('stepSettings.none')"
          :contact-id="row.contact"
          @update:model-value="row.set"
        />
        <SpokenLines
          v-else-if="row.kind === 'lines'"
          :model-value="row.value"
          :who="row.who"
          :people="row.people"
          :turns="row.turns"
          :add-label="row.add"
          @update:model-value="row.set"
        />
        <ConditionSentences
          v-else-if="row.kind === 'condition'"
          :model-value="row.value || null"
          :none="t('chapterMap.always')"
          @update:model-value="row.set"
        />
        <EffectSentences
          v-else-if="row.kind === 'effects'"
          :model-value="row.value || null"
          @update:model-value="row.set"
        />
        <component :is="row.form" v-else-if="row.kind === 'form'" :entry="subject.entry" />
      </dd>
    </template>
  </dl>
  <p v-if="warning" class="note bad">{{ warning }}</p>
</template>

<script setup>
// The settings of one thing in the diagram, one line each: name on the left,
// value on the right, no form. `subject`:
//   { type: 'step' | 'choice', entry }
//   { type: 'line', entry, option? }      option: the player's own line
//   { type: 'answer', entry, option }     one answer of a choice
//   { type: 'result', entry, branch }     a gesture won ('onWin') or lost
//   { type: 'talk', entries }             a whole conversation
//   { type: 'end', chapter }              the end of the story
//   { type: 'there', bucket, entry, people }   already there at the start
//   { type: 'day', entries }              the messages of one day, moved together
// Values are written straight into the chapter; conditions are emitted, since
// they can require moving steps around (see setRequires in chapterEdit.js).
import { computed } from 'vue'
import { VFX_KINDS } from '@/engine/effects/vfxKinds'
import { hasAnyCondition } from '@/project/conditions'
import { channelOf } from '@/project/chapterFlow'
import AssetPick from '@/editor/components/AssetPick.vue'
import ColorPick from '@/editor/components/ColorPick.vue'
import ConditionSentences from '@/editor/components/ConditionSentences.vue'
import EffectSentences from '@/editor/components/EffectSentences.vue'
import EmojiText from '@/editor/components/EmojiText.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import SpokenLines from '@/editor/components/SpokenLines.vue'
import { useAppName } from '@/editor/composables/useAppName'
import { STEP_FORMS } from '@/editor/utils/entryTypes'
import { channelValue, parseChannel, useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({ subject: { type: Object, required: true } })
const emit = defineEmits(['requires'])
const text = useFlowText()
const { t, story } = text
const appName = useAppName()

const readNumber = (raw) => (raw === '' ? undefined : Number(raw))
const label = (id) => t(`stepSettings.${id}`)

// ---- kinds of line. `key` is where the value lives in `target`.
function line(kind, id, target, key, more = {}) {
  return {
    kind,
    id,
    label: label(id),
    value: target[key],
    set: (value) => (target[key] = value),
    none: t('stepSettings.none'),
    ...more,
  }
}
const choices = (values, key) => values.map((value) => ({ value, label: t(`${key}.${value}`) }))

// Written in seconds, stored in milliseconds.
function seconds(id, target, key, { none, fallback } = {}) {
  const stored = target[key] ?? fallback
  return line('number', id, target, key, {
    value: stored === undefined || stored === null ? undefined : stored / 1000,
    set: (n) => (target[key] = n === undefined ? fallback : Math.round(n * 1000)),
    unit: 's',
    none,
  })
}
const wait = (entry) =>
  line('pick', 'next', entry, 'blocking', {
    value: entry.blocking === false ? 'along' : 'wait',
    set: (v) => (entry.blocking = v === 'along' ? false : undefined),
    options: choices(['wait', 'along'], 'stepSettings.waits'),
  })
const startStop = (entry) =>
  line('pick', 'action', entry, 'mode', {
    value: entry.mode || 'start',
    options: choices(['start', 'stop'], 'stepSettings.modes'),
  })
const effect = (id, entry, key) =>
  line('pick', id, entry, key, {
    value: entry[key] || 'glitch',
    options: choices(VFX_KINDS, 'entries.vfx.kinds'),
  })
const person = (id, entry, key, withPlayer = false) =>
  line('pick', id, entry, key, { options: text.peopleOptions(withPlayer) })
const condition = (target, id = 'onlyIf') =>
  line('condition', id, target, 'requires', { set: (value) => emit('requires', value) })
const consequences = (target, empty) =>
  line('effects', 'effects', target, 'effects', {
    wide: true,
    set: (v) => (target.effects = v || empty),
  })

const firstContact = () => text.peopleOptions()[0]?.value
function comments(entry) {
  return [
    line('number', 'likes', entry, 'likes', { none: t('stepSettings.random') }),
    line('lines', 'comments', entry, 'comments', {
      wide: true,
      who: 'author',
      people: text.peopleOptions(true),
      turns: [firstContact(), firstContact()],
      add: t('stepSettings.addComment'),
    }),
    line('number', 'commentsCount', entry, 'commentsCount', {
      none: t('stepSettings.realCount', { n: entry.comments?.length || 0 }),
    }),
  ]
}

// ---- where a time jump can land
function landing(entry) {
  const apps = story.orderedApps.map((app) => ({
    value: app.id,
    label: appName(app),
  }))
  const chat = { messages: 'sms', social: 'pixly' }[entry.landApp] || entry.landApp
  const talks = ['sms', 'pixly', ...text.customChats.value].includes(chat)
  return [
    line('pick', 'landApp', entry, 'landApp', {
      value: entry.landApp || '',
      options: [{ value: '', label: t('stepSettings.lockScreen') }, ...apps],
      set(app) {
        entry.landApp = app || undefined
        entry.landThread = undefined
      },
    }),
    talks &&
      line('pick', 'landThread', entry, 'landThread', {
        value: entry.landThread || '',
        options: [{ value: '', label: t('stepSettings.none') }, ...text.talkOptions(chat)],
        set: (id) => (entry.landThread = id || undefined),
      }),
    // Landing on an app never shows the lock screen: nothing to wait for.
    !entry.landApp && wait(entry),
  ]
}

// ---- what is there before the story (project.seed)
const daysBefore = (value, set) => ({
  kind: 'number',
  id: 'when',
  label: label('when'),
  value,
  set,
  unit: t('stepSettings.daysUnit'),
  none: '1',
})
function there({ bucket, entry, people }) {
  const from = (key) => line('pick', 'from', entry, key, { options: people })
  const image = (key, contact) =>
    line('file', 'image', entry, key, {
      contact,
      set: (path) => (entry[key] = path || (key === 'image' ? undefined : '')),
    })
  const when = daysBefore(entry.ts ? undefined : entry.daysAgo, (n) => {
    entry.daysAgo = n
    // A date written by hand would win over it.
    if (entry.ts) delete entry.ts
  })
  return {
    messages: () => [from('from'), when, image('image', entry.from)],
    posts: () => [from('author'), when, image('image', entry.author), ...comments(entry)],
    reels: () => [
      from('author'),
      when,
      image('media', entry.author),
      line('text', 'track', entry, 'music'),
      ...comments(entry),
    ],
    photos: () => [from('from'), image('url', entry.from)],
  }[bucket]()
}
// Keeps the time between two messages of the same day.
function day(entries) {
  const at = Math.round(entries[0].daysAgo ?? 1)
  return daysBefore(at, (n) => {
    if (n === undefined) return
    for (const m of entries) m.daysAgo = Math.max(0, +((m.daysAgo ?? 1) + n - at).toFixed(3))
  })
}

const STEPS = {
  post: (e) => [
    person('from', e, 'author', true),
    line('file', 'image', e, 'image', { contact: e.author }),
    line('said', 'caption', e, 'content'),
    ...comments(e),
    line('text', 'mark', e, 'id', { set: (v) => (e.id = v.trim() || undefined) }),
  ],
  photo: (e) => [
    person('from', e, 'from', true),
    line('file', 'image', e, 'url', { contact: e.from, set: (v) => (e.url = v || '') }),
    line('said', 'caption', e, 'caption'),
  ],
  story: (e) => [
    person('from', e, 'contact'),
    line('file', 'image', e, 'media', { contact: e.contact }),
    line('text', 'emoji', e, 'emoji', { none: '✨' }),
    line('color', 'background', e, 'bg'),
    line('said', 'caption', e, 'caption'),
  ],
  reel: (e) => [
    person('from', e, 'author', true),
    line('file', 'image', e, 'media', { contact: e.author, set: (v) => (e.media = v || '') }),
    line('said', 'caption', e, 'caption'),
    line('text', 'track', e, 'music'),
    ...comments(e),
  ],
  call: (e) => [
    person('caller', e, 'contact'),
    line('lines', 'script', e, 'script', {
      wide: true,
      people: text.peopleOptions(true),
      turns: [e.contact, 'me'],
      add: t('stepSettings.addLine'),
    }),
  ],
  effect: (e) => [consequences(e, {})],
  vfx: (e) => [
    startStop(e),
    ...(e.mode === 'stop'
      ? []
      : [
          effect('effect', e, 'effect'),
          seconds('duration', e, 'duration', { none: t('chapterFlow.untilStopped') }),
        ]),
  ],
  music: (e) => [
    startStop(e),
    ...(e.mode === 'stop'
      ? []
      : [
          line('file', 'track', e, 'track', { accept: 'audio', set: (v) => (e.track = v || '') }),
          line('text', 'shownTitle', e, 'title'),
          line('pick', 'loop', e, 'loop', {
            value: e.loop !== false,
            options: [
              { value: true, label: t('conditions.op.yes') },
              { value: false, label: t('conditions.op.no') },
            ],
          }),
          line('number', 'volume', e, 'volume', {
            value: e.volume ?? 100,
            unit: '%',
            set: (n) => (e.volume = Math.min(100, n ?? 100)),
          }),
        ]),
    seconds('fade', e, 'fade', { none: t('stepSettings.none') }),
  ],
  timeskip: (e) => [
    line('said', 'caption', e, 'label'),
    line('text', 'clock', e, 'clock', { none: t('stepSettings.unchanged') }),
    line('text', 'date', e, 'date', { none: t('stepSettings.unchanged') }),
    ...landing(e),
  ],
  hallucination: (e) => [
    line('lines', 'fakeMessages', e, 'messages', {
      wide: true,
      people: text.peopleOptions(true),
      turns: [firstContact(), 'me'],
      add: t('stepSettings.addMessage'),
    }),
    effect('enterEffect', e, 'enterEffect'),
    effect('exitEffect', e, 'exitEffect'),
    wait(e),
  ],
  fakeTyping(e) {
    const dm = e.mode === 'dm'
    const group = dm && text.groupOf(e.thread)
    return [
      line('pick', 'conversation', e, 'thread', {
        value: channelValue({ app: dm ? 'pixly' : 'sms', with: dm ? e.thread : e.contact }),
        options: text.phoneChannelOptions.value,
        set(value) {
          const channel = parseChannel(value)
          const isGroup = text.groupOf(channel.with)
          e.mode = channel.app === 'pixly' ? 'dm' : 'sms'
          if (channel.app === 'pixly') {
            e.thread = channel.with
            if (!isGroup) e.from = channel.with
            else if (!isGroup.participants?.includes(e.from)) {
              e.from = isGroup.participants?.find((id) => id !== 'me') || firstContact()
            }
          } else e.contact = channel.with
        },
      }),
      group && person('from', e, 'from'),
      seconds('lasts', e, 'duration', { fallback: 2000 }),
    ]
  },
  pause: (e) => [seconds('waits_for', e, 'duration', { fallback: 1000 })],
  interaction: (e) => [
    line('pick', 'gesture', e, 'interactionId', {
      none: t('chapterFlow.noGesture'),
      options: (story.project?.gameConfig?.interactions || []).map((g) => ({
        value: g.id,
        label: g.name || g.id,
      })),
    }),
    wait(e),
  ],
  email: (e) => [
    line('text', 'from', e, 'fromName'),
    line('text', 'address', e, 'fromEmail'),
    line('said', 'mailSubject', e, 'subject'),
    line('said', 'mailBody', e, 'text', { wide: true }),
  ],
}

const rows = computed(() => {
  const { type, entry, option, branch, entries, chapter } = props.subject
  const list = {
    there: () => there(props.subject),
    day: () => [day(entries)],
    // A step brought by another app has its own form.
    step: () => [
      ...(STEPS[entry.type]?.(entry) || [
        { kind: 'form', id: 'form', label: '', form: STEP_FORMS[entry.type], wide: true },
      ]),
      condition(entry),
    ],
    choice: () => [condition(entry)],
    talk: () => [condition(entries[0])],
    line: () =>
      option
        ? [
            line('said', 'question', entry, 'prompt', { none: t('effectEdit.none') }),
            condition(entry),
            hasAnyCondition(option.requires) && offeredIf(option),
            consequences(option),
          ]
        : [
            text.groupOf(channelOf(entry).with) && person('from', entry, 'from'),
            line('file', 'image', entry, 'image', {
              contact: entry.type === 'message' ? entry.contact : entry.from,
            }),
            entry.from !== 'me' &&
              seconds('vanishes', entry, 'deleteAfter', { none: t('stepSettings.never') }),
            condition(entry),
          ],
    answer: () => [offeredIf(option), consequences(option)],
    result: () => [
      line('effects', 'effects', entry[branch] || {}, 'effects', {
        wide: true,
        set: (v) => ((entry[branch] ??= {}), (entry[branch].effects = v)),
      }),
    ],
    end: () =>
      [
        ['text', 'endTitle', 'title'],
        ['said', 'endText', 'text'],
        ['file', 'image', 'image'],
      ].map(([kind, id, key]) =>
        line(kind, id, chapter.endScreen || {}, key, {
          none: t(key === 'title' ? 'chapterMap.defaultEnd' : 'stepSettings.none'),
          set(value) {
            chapter.endScreen ??= {}
            chapter.endScreen[key] = value
          },
        }),
      ),
  }[type]()
  return list.filter(Boolean)
})

function offeredIf(option) {
  return line('condition', 'offeredIf', option, 'requires', {
    set: (v) => (option.requires = v || undefined),
  })
}

// The engine keeps only the answers whose condition holds: with none left,
// the story can go no further.
const warning = computed(() => {
  const { type, entry } = props.subject
  if (type !== 'answer' && type !== 'line') return ''
  return entry.options?.length && entry.options.every((o) => hasAnyCondition(o.requires))
    ? t('stepSettings.mayBlock')
    : ''
})
</script>

<style scoped>
/* Long contents take the whole width, under their name. */
.above,
.wide {
  grid-column: 1 / -1;
}

.above {
  padding-bottom: 0;
}

.number {
  display: flex;
  align-items: center;
  gap: 4px;
}

.number .text-value {
  flex: 1;
}

.number:has(span) .text-value {
  flex: 0 1 90px;
}

.number span {
  color: var(--color-text-muted);
}
</style>
