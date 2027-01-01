<template>
  <div class="sentences">
    <div v-for="(row, i) in rows" :key="i" class="sentence">
      <span class="word">{{ t(i ? 'conditions.and' : 'conditions.if') }}</span>
      <PickMenu
        :model-value="subjectValue(row)"
        :options="subjectOptions(row)"
        @update:model-value="(v) => setSubject(i, v)"
        >{{ rowSubject(row, story.project, t) }}</PickMenu
      >
      <PickMenu
        v-if="row.schemaId && instanceOptions(row).length > 1"
        :model-value="row.entityId"
        :options="instanceOptions(row)"
        @update:model-value="(v) => patch(i, { entityId: v })"
      />
      <PickMenu
        v-if="row.op !== 'has'"
        :model-value="row.op"
        :options="opOptions(row)"
        :aria-label="t('conditions.operator')"
        @update:model-value="(v) => setOp(i, v)"
      />
      <span v-else class="word">{{ t('conditions.op.has') }}</span>
      <PickMenu
        v-if="isContactField(row) && row.op === 'exact'"
        :model-value="row.a"
        :options="contactOptions"
        :placeholder="t('conditions.choose')"
        @update:model-value="(v) => patch(i, { a: v })"
      />
      <input
        v-else-if="NEEDS_VALUE.includes(row.op)"
        class="value"
        :class="{ text: isText(row) }"
        :type="isText(row) ? 'text' : 'number'"
        :value="row.a"
        :aria-label="t('conditions.value')"
        @change="(e) => patch(i, { a: read(row, e.target.value) })"
      />
      <template v-if="row.op === 'range'">
        <span class="word">{{ t('conditions.and') }}</span>
        <input
          class="value"
          type="number"
          :value="row.b"
          :aria-label="t('conditions.maxValue')"
          @change="(e) => patch(i, { b: Number(e.target.value) || 0 })"
        />
      </template>
      <button
        type="button"
        class="remove"
        :aria-label="t('conditions.remove')"
        :title="t('conditions.remove')"
        @click="commit(rows.filter((_, j) => j !== i))"
      >
        <q-icon name="close" size="14px" />
      </button>
    </div>
    <PickMenu
      :model-value="null"
      :options="subjectOptions(null)"
      soft
      :plain="rows.length > 0"
      @update:model-value="(v) => setSubject(rows.length, v)"
      >{{ rows.length ? t('conditions.add') : none }}</PickMenu
    >
  </div>
</template>

<script setup>
// Conditions written as sentences: "If [Nora trusts you] [yes] and [clues]
// [at least] [2]". Same data as RequiresBuilder.vue (`requires`, v-model),
// edited in place without opening a form. See src/project/conditions.js for
// the row <-> `requires` mapping.
import { computed } from 'vue'
import { useStoryStore } from '@/engine/stores/story'
import { collectFlags } from '@/project/collectFlags'
import {
  collectListKeys,
  requiresToRows,
  rowsToRequires,
  rowSubject,
  rowTarget,
} from '@/project/conditions'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useNewInfo } from '@/editor/composables/useNewInfo'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  modelValue: { type: Object, default: null },
  // What the absence of any condition means here ("always"...).
  none: { type: String, required: true },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useEditorI18n()
const story = useStoryStore()
const askNewInfo = useNewInfo()

const NEEDS_VALUE = ['exact', 'min', 'max', 'range', 'has']
const NEW_INFO = '+new'

const rows = computed(() => requiresToRows(props.modelValue))
const flags = computed(() => collectFlags(story.project))
const listKeys = computed(() => collectListKeys(story.project))
const schemas = computed(() => story.project?.gameConfig?.entitySchemas || [])
const contactOptions = computed(() =>
  (story.project?.contacts || [])
    .filter((c) => c.id !== 'me')
    .map((c) => ({ value: c.id, label: c.name || c.id, color: c.color })),
)

function commit(next) {
  emit('update:modelValue', rowsToRequires(next))
}
function patch(i, change) {
  commit(rows.value.map((row, j) => (j === i ? { ...row, ...change } : row)))
}

function fieldDef(row) {
  return schemas.value.find((s) => s.id === row.schemaId)?.fields?.find((f) => f.key === row.field)
}
const isContactField = (row) => row.kind === 'field' && fieldDef(row)?.type === 'ref:contact'
// Whatever is not plainly a number is typed as text, including an existing
// non-numeric "exactly" value on a flag.
function isText(row) {
  if (row.op === 'has') return true
  if (row.kind === 'field') return row.op === 'exact' && fieldDef(row)?.type !== 'number'
  return row.op === 'exact' && typeof row.a === 'string' && row.a !== ''
}
const read = (row, raw) => (isText(row) ? raw : Number(raw) || 0)

