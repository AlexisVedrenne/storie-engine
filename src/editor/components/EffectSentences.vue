<template>
  <div class="sentences">
    <div v-for="(row, i) in rows" :key="i" class="sentence">
      <!-- what the game remembers -->
      <template v-if="row.kind === 'flag'">
        <PickMenu
          :model-value="`flag:${row.key}`"
          :options="infoOptions(row.key)"
          @update:model-value="(v) => rename(i, v)"
          >{{ flagName(row.key) }}</PickMenu
        >
        <PickMenu
          :model-value="row.op"
          :options="FLAG_OPS"
          :aria-label="t('effectEdit.change')"
          @update:model-value="(op) => setFlagOp(i, op)"
        />
        <input
          v-if="row.a !== undefined"
          class="value"
          type="number"
          step="any"
          :value="row.a"
          :aria-label="t('conditions.value')"
          @change="(e) => setAmount(i, e.target.value)"
        />
      </template>

      <!-- lists -->
      <template v-else-if="row.kind === 'list'">
        <span class="name">{{ row.op.flagKey }}</span>
        <PickMenu
          :model-value="row.op.mode || 'add'"
          :options="LIST_MODES"
          :aria-label="t('effectEdit.change')"
          @update:model-value="(mode) => patchOp(i, { mode })"
        />
        <input
          v-if="row.op.mode !== 'remove'"
          class="value text"
          type="text"
          :value="row.op.value"
          :placeholder="t('effectEdit.itemValue')"
          :aria-label="t('effectEdit.itemValue')"
          @change="(e) => patchOp(i, { value: readValue(row.op, e.target.value) })"
        />
        <input
          class="value text"
          type="text"
          :value="row.op.itemKey"
          :placeholder="t(needsKey(row.op) ? 'effectEdit.itemKey' : 'effectEdit.itemKeyOptional')"
          :aria-label="t('effectEdit.itemKey')"
          @change="(e) => patchOp(i, { itemKey: e.target.value.trim() || undefined })"
        />
      </template>

      <!-- records -->
      <template v-else-if="row.kind === 'record'">
        <span class="name">{{ schemaOf(row.op)?.label || row.op.schemaId }}</span>
        <PickMenu
          :model-value="row.op.mode || 'set'"
          :options="recordModes(row.op)"
          :aria-label="t('effectEdit.change')"
          @update:model-value="(mode) => patchOp(i, { mode })"
        />
        <input
          class="value text"
          type="text"
          :value="row.op.entityId"
          :placeholder="
            t(
              ['set', 'collectionAdd'].includes(row.op.mode || 'set')
                ? 'effectEdit.newRecord'
                : 'effectEdit.recordId',
            )
          "
          :aria-label="t('effectEdit.recordId')"
          @change="(e) => patchOp(i, { entityId: e.target.value.trim() || undefined })"
        />
        <template v-if="(row.op.mode || '').startsWith('collection')">
          <PickMenu
            :model-value="row.op.fieldKey"
            :options="listFields(row.op)"
            :placeholder="t('conditions.choose')"
            @update:model-value="(fieldKey) => patchOp(i, { fieldKey })"
          />
          <input
            v-if="row.op.mode !== 'collectionRemove'"
            class="value text"
            type="text"
            :value="row.op.value"
            :placeholder="t('effectEdit.itemValue')"
            :aria-label="t('effectEdit.itemValue')"
            @change="(e) => patchOp(i, { value: readValue(row.op, e.target.value) })"
          />
          <input
            class="value text"
            type="text"
            :value="row.op.itemKey"
            :placeholder="t(needsKey(row.op) ? 'effectEdit.itemKey' : 'effectEdit.itemKeyOptional')"
            :aria-label="t('effectEdit.itemKey')"
            @change="(e) => patchOp(i, { itemKey: e.target.value.trim() || undefined })"
          />
        </template>
        <div v-else-if="(row.op.mode || 'set') === 'set'" class="fields">
          <EntityFieldInput
            v-for="field in schemaOf(row.op)?.fields || []"
            :key="field.key"
            :field="field"
            :model-value="row.op.fields?.[field.key]"
            @update:model-value="
              (v) => patchOp(i, { fields: { ...row.op.fields, [field.key]: v } })
            "
          />
        </div>
      </template>

      <!-- Pixly -->
      <span v-else-if="row.kind === 'newFollower'" class="name">{{
        t('effectText.newFollower', { name: contactName(row.id) })
      }}</span>
      <template v-else-if="row.kind !== 'phone'">
        <span class="name">{{ t(`effectEdit.${row.kind}`, { name: contactName(row.id) }) }}</span>
        <input
          class="value"
          type="number"
          :value="row.a"
          :aria-label="t('conditions.value')"
          @change="(e) => patch(i, { a: Number(e.target.value) || 0 })"
        />
      </template>

      <!-- the phone itself -->
      <template v-else>
        <span class="name">{{ PHONE[row.key] ? t(`effectEdit.phone.${row.key}`) : row.key }}</span>
        <PickMenu
          v-if="row.key === 'network'"
          :model-value="row.value?.wifi ? 'wifi' : String(row.value?.signal ?? '')"
          :options="NETWORKS"
          @update:model-value="(v) => setNetwork(i, v)"
        />
        <template v-else-if="row.key === 'weather'">
          <input
            v-for="part in WEATHER"
            :key="part"
            class="value text"
            :type="part === 'temp' ? 'number' : 'text'"
            :value="row.value?.[part]"
            :placeholder="t(`effectEdit.weather.${part}`)"
            :aria-label="t(`effectEdit.weather.${part}`)"
            @change="(e) => setWeather(i, part, e.target.value)"
          />
        </template>
        <input
          v-else-if="PHONE[row.key]"
          class="value"
          :class="{ text: isMoment(row) }"
          :type="isMoment(row) ? 'text' : 'number'"
          :value="row.value"
          :placeholder="isMoment(row) ? t(`effectEdit.real.${row.key}`) : ''"
          :aria-label="t(`effectEdit.phone.${row.key}`)"
          @change="(e) => setPhone(i, e.target.value)"
        />
      </template>

      <button
        type="button"
        class="remove"
        :aria-label="t('effectEdit.remove')"
        :title="t('effectEdit.remove')"
        @click="commit(rows.filter((_, j) => j !== i))"
      >
        <q-icon name="close" size="14px" />
      </button>
    </div>

    <PickMenu
      :model-value="null"
      :options="addOptions"
      soft
      :plain="rows.length > 0"
      @update:model-value="add"
      >{{ t(rows.length ? 'effectEdit.addOther' : 'effectEdit.none') }}</PickMenu
    >
  </div>
