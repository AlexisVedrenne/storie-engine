// An `effects` object (see applyEffects() in engine/stores/story.js) as rows
// that can be edited one by one, and as short sentences. Pure.
//
// Row: { kind, ... }
//   'flag'        { key, op: 'yes' | 'no' | 'up' | 'down', a }
//   'list'        { op }   one entry of `effects.collections`, as it is
//   'record'      { op }   one entry of `effects.entities`, as it is
//   'followers', 'following' { id, a }     change for one contact
//   'newFollower' { id }
//   'phone'       { key, value }   battery, network, clock, date, weather...
const LISTED = ['flags', 'collections', 'entities', 'social', 'newFollower']

export function effectsToRows(effects) {
  const rows = []
  for (const [key, value] of Object.entries(effects?.flags || {})) {
    if (typeof value === 'boolean') rows.push({ kind: 'flag', key, op: value ? 'yes' : 'no' })
    else rows.push({ kind: 'flag', key, op: value < 0 ? 'down' : 'up', a: Math.abs(value) })
  }
  for (const op of effects?.collections || []) rows.push({ kind: 'list', op })
  for (const op of effects?.entities || []) rows.push({ kind: 'record', op })
  for (const [id, delta] of Object.entries(effects?.social || {})) {
    for (const kind of ['followers', 'following']) {
      if (delta[kind] !== undefined) rows.push({ kind, id, a: delta[kind] })
    }
  }
  for (const id of [effects?.newFollower || []].flat()) rows.push({ kind: 'newFollower', id })
  for (const [key, value] of Object.entries(effects || {})) {
    if (!LISTED.includes(key) && value !== undefined) rows.push({ kind: 'phone', key, value })
  }
  return rows
}

// undefined when nothing happens.
export function rowsToEffects(rows) {
  const out = {}
  const followers = []
  for (const row of rows) {
    if (row.kind === 'flag') {
      const number = row.op === 'down' ? 0 - row.a : row.a
      ;(out.flags ||= {})[row.key] = { yes: true, no: false }[row.op] ?? number
    } else if (row.kind === 'list') (out.collections ||= []).push(row.op)
    else if (row.kind === 'record') (out.entities ||= []).push(row.op)
    else if (row.kind === 'newFollower') followers.push(row.id)
    else if (row.kind === 'phone') out[row.key] = row.value
    else ((out.social ||= {})[row.id] ||= {})[row.kind] = row.a
  }
  if (followers.length) out.newFollower = followers.length > 1 ? followers : followers[0]
  return Object.keys(out).length ? out : undefined
}

const signed = (n) => (n > 0 ? `+${n}` : `${n}`)
const filled = (v) => v !== undefined && v !== null && v !== ''

export function describeEffects(effects, project, t) {
  const out = []
  if (!effects) return out
  const game = project?.gameConfig
  const contact = (id) => (project?.contacts || []).find((c) => c.id === id)?.name || id
  const say = (key, params) => out.push(t(`effectText.${key}`, params))

  for (const [key, value] of Object.entries(effects.flags || {})) {
    const name = game?.flags?.[key]?.label || key
    // true/false is set, a number is added: same rule as the engine.
    if (typeof value === 'boolean') say(value ? 'yes' : 'no', { name })
    else out.push(`${name} ${signed(value)}`)
  }
  for (const op of effects.collections || []) {
    if (!op.flagKey) continue
    const item = filled(op.value) ? op.value : op.itemKey || '?'
    if (op.mode === 'remove') say('listRemove', { name: op.flagKey, item: op.itemKey || '?' })
    else if (op.mode === 'increment') {
      out.push(`${op.flagKey}, ${op.itemKey || '?'} ${signed(Number(op.value) || 0)}`)
    } else say('listAdd', { name: op.flagKey, item })
  }
  for (const op of effects.entities || []) {
    if (!op.schemaId) continue
    const name = (game?.entitySchemas || []).find((s) => s.id === op.schemaId)?.label || op.schemaId
    say(op.mode === 'remove' ? 'recordRemove' : 'recordSet', { name })
  }
  if (effects.weather) {
    const { city, condition, temp } = effects.weather
    const parts = [city, condition, filled(temp) && `${temp}°`].filter(filled).filter(Boolean)
    say('weather', { value: parts.join(', ') || '?' })
  }
  if (filled(effects.battery)) say('battery', { n: effects.battery })
  if (effects.network) {
    const { signal, wifi } = effects.network
    say('network', { value: wifi ? 'Wi-Fi' : `${signal ?? '?'}/4` })
  }
  if ('clock' in effects) say(effects.clock ? 'clock' : 'realClock', { value: effects.clock })
  if ('date' in effects) say(effects.date ? 'date' : 'realDate', { value: effects.date })
  if (filled(effects.steps)) say('steps', { n: effects.steps })
  if (filled(effects.stepsGoal)) say('stepsGoal', { n: effects.stepsGoal })
  for (const [id, delta] of Object.entries(effects.social || {})) {
    if (delta.followers) say('followers', { name: contact(id), n: signed(delta.followers) })
    if (delta.following) say('following', { name: contact(id), n: signed(delta.following) })
  }
  for (const id of [effects.newFollower || []].flat()) say('newFollower', { name: contact(id) })
  return out
}
