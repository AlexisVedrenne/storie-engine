// A `requires` object (see checkConditions() in engine/stores/story.js) seen
// as a flat list of sentences, and back. Pure, same leaf-module convention as
// the rest of src/project/. Every shape the engine accepts survives a round
// trip; anything unknown is carried along untouched (`op: 'raw'`).
//
// Row: { kind, op, a, b, ...target }
//   kind 'flag'   { key }                         value of a flag
//   kind 'size'   { key }                         number of items in a list
//   kind 'has'    { key, a: item }                item present in a list
//   kind 'follow' { id }                          op 'yes' | 'no'
//   kind 'field', 'fieldSize', 'fieldHas'         same, on a record's field
//                 { schemaId, entityId, field }
//   op: 'yes' | 'no' | 'exact' | 'min' | 'max' | 'range' | 'has' | 'raw'

function scalarOp(expected) {
  if (typeof expected === 'boolean') return { op: expected ? 'yes' : 'no' }
  if (expected && typeof expected === 'object') {
    const hasMin = 'min' in expected
    const hasMax = 'max' in expected
    if (hasMin && hasMax) return { op: 'range', a: expected.min, b: expected.max }
    if (hasMin) return { op: 'min', a: expected.min }
    if (hasMax) return { op: 'max', a: expected.max }
    return { op: 'raw', a: expected }
  }
  return { op: 'exact', a: expected }
}

function scalarValue({ op, a, b }) {
  if (op === 'yes' || op === 'no') return op === 'yes'
  if (op === 'min') return { min: a }
  if (op === 'max') return { max: a }
  if (op === 'range') return { min: a, max: b }
  return a
}

export function requiresToRows(requires) {
  const rows = []
  for (const [key, expected] of Object.entries(requires?.flags || {})) {
    rows.push({ kind: 'flag', key, ...scalarOp(expected) })
  }
  for (const [key, cond] of Object.entries(requires?.collections || {})) {
    if (cond.size !== undefined) rows.push({ kind: 'size', key, ...scalarOp(cond.size) })
    if (cond.has !== undefined) rows.push({ kind: 'has', key, op: 'has', a: cond.has })
  }
  for (const [id, expected] of Object.entries(requires?.following || {})) {
    rows.push({ kind: 'follow', id, op: expected ? 'yes' : 'no' })
  }
  for (const cond of requires?.entities || []) {
    const at = { schemaId: cond.schemaId, entityId: cond.entityId ?? '*', field: cond.field }
    if (cond.size !== undefined) rows.push({ kind: 'fieldSize', ...at, ...scalarOp(cond.size) })
    if (cond.has !== undefined) rows.push({ kind: 'fieldHas', ...at, op: 'has', a: cond.has })
    if (cond.size === undefined && cond.has === undefined) {
      rows.push({ kind: 'field', ...at, ...scalarOp(cond.value) })
    }
  }
  return rows
}

// null when there is nothing to check, which is what the engine reads as
// "always".
export function rowsToRequires(rows) {
  const out = {}
  for (const row of rows) {
    if (row.kind === 'flag') (out.flags ||= {})[row.key] = scalarValue(row)
    else if (row.kind === 'follow') (out.following ||= {})[row.id] = row.op === 'yes'
    else if (row.kind === 'size' || row.kind === 'has') {
      const cond = ((out.collections ||= {})[row.key] ||= {})
      if (row.kind === 'size') cond.size = scalarValue(row)
      else cond.has = row.a
    } else {
      const at = { schemaId: row.schemaId, entityId: row.entityId || '*', field: row.field }
      const check =
        row.kind === 'fieldSize'
          ? { size: scalarValue(row) }
          : row.kind === 'fieldHas'
            ? { has: row.a }
            : { value: scalarValue(row) }
      ;(out.entities ||= []).push({ ...at, ...check })
    }
  }
  return Object.keys(out).length ? out : null
}

// Whether a `requires` constrains anything at all: a link without any
// condition always passes.
export function hasAnyCondition(requires) {
  return requiresToRows(requires).length > 0
}

// Two conditions on the same target would overwrite each other once saved
// (`requires.flags` is keyed by flag name); records are a plain list, they
// can repeat.
export function rowTarget(row) {
  if (row.kind === 'follow') return `follow:${row.id}`
  if (row.schemaId) return `${row.kind}:${row.schemaId}:${row.field}`
  return `${row.kind}:${row.key}`
}

// `t` is the editor's own translator, passed in so this module stays pure.
export function rowSubject(row, project, t) {
  const game = project?.gameConfig
  if (row.kind === 'follow') {
    const name = (project?.contacts || []).find((c) => c.id === row.id)?.name || row.id
    return t('conditions.follows', { name })
  }
  if (row.schemaId) {
    const schema = (game?.entitySchemas || []).find((s) => s.id === row.schemaId)
    const field = schema?.fields?.find((f) => f.key === row.field)
    const name = `${schema?.label || row.schemaId}, ${field?.label || row.field}`
    return row.kind === 'fieldSize' ? t('conditions.sizeOf', { name }) : name
  }
  const name = game?.flags?.[row.key]?.label || row.key
  return row.kind === 'size' ? t('conditions.sizeOf', { name }) : name
}

export function rowText(row, project, t) {
  const op =
    row.op === 'range'
      ? t('conditions.textRange', { a: row.a, b: row.b })
      : row.op === 'raw'
        ? '?'
        : t(`conditions.text.${row.op}`, { a: row.a })
  return `${rowSubject(row, project, t)} : ${op}`
}

export function describeRequires(requires, project, t) {
  return requiresToRows(requires)
    .map((row) => rowText(row, project, t))
    .join(` ${t('conditions.and')} `)
}

// Names of every list flag used anywhere: they only exist through the
// effects and conditions that mention them, there is no catalog.
export function collectListKeys(project) {
  const keys = new Set()
  const visit = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach(visit)
      return
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'collections' && Array.isArray(value)) {
        // effects: a list of operations
        value.forEach((op) => op?.flagKey && keys.add(op.flagKey))
      } else if (key === 'collections' && value && typeof value === 'object') {
        // conditions: keyed by list name
        Object.keys(value).forEach((k) => keys.add(k))
      } else visit(value)
    }
  }
  visit([project?.chapters, project?.gameConfig, project?.customApps])
  return [...keys].sort()
}