</template>

<script setup>
// Consequences written as sentences: "[Nora trusts you] [yes]", "[Money] [goes
// up by] [5]", "Battery [12]". Same data as EffectsBuilder.vue (`effects`,
// v-model). See src/project/effects.js for the row <-> `effects` mapping.
import { computed } from 'vue'
import { Dialog } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import { collectFlags } from '@/project/collectFlags'
import { collectListKeys } from '@/project/conditions'
import { effectsToRows, rowsToEffects } from '@/project/effects'
import EntityFieldInput from '@/editor/components/EntityFieldInput.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useNewInfo } from '@/editor/composables/useNewInfo'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({ modelValue: { type: Object, default: null } })
const emit = defineEmits(['update:modelValue'])
const { t } = useEditorI18n()
const story = useStoryStore()
const askNewInfo = useNewInfo()

// What the phone can be set to, with the value a new line starts from. An
// empty clock or date means the real one.
const PHONE = {
  battery: 20,
  network: { signal: 0, wifi: false },
  clock: '08:00',
  date: null,
  weather: {},
  steps: 1000,
  stepsGoal: 8000,
}
const WEATHER = ['city', 'temp', 'condition', 'icon', 'caption']
const NEW_INFO = '+new'
const NEW_LIST = '+list'

const rows = computed(() => effectsToRows(props.modelValue))
const commit = (next) => emit('update:modelValue', rowsToEffects(next))
const patch = (i, change) =>
  commit(rows.value.map((row, j) => (j === i ? { ...row, ...change } : row)))
