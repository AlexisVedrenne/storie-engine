// Turns a chapter's timeline into the diagram ChapterFlow.vue draws. Pure,
// same leaf-module convention as chapterGraph.js. Nothing is copied or
// rewritten: every node keeps a reference to the authored entry.
//
// Node:
//   { kind: 'talk',   id, channel, conds, lines }   consecutive messages of one conversation
//   { kind: 'step',   id, conds, entry }            anything without branches
//   { kind: 'choice', id, channel, conds, entry, arms }
//   { kind: 'game',   id, conds, entry, arms }      a gesture, won or lost
//   { kind: 'scene',  id, label, entries, nodes }   steps folded under a title
// Line: { id, from, entry, option? }, `option` being set on the player's own.
// Arm:  { id, option?, result?, conds, effects, nodes }
// Every node has a `slot`, scenes and arms an `end`: where a step put just before
// it, or last in it, goes. Slot: { list, before: entry | null, group }, see
// chapterEdit.js.
// `conds`: the `requires` objects that must all hold.
//
// A choice with a single answer is not a choice: it is how the player is made
// to speak. It reads as one more line of the conversation, and what follows
// the answer simply continues it.
import { hasAnyCondition } from './conditions'

const ids = new WeakMap()
let lastId = 0
// Stable for as long as the entry lives, whatever its position.
export function idOf(object) {
  if (!ids.has(object)) ids.set(object, `f${++lastId}`)
  return ids.get(object)
}

// { app: 'sms' | 'pixly' | <custom app id>, with: contact or group id }
export function channelOf(entry) {
  if (entry.type === 'message') return { app: 'sms', with: entry.contact }
  if (entry.type === 'dm') return { app: 'pixly', with: entry.thread }
  if (entry.app) return { app: entry.app, with: entry.thread }
  if (entry.thread) return { app: 'pixly', with: entry.thread }
  return { app: 'sms', with: entry.contact }
}

const withCondition = (conds, requires) =>
  hasAnyCondition(requires) ? [...conds, requires] : conds

function addLine(nodes, slot, channel, conds, line) {
  const key = JSON.stringify([channel.app, channel.with, conds])
  const last = nodes[nodes.length - 1]
  if (last?.kind === 'talk' && last.key === key) last.lines.push(line)
  else nodes.push({ kind: 'talk', id: `t-${line.id}`, slot, key, channel, conds, lines: [line] })
}

// Adds list[start..end[ to `nodes`; `scene` is the group being walked, if any.
function addEntries(nodes, list, start, end, conds, scene) {
  for (let i = start; i < end; i++) {
    const entry = list[i]
    const group = entry.group
    const slot = { list, before: entry, group: scene }

    if (group?.id && !scene) {
      let stop = i + 1
      while (stop < end && list[stop].group?.id === group.id) stop++
      const inner = []
      addEntries(inner, list, i, stop, conds, group)
      nodes.push({
        kind: 'scene',
        id: `s-${group.id}`,
        slot,
        label: group.label || '',
        entries: list.slice(i, stop),
        nodes: inner,
        end: { list, before: list[stop] || null, group },
      })
      i = stop - 1
      continue
    }

    const id = idOf(entry)
    const own = withCondition(conds, entry.requires)

    if (entry.type === 'message' || entry.type === 'dm' || entry.type === 'appDm') {
      const from = entry.type === 'message' ? entry.contact : entry.from
      addLine(nodes, slot, channelOf(entry), own, { id, from, entry })
    } else if (entry.type === 'choice') {
      const options = entry.options || []
      if (options.length === 1) {
        const [option] = options
        addLine(nodes, slot, channelOf(entry), own, { id, from: 'me', entry, option })
        if (option.then?.length) addEntries(nodes, option.then, 0, option.then.length, own, null)
      } else {
        nodes.push({
          kind: 'choice',
          id,
          slot,
          channel: channelOf(entry),
          conds: own,
          entry,
          arms: options.map((option) => ({
            id: idOf(option),
            option,
            conds: withCondition([], option.requires),
            effects: option.effects,
            nodes: buildFlow(option.then),
            end: branchEnd(option, 'then'),
          })),
        })
      }
    } else if (entry.type === 'interaction') {
      nodes.push({
        kind: 'game',
        id,
        slot,
        conds: own,
        entry,
        arms: [
          ['won', 'onWin'],
          ['lost', 'onLose'],
        ].map(([result, key]) => ({
          id: `${id}-${result}`,
          result,
          conds: [],
          effects: entry[key]?.effects,
          nodes: buildFlow(entry[key]?.then),
          end: branchEnd(entry, key),
        })),
      })
    } else {
      nodes.push({ kind: 'step', id, slot, conds: own, entry })
    }
  }
}

// The list of a branch may not exist until something is put in it.
function branchEnd(owner, key) {
  return {
    before: null,
    group: null,
    get list() {
      if (key === 'then') {
        owner.then ??= []
        return owner.then
      }
      owner[key] ??= {}
      owner[key].then ??= []
      return owner[key].then
    },
  }
}

export function buildFlow(timeline) {
  const nodes = []
  addEntries(nodes, timeline || [], 0, timeline?.length || 0, [], null)
  return nodes
}

// Every scene of a flow, branches included, in reading order.
export function listScenes(nodes) {
  return nodes.flatMap((node) => {
    if (node.kind === 'scene') return [node, ...listScenes(node.nodes)]
    return (node.arms || []).flatMap((arm) => listScenes(arm.nodes))
  })
}

// What a folded scene holds.
export function flowContent(nodes) {
  const people = new Set()
  const total = { messages: 0, choices: 0, others: 0 }
  const visit = (list) => {
    for (const node of list) {
      if (node.kind === 'talk') {
        total.messages += node.lines.length
        for (const line of node.lines) if (line.from && line.from !== 'me') people.add(line.from)
      } else if (node.kind === 'scene') visit(node.nodes)
      else {
        if (node.kind === 'choice') total.choices++
        else total.others++
        for (const arm of node.arms || []) visit(arm.nodes)
      }
    }
  }
  visit(nodes)
  return { ...total, people: [...people] }
}
