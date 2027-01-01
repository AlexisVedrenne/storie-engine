// Changes to a chapter's timeline, as the diagram sees it (chapterFlow.js).
// Pure: everything works on the arrays it is given, in place.
//
// The diagram shows the steps that follow a player's line as coming after it,
// but they are usually stored INSIDE that line (the `then` of a choice with one
// answer). Moving or deleting the line must leave them where they are, so they
// are first taken out of it ("lifted") whenever that changes nothing for the
// player.
import { hasAnyCondition, requiresToRows, rowTarget } from './conditions'

const isLine = (entry) => entry.type === 'choice' && entry.options?.length === 1

function branches(entry) {
  return [
    ...(entry.options || []).map((option) => option.then),
    entry.onWin?.then,
    entry.onLose?.then,
  ].filter(Array.isArray)
}

// { list, index, owner }, `owner` being the entry the list belongs to.
export function locate(root, entry, owner = null) {
  const index = root.indexOf(entry)
  if (index >= 0) return { list: root, index, owner }
  for (const candidate of root) {
    for (const list of branches(candidate)) {
      const found = locate(list, entry, candidate)
      if (found) return found
    }
  }
  return null
}

const holds = (entry, list) =>
  branches(entry).some((l) => l === list || l.some((child) => holds(child, list)))

const changesMemory = (list) =>
  list.some(
    (entry) =>
      entry.type === 'effect' ||
      entry.type === 'interaction' ||
      (entry.options || []).some((o) => o.effects) ||
      branches(entry).some(changesMemory),
  )

function mergeRequires(a, b) {
  if (!hasAnyCondition(a)) return b
  if (!hasAnyCondition(b)) return a
  const out = {}
  for (const key of ['flags', 'following', 'collections']) {
    if (a[key] || b[key]) out[key] = { ...a[key], ...b[key] }
  }
  if (a.entities || b.entities) out.entities = [...(a.entities || []), ...(b.entities || [])]
  return out
}

function canLift(line) {
  const [option] = line.options
  if (!option.then?.length) return true
  if (hasAnyCondition(option.requires)) return false
  if (!hasAnyCondition(line.requires)) return true
  // The condition would be checked again at each step: only the same thing if
  // nothing changes in between, and if it can be written next to their own.
  if (option.effects || changesMemory(option.then)) return false
  const targets = new Set(requiresToRows(line.requires).map(rowTarget))
  return option.then.every(
    (e) => !requiresToRows(e.requires).some((r) => targets.has(rowTarget(r))),
  )
}

function lift(root, line) {
  const [option] = line.options
  if (!option.then?.length || !canLift(line)) return
  const at = locate(root, line)
  const steps = option.then.splice(0)
  for (const step of steps) {
    if (hasAnyCondition(line.requires)) {
      step.requires = JSON.parse(JSON.stringify(mergeRequires(line.requires, step.requires)))
    }
    if (line.group) step.group = { ...line.group }
  }
  at.list.splice(at.index + 1, 0, ...steps)
}

// (A scene is left as it is: it goes as a whole, answers included.)
// Frees `entries` from the lines around them and from what they contain, and
// returns those that are not still inside another one.
function settle(root, entries) {
  for (const entry of entries) {
    for (let at = locate(root, entry); at?.owner && isLine(at.owner); at = locate(root, entry)) {
      if (!canLift(at.owner)) break
      lift(root, at.owner)
    }
    if (isLine(entry)) lift(root, entry)
  }
  return entries.filter(
    (entry) => !entries.some((other) => other !== entry && locate(branches(other).flat(), entry)),
  )
}

function setGroup(entry, group) {
  if (group) entry.group = { ...group }
  else delete entry.group
}

// Where a slot is now: lifting may have moved its neighbour.
function resolve(root, slot) {
  if (slot.before) return locate(root, slot.before)
  const list = slot.list
  return { list, index: list.length }
}

// Returns the entry as stored, which in a reactive list is not the object
// that was passed.
export function insertAt(root, slot, entry) {
  const { list, index } = resolve(root, slot)
  setGroup(entry, slot.group)
  list.splice(index, 0, entry)
  return list[index]
}

// The line that comes right after `entry`, in the same card.
export function insertAfterLine(root, entry, added) {
  const then = isLine(entry) && entry.options[0].then
  if (then?.length) {
    then.unshift(added)
    return then[0]
  }
  const { list, index } = locate(root, entry)
  if (hasAnyCondition(entry.requires)) {
    added.requires = JSON.parse(JSON.stringify(entry.requires))
  }
  setGroup(added, entry.group)
  list.splice(index + 1, 0, added)
  return list[index + 1]
}

