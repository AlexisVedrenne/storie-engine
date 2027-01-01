// Where a character or a Pixly group is used: to show it, and to refuse
// deleting what the game still needs. Pure.
//
// The engine never fails on an unknown id, it shows a stand-in (findContact /
// findThread in engine/stores/story.js): a forgotten place would be noticed by
// the player only. So rather than listing the fields of every kind of step,
// any value equal to the id counts, except in keys that hold something else.
const OTHER_KEYS = new Set([
  'text',
  'prompt',
  'content',
  'caption',
  'title',
  'label',
  'name',
  'pseudo',
  'bio',
  'id',
  'key',
  'type',
  'kind',
  'app',
  'group',
  'flagKey',
  'itemKey',
  'fieldKey',
  'schemaId',
  'interactionId',
  'field',
  'subject',
  'icon',
])
// Objects whose KEYS are contact ids.
const KEYED = new Set(['following', 'social'])

function mentions(node, id) {
  if (Array.isArray(node)) return node.reduce((n, v) => n + mentions(v, id), 0)
  if (!node || typeof node !== 'object') return node === id ? 1 : 0
  let n = 0
  for (const [key, value] of Object.entries(node)) {
    if (OTHER_KEYS.has(key)) continue
    if (KEYED.has(key) && value && typeof value === 'object' && id in value) n++
    n += mentions(value, id)
  }
  return n
}

// One step, without what its branches hold.
function inStep(entry, id) {
  // Every answer is the player speaking.
  if (id === 'me' && entry.type === 'choice') return true
  const { options, onWin, onLose, ...own } = entry
  const branches = [...(options || []), onWin, onLose].filter(Boolean)
  return (
    mentions(own, id) > 0 ||
    // eslint-disable-next-line no-unused-vars
    branches.some(({ then, ...branch }) => mentions(branch, id) > 0)
  )
}

const branchesOf = (entry) =>
  [...(entry.options || []), entry.onWin, entry.onLose].filter(Boolean).map((b) => b.then || [])

export function walkSteps(list, visit) {
  for (const entry of list || []) {
    visit(entry)
    for (const branch of branchesOf(entry)) walkSteps(branch, visit)
  }
}

// [{ kind, label?, count, ... }] in the order of the game:
//   'chapter'  { chapterId, label, scene, entry }   entry: the first step found
//   'link'     { chapterId, label }                 condition of a way out
//   'group'    { index, label }
//   'seed'     { bucket, talk }                     there when the game starts; talk:
//                                                   the conversation, if it is one
//   'reaction' { list: 'events' | 'automations', index, label }
//   'app'      { appId, label }
//   'settings' {}                                   anything else in game.js
export function personUses(project, id) {
  const uses = []
  if (!project) return uses

  for (const chapter of project.chapters || []) {
    const label = chapter.title || chapter.id
    const scenes = new Map()
    for (const top of chapter.timeline || []) {
      walkSteps([top], (entry) => {
        if (!inStep(entry, id)) return
        const scene = top.group?.label || ''
        const known = scenes.get(scene)
        if (known) known.count++
        else
          scenes.set(scene, {
            kind: 'chapter',
            chapterId: chapter.id,
            label,
            scene,
            entry,
            count: 1,
          })
      })
    }
    uses.push(...scenes.values())
    const count = mentions(chapter.next, id)
    if (count) uses.push({ kind: 'link', chapterId: chapter.id, label, count })
  }

  ;(project.threads || []).forEach((thread, index) => {
    if (thread.id !== id && thread.participants?.includes(id)) {
      uses.push({ kind: 'group', index, label: thread.name || thread.id, count: 1 })
    }
  })

  for (const [bucket, content] of Object.entries(project.seed || {})) {
    // Messages are filed under the id of who they are with.
    const talks = ['messages', 'dms'].includes(bucket) ? content || {} : {}
    const own = talks[id]?.length ? 1 : 0
    const count = own + mentions(content, id)
    const talk = own ? id : Object.keys(talks).find((key) => mentions(talks[key], id))
    if (count) uses.push({ kind: 'seed', bucket, talk, count })
  }

  const { events, automations, ...settings } = project.gameConfig || {}
  for (const [list, rules] of Object.entries({ events, automations })) {
    ;(rules || []).forEach((rule, index) => {
      const count = mentions(rule, id)
      if (count) uses.push({ kind: 'reaction', list, index, label: rule.label || rule.id, count })
    })
  }
  const count = mentions(settings, id)
  if (count) uses.push({ kind: 'settings', count })

  for (const app of project.customApps || []) {
    const n = mentions(app, id)
    if (n) uses.push({ kind: 'app', appId: app.id, label: app.label || app.id, count: n })
  }
  return uses
}

// How many messages each character says in the whole story, { id: number }.
export function messageCounts(project) {
  const counts = {}
  const add = (who) => (counts[who] = (counts[who] || 0) + 1)
  for (const chapter of project?.chapters || []) {
    walkSteps(chapter.timeline, (entry) => {
      if (entry.type === 'message') add(entry.contact)
      else if (entry.type === 'dm' || entry.type === 'appDm') add(entry.from)
      else if (entry.type === 'choice') add('me')
    })
  }
  return counts
}

// The first messages of a conversation as the player will read them. `app`:
// 'sms' (with a contact) or 'pixly' (with a contact or a group).
export function firstMessages(project, app, id, max = 3) {
  const found = []
  for (const chapter of project?.chapters || []) {
    walkSteps(chapter.timeline, (entry) => {
      if (found.length >= max || entry.app) return
      const here = app === 'sms' ? entry.contact === id : entry.thread === id
      if (!here) return
      if (entry.type === 'choice') {
        if (entry.options?.[0]?.text) found.push({ from: 'me', text: entry.options[0].text })
      } else if (entry.type === (app === 'sms' ? 'message' : 'dm') && entry.text) {
        found.push({ from: entry.from || entry.contact, text: entry.text })
      }
    })
    if (found.length >= max) break
  }
  return found
}