const patchOp = (i, change) => patch(i, { op: { ...rows.value[i].op, ...change } })

const options = (values, key) => values.map((value) => ({ value, label: t(`${key}.${value}`) }))
const FLAG_OPS = computed(() => options(['yes', 'no', 'up', 'down'], 'effectEdit.ops'))
const LIST_MODES = computed(() => options(['add', 'remove', 'increment'], 'effectEdit.list'))
const NETWORKS = computed(() => options(['wifi', '4', '3', '2', '1', '0'], 'effectEdit.networks'))

// ---- information
const flags = computed(() => collectFlags(story.project))
const listKeys = computed(() => collectListKeys(story.project))
const flagName = (key) => story.project?.gameConfig?.flags?.[key]?.label || key
function infoOptions(mine = null) {
  const taken = new Set(rows.value.filter((r) => r.kind === 'flag').map((r) => r.key))
  return [
    { section: t('conditions.groupInfo') },
    ...flags.value
      .filter((f) => !listKeys.value.includes(f.key) && (f.key === mine || !taken.has(f.key)))
      .map((f) => ({ value: `flag:${f.key}`, label: flagName(f.key) })),
    { value: NEW_INFO, label: t('conditions.newInfo') },
  ]
}
function newFlagRow(key) {
  const flag = flags.value.find((f) => f.key === key)
  return flag?.isNumeric && !flag.isBoolean
    ? { kind: 'flag', key, op: 'up', a: 1 }
    : { kind: 'flag', key, op: 'yes' }
}
function rename(i, value) {
  if (value === NEW_INFO) {
    askNewInfo((key) => commit(rows.value.map((r, j) => (j === i ? newFlagRow(key) : r))))
  } else {
    const key = value.slice(5)
    if (key !== rows.value[i].key) commit(rows.value.map((r, j) => (j === i ? newFlagRow(key) : r)))
  }
}
function setFlagOp(i, op) {
  const counts = op === 'up' || op === 'down'
  patch(i, { op, a: counts ? (rows.value[i].a ?? 1) : undefined })
}
// Typing "-2" after "goes up by" means going down.
function setAmount(i, raw) {
  const n = Number(raw) || 0
  const { op } = rows.value[i]
  patch(i, { a: Math.abs(n), op: n < 0 ? (op === 'up' ? 'down' : 'up') : op })
}

// ---- lists and records
const schemas = computed(() => story.project?.gameConfig?.entitySchemas || [])
const schemaOf = (op) => schemas.value.find((s) => s.id === op.schemaId)
const listFields = (op) =>
  (schemaOf(op)?.fields || [])
    .filter((f) => f.type === 'collection')
    .map((f) => ({ value: f.key, label: f.label || f.key }))
const recordModes = (op) =>
  options(
    listFields(op).length || (op.mode || '').startsWith('collection')
      ? ['set', 'remove', 'collectionAdd', 'collectionRemove', 'collectionIncrement']
      : ['set', 'remove'],
    'effectEdit.record',
  )
// These act on one precise item: without its name, nothing happens.
const needsKey = (op) => !['add', 'collectionAdd', undefined].includes(op.mode)
// A number stays a number, so that it can be added up later.
function readValue(op, raw) {
  if (['increment', 'collectionIncrement'].includes(op.mode)) return Number(raw) || 0
  return /^-?(0|[1-9]\d*)(\.\d+)?$/.test(raw.trim()) ? Number(raw) : raw
}