// The slot right after a line, to put another kind of step there.
export function slotAfterLine(root, entry) {
  const then = isLine(entry) && entry.options[0].then
  if (then?.length) return { list: then, before: then[0], group: null }
  const { list, index } = locate(root, entry)
  return { list, before: list[index + 1] || null, group: entry.group || null }
}

const countSteps = (list) =>
  list.reduce((n, entry) => n + 1 + countSteps(branches(entry).flat()), 0)

// Returns how many steps went away with those asked for: branches of a choice,
// or answers that could not be told apart from the line they depend on.
export function removeEntries(root, entries, isScene = false) {
  const removed = isScene ? entries : settle(root, entries)
  for (const entry of removed) {
    const at = locate(root, entry)
    at.list.splice(at.index, 1)
  }
  return isScene ? 0 : Math.max(0, countSteps(removed) - entries.length)
}

// false when it cannot go there: inside itself, or a scene inside a scene.
export function moveEntries(root, entries, slot, isScene = false) {
  if (isScene && slot.group) return false
  const moved = isScene ? entries : settle(root, entries)
  if (moved.includes(slot.before)) return false
  const target = resolve(root, slot)
  if (!target || moved.some((entry) => holds(entry, target.list))) return false
  for (const entry of moved) {
    const at = locate(root, entry)
    at.list.splice(at.index, 1)
  }
  const index = slot.before ? target.list.indexOf(slot.before) : target.list.length
  for (const entry of moved) if (!isScene) setGroup(entry, slot.group)
  target.list.splice(index, 0, ...moved)
  return true
}

export function duplicateEntries(root, entries, newGroupId = null) {
  const copied = newGroupId ? entries : settle(root, entries)
  const copies = JSON.parse(JSON.stringify(copied))
  if (newGroupId) for (const copy of copies) copy.group = { ...copy.group, id: newGroupId }
  const at = locate(root, copied[copied.length - 1])
  at.list.splice(at.index + 1, 0, ...copies)
  return at.list[at.index + 1]
}

// A condition on a line must not take along the answers stored inside it.
export function setRequires(root, entries, requires) {
  for (const entry of settle(root, entries)) {
    if (requires) entry.requires = JSON.parse(JSON.stringify(requires))
    else delete entry.requires
  }
}

// Puts steps under a title. false when they are not stored side by side.
export function makeScene(root, entries, group) {
  const members = settle(root, entries)
  const places = members.map((entry) => locate(root, entry))
  if (places.some((p, i) => p.list !== places[0].list || p.index !== places[0].index + i)) {
    return false
  }
  for (const entry of members) entry.group = { ...group }
  return true
}

// Swaps a line with its neighbour in the same card.
export function swapLines(root, a, b) {
  settle(root, [a, b])
  const first = locate(root, a)
  const second = locate(root, b)
  if (first.list !== second.list || Math.abs(first.index - second.index) !== 1) return false
  const [moved] = first.list.splice(first.index, 1)
  first.list.splice(second.index, 0, moved)
  return true
}

// ---- conversations
function place(entry, channel) {
  for (const key of ['contact', 'thread', 'app', 'from']) delete entry[key]
  if (channel.app === 'sms') entry.contact = channel.with
  else {
    entry.thread = channel.with
    if (channel.app !== 'pixly') entry.app = channel.app
  }
}

export function newLine(channel, from) {
  if (from === 'me') return newChoice(channel, 1)
  const type = { sms: 'message', pixly: 'dm' }[channel.app] || 'appDm'
  const entry = { type, text: '' }
  place(entry, channel)
  if (type !== 'message') entry.from = from
  return entry
}

export function newChoice(channel, answers) {
  const entry = { type: 'choice', prompt: '' }
  place(entry, channel)
  entry.options = Array.from({ length: answers }, () => ({ text: '', then: [] }))
  return entry
}

// Moves a message or a choice to another conversation. In a one-to-one, the
// only one who can speak is the contact.
export function setChannel(entry, channel, isGroup) {
  if (entry.type === 'choice') {
    place(entry, channel)
    return
  }
  const from = entry.type === 'message' ? entry.contact : entry.from
  place(entry, channel)
  entry.type = { sms: 'message', pixly: 'dm' }[channel.app] || 'appDm'
  if (channel.app !== 'sms') entry.from = isGroup || from === 'me' ? from : channel.with
}