// ---- who or what the sentence is about
const subjectValue = (row) => (row ? rowTarget(row) : null)
function subjectOptions(row) {
  const mine = subjectValue(row)
  const taken = new Set(rows.value.map(rowTarget).filter((x) => x !== mine))
  const option = (r, color) => ({
    value: rowTarget(r),
    label: rowSubject(r, story.project, t),
    color,
  })
  const group = (section, list) => {
    const free = list.filter((o) => !taken.has(o.value) || o.value.startsWith('field'))
    return free.length ? [{ section }, ...free] : []
  }
  const lists = new Set(listKeys.value)
  return [
    ...group(t('conditions.groupInfo'), [
      ...flags.value
        .filter((f) => !lists.has(f.key))
        .map((f) => option({ kind: 'flag', key: f.key })),
      { value: NEW_INFO, label: t('conditions.newInfo') },
    ]),
    ...group(
      t('conditions.groupLists'),
      listKeys.value.flatMap((key) => [
        option({ kind: 'has', key }),
        option({ kind: 'size', key }),
      ]),
    ),
    ...group(
      t('conditions.groupFollow'),
      contactOptions.value.map((c) => option({ kind: 'follow', id: c.value }, c.color)),
    ),
    ...group(
      t('conditions.groupRecords'),
      schemas.value.flatMap((s) =>
        (s.fields || []).flatMap((f) => {
          const at = { schemaId: s.id, field: f.key }
          return f.type === 'collection'
            ? [option({ kind: 'fieldHas', ...at }), option({ kind: 'fieldSize', ...at })]
            : [option({ kind: 'field', ...at })]
        }),
      ),
    ),
  ]
}

function newRow(target) {
  const [kind, ...rest] = target.split(':')
  if (kind === 'follow') return { kind, id: rest.join(':'), op: 'yes' }
  if (kind.startsWith('field')) {
    const row = { kind, schemaId: rest[0], entityId: '*', field: rest.slice(1).join(':') }
    if (kind === 'fieldHas') return { ...row, op: 'has', a: '' }
    if (kind === 'fieldSize') return { ...row, op: 'min', a: 1 }
    const type = fieldDef(row)?.type
    if (type === 'boolean') return { ...row, op: 'yes' }
    return type === 'number' ? { ...row, op: 'min', a: 1 } : { ...row, op: 'exact', a: '' }
  }
  const key = rest.join(':')
  if (kind === 'has') return { kind, key, op: 'has', a: '' }
  if (kind === 'size') return { kind, key, op: 'min', a: 1 }
  const flag = flags.value.find((f) => f.key === key)
  return flag?.isNumeric && !flag.isBoolean
    ? { kind: 'flag', key, op: 'min', a: 1 }
    : { kind: 'flag', key, op: 'yes' }
}

function setSubject(i, target) {
  if (target === NEW_INFO) {
    askNewInfo((key) => setSubject(i, `flag:${key}`))
    return
  }
  if (rows.value[i] && rowTarget(rows.value[i]) === target) return
  const next = [...rows.value]
  next[i] = newRow(target)
  commit(next)
}

// ---- which record, when a sheet has several
function instanceOptions(row) {
  const seed = schemas.value.find((s) => s.id === row.schemaId)?.seed || []
  const list = [
    { value: '*', label: t('conditions.firstRecord') },
    // A record without an id of its own gets a random one when the game starts.
    ...seed.filter((e) => e.entityId).map((e) => ({ value: e.entityId, label: e.entityId })),
  ]
  if (!list.some((o) => o.value === row.entityId)) {
    list.push({ value: row.entityId, label: row.entityId })
  }
  return list
}

// ---- how it is compared
function opsFor(row) {
  if (row.kind === 'follow') return ['yes', 'no']
  if (row.kind === 'size' || row.kind === 'fieldSize') return ['min', 'max', 'exact', 'range']
  if (row.kind === 'field') {
    const type = fieldDef(row)?.type
    if (type === 'boolean') return ['yes', 'no']
    if (type === 'number') return ['min', 'max', 'exact', 'range']
    return ['exact']
  }
  const flag = flags.value.find((f) => f.key === row.key)
  // A flag has no declared type: only narrow the choice when its use in the
  // project is unambiguous.
  if (flag?.isNumeric && !flag.isBoolean) return ['min', 'max', 'exact', 'range']
  return ['yes', 'no', 'min', 'max', 'exact', 'range']
}
function opOptions(row) {
  const ops = opsFor(row)
  if (!ops.includes(row.op)) ops.push(row.op)
  return ops.map((op) => ({ value: op, label: op === 'raw' ? '?' : t(`conditions.op.${op}`) }))
}
function setOp(i, op) {
  const row = rows.value[i]
  const a = typeof row.a === 'number' ? row.a : 1
  const change = { op, a: undefined, b: undefined }
  if (['min', 'max', 'exact'].includes(op)) change.a = a
  if (op === 'range') Object.assign(change, { a, b: Math.max(a + 1, row.b ?? 0) })
  patch(i, change)
}
</script>

<style scoped src="../styles/sentences.css"></style>
