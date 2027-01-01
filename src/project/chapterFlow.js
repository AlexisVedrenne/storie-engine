// Turns a chapter's timeline into the diagram ChapterFlow.vue draws. Pure,
// same leaf-module convention as chapterGraph.js. Nothing is copied or
// rewritten: every node keeps a reference to the authored entry.
//
// Node:
//   { kind: 'talk',   id, channel, conds, lines }   consecutive messages of one conversation
//   { kind: 'step',   id, conds, entry }            anything without branches
//   { kind: 'choice', id, channel, conds, entry, arms }
//   { kind: 'game',   id, conds, entry, arms }      a gesture, won or lost
//   { kind: 'scene',  id, label, nodes }            steps folded under a title
// Line: { id, from, entry, option? }, `option` being set on the player's own.
// Arm:  { id, option?, result?, conds, effects, nodes }
// `conds`: the `requires` objects that must all hold.
//
// A choice with a single answer is not a choice: it is how the player is made
// to speak. It reads as one more line of the conversation, and what follows
// the answer simply continues it.
import { hasAnyCondition } from './conditions'

const ids = new WeakMap()
let lastId = 0
// Stable for as long as the entry lives, whatever its position.
function idOf(object) {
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

function addLine(nodes, channel, conds, line) {
  const key = JSON.stringify([channel.app, channel.with, conds])
  const last = nodes[nodes.length - 1]
  if (last?.kind === 'talk' && last.key === key) last.lines.push(line)
  else nodes.push({ kind: 'talk', id: `t-${line.id}`, key, channel, conds, lines: [line] })
}

function addEntries(nodes, list, conds, insideScene) {
  for (let i = 0; i < (list || []).length; i++) {
    const entry = list[i]
    const group = entry.group

    if (group?.id && !insideScene) {
      let end = i
      while (end + 1 < list.length && list[end + 1].group?.id === group.id) end++
      const inner = []
      addEntries(inner, list.slice(i, end + 1), conds, true)
      nodes.push({ kind: 'scene', id: `s-${group.id}`, label: group.label || '', nodes: inner })
      i = end
      continue
    }

    const id = idOf(entry)
    const own = withCondition(conds, entry.requires)

    if (entry.type === 'message' || entry.type === 'dm' || entry.type === 'appDm') {
      const from = entry.type === 'message' ? entry.contact : entry.from
      addLine(nodes, channelOf(entry), own, { id, from, entry })
    } else if (entry.type === 'choice') {
      const options = entry.options || []
      if (options.length === 1) {
        const [option] = options
        addLine(nodes, channelOf(entry), own, { id, from: 'me', entry, option })
        addEntries(nodes, option.then, own, false)
      } else {
        nodes.push({
          kind: 'choice',
          id,
          channel: channelOf(entry),
          conds: own,
          entry,
          arms: options.map((option) => ({
            id: idOf(option),
            option,
            conds: withCondition([], option.requires),
            effects: option.effects,
            nodes: buildFlow(option.then),
          })),
        })
      }
    } else if (entry.type === 'interaction') {
      nodes.push({
        kind: 'game',
        id,
        conds: own,
        entry,
        arms: [
          ['won', entry.onWin],
          ['lost', entry.onLose],
        ].map(([result, branch]) => ({
          id: `${id}-${result}`,
          result,
          conds: [],
          effects: branch?.effects,
          nodes: buildFlow(branch?.then),
        })),
      })
    } else {
      nodes.push({ kind: 'step', id, conds: own, entry })
    }
  }
}

export function buildFlow(timeline) {
  const nodes = []
  addEntries(nodes, timeline, [], false)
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
