// An `effects` object (see applyEffects() in engine/stores/story.js) as a
// list of short sentences. Pure: `t` is the editor's own translator.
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