// ---- Pixly and the phone
const contacts = computed(() => story.project?.contacts || [])
const contactName = (id) =>
  id === 'me' ? t('chapterFlow.player') : contacts.value.find((c) => c.id === id)?.name || id
const isMoment = (row) => row.key === 'clock' || row.key === 'date'
function setPhone(i, raw) {
  const value = raw.trim()
  if (isMoment(rows.value[i])) patch(i, { value: value || null })
  else patch(i, { value: Number(value) || 0 })
}
function setNetwork(i, v) {
  const { value } = rows.value[i]
  patch(i, { value: v === 'wifi' ? { ...value, wifi: true } : { signal: Number(v), wifi: false } })
}
function setWeather(i, part, raw) {
  const value = { ...rows.value[i].value }
  if (raw.trim() === '') delete value[part]
  else value[part] = part === 'temp' ? Number(raw) : raw.trim()
  patch(i, { value })
}

// ---- "+"
const addOptions = computed(() => {
  const has = (test) => rows.value.some(test)
  const section = (name, list) => (list.length ? [{ section: name }, ...list] : [])
  const perContact = (kind) =>
    contacts.value
      .filter((c) => !has((r) => r.kind === kind && r.id === c.id))
      .filter((c) => kind !== 'newFollower' || c.id !== 'me')
      .map((c) => ({
        value: `${kind}:${c.id}`,
        color: c.color,
        label: t(kind === 'newFollower' ? 'effectText.newFollower' : `effectEdit.${kind}`, {
          name: contactName(c.id),
        }),
      }))
  return [
    ...infoOptions(),
    ...section(
      t('effectEdit.groupPhone'),
      Object.keys(PHONE)
        .filter((key) => !has((r) => r.kind === 'phone' && r.key === key))
        .map((key) => ({ value: `phone:${key}`, label: t(`effectEdit.phone.${key}`) })),
    ),
    ...section(t('conditions.groupLists'), [
      ...listKeys.value.map((key) => ({ value: `list:${key}`, label: key })),
      { value: NEW_LIST, label: t('effectEdit.newList') },
    ]),
    ...section(
      t('conditions.groupRecords'),
      schemas.value.map((s) => ({ value: `record:${s.id}`, label: s.label || s.id })),
    ),
    ...section(t('conditions.groupFollow'), [
      ...perContact('newFollower'),
      ...perContact('followers'),
      ...perContact('following'),
    ]),
  ]
})

function add(value) {
  if (value === NEW_INFO) {
    askNewInfo((key) => commit([...rows.value, newFlagRow(key)]))
    return
  }
  // A list exists as soon as something is put in it.
  if (value === NEW_LIST) {
    Dialog.create({
      title: t('effectEdit.newListTitle'),
      message: t('effectEdit.newListHint'),
      prompt: { model: '', type: 'text', isValid: (v) => !!v.trim() },
      cancel: true,
    }).onOk((name) => add(`list:${name.trim()}`))
    return
  }
  const cut = value.indexOf(':')
  const kind = value.slice(0, cut)
  const id = value.slice(cut + 1)
  const row =
    kind === 'flag'
      ? newFlagRow(id)
      : kind === 'phone'
        ? { kind, key: id, value: PHONE[id] }
        : kind === 'list'
          ? { kind, op: { flagKey: id, mode: 'add', value: '' } }
          : kind === 'record'
            ? { kind, op: { schemaId: id, mode: 'set', fields: {} } }
            : { kind, id, a: kind === 'newFollower' ? undefined : 10 }
  commit([...rows.value, row])
}
</script>

<style scoped src="../styles/sentences.css"></style>
<style scoped>
.name {
  padding: var(--space-1) var(--space-2);
  font-weight: 600;
}

.fields {
  display: grid;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-1) var(--space-2) var(--space-2);
}
</style>
