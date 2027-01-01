// Builds the data behind ChapterGraph.vue's node/edge visualization — pure,
// same leaf-module convention as findReferences.js (no Pinia dependency,
// testable straight from Node). Edges and node positions are both authored
// data now (chapter.next / chapter.position, drawn by dragging in the
// editor) — this module just shapes them for vue-flow, it never derives a
// connection from anything implicit.

import dagre from '@dagrejs/dagre'
import { hasAnyCondition } from './conditions'

// Matches ChapterGraphNode.vue's fixed card size — dagre needs real
// dimensions to place nodes without overlapping.
const NODE_WIDTH = 220
const NODE_HEIGHT = 88
// Wide enough for the condition written on the arrow.
const RANK_GAP_X = 220
const ROW_GAP_Y = 32

// Fallback layout (dagre, Sugiyama-style layered graph, rankdir LR) for
// chapters that don't have an authored `position` yet (never dragged —
// brand new project, or a chapter created before positions existed). Laid
// out on its own sub-graph (edges to/from an already-positioned chapter
// excluded) and offset below every already-positioned chapter's bounding
// box, so it never fights with or overlaps a position the author actually
// chose.
function fallbackPositions(list, edges, positioned) {
  const unpositioned = list.filter((c) => !positioned.has(c.id))
  if (!unpositioned.length) return new Map()

  const laidOut = layout(unpositioned, edges)

  const offsetY = positioned.size
    ? Math.max(...[...positioned.values()].map((p) => p.y)) + NODE_HEIGHT + ROW_GAP_Y
    : 0

  return new Map([...laidOut].map(([id, { x, y }]) => [id, { x, y: y + offsetY }]))
}

// Every chapter put in columns, left to right, ignoring current positions
// (the map's "Tidy up" button).
export function tidyPositions(chapters) {
  return layout(
    chapters,
    chapters.flatMap((c) => (c.next || []).map((link) => ({ source: c.id, target: link.to }))),
  )
}

function layout(list, edges) {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'LR', nodesep: ROW_GAP_Y, ranksep: RANK_GAP_X })
  g.setDefaultEdgeLabel(() => ({}))
  for (const chapter of list) g.setNode(chapter.id, { width: NODE_WIDTH, height: NODE_HEIGHT })
  for (const edge of edges) {
    if (g.hasNode(edge.source) && g.hasNode(edge.target)) g.setEdge(edge.source, edge.target)
  }
  dagre.layout(g)
  return new Map(
    list.map((chapter) => {
      const { x, y } = g.node(chapter.id)
      return [chapter.id, { x: x - NODE_WIDTH / 2, y: y - NODE_HEIGHT / 2 }]
    }),
  )
}

// Where a new link goes: the engine takes the FIRST one whose condition holds,
// so anything placed after a link without condition would never be reached.
export function newLinkIndex(next) {
  const i = next.findIndex((link) => !hasAnyCondition(link.requires))
  return i < 0 ? next.length : i
}

// Chapters no path leads to from the start of the game.
function unreachable(list, entryId) {
  const byId = new Map(list.map((c) => [c.id, c]))
  const seen = new Set()
  const queue = [entryId]
  while (queue.length) {
    const id = queue.pop()
    if (seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const link of byId.get(id).next || []) queue.push(link.to)
  }
  return new Set(list.filter((c) => !seen.has(c.id)).map((c) => c.id))
}

// What a chapter contains, for its card. Walks choice branches too.
export function chapterContent(chapter) {
  const contactIds = new Set()
  let messages = 0
  let choices = 0
  const visit = (entries) => {
    for (const entry of entries || []) {
      if (entry.type === 'message' || entry.type === 'dm' || entry.type === 'appDm') {
        messages++
        const from = entry.from || entry.contact || entry.thread
        if (from && from !== 'me') contactIds.add(from)
      } else if (entry.type === 'choice') {
        // A single answer is the player speaking, not a choice.
        if (entry.options?.length === 1) messages++
        else choices++
        for (const option of entry.options || []) visit(option.then)
      }
    }
  }
  visit(chapter.timeline)
  return { contactIds: [...contactIds], messages, choices, empty: !chapter.timeline?.length }
}

// { nodes: [{id, type, position, data}], edges: [{id, source, target, type, label, data}] }
// — shape vue-flow consumes directly.
export function buildChapterGraph(chapters, entryChapterId) {
  const list = chapters || []
  const entryId = list.some((c) => c.id === entryChapterId) ? entryChapterId : list[0]?.id
  const lost = unreachable(list, entryId)

  const edges = []
  for (const chapter of list) {
    ;(chapter.next || []).forEach((link, i) => {
      if (!link?.to) return
      edges.push({
        id: `${chapter.id}->${i}`,
        source: chapter.id,
        target: link.to,
        type: 'chapterLink',
        data: { chapterId: chapter.id, index: i, link, count: chapter.next.length },
      })
    })
  }

  const positioned = new Map(list.filter((c) => c.position).map((c) => [c.id, c.position]))
  const fallback = fallbackPositions(list, edges, positioned)

  const nodes = list.map((chapter) => ({
    id: chapter.id,
    type: 'chapter',
    position: positioned.get(chapter.id) || fallback.get(chapter.id) || { x: 0, y: 0 },
    data: {
      chapter,
      isEnding: !(chapter.next || []).length,
      isStart: chapter.id === entryId,
      isLost: lost.has(chapter.id),
      // Every way out has a condition: the story stops when none holds.
      isOpenEnded:
        !!chapter.next?.length && chapter.next.every((link) => hasAnyCondition(link.requires)),
    },
  }))

  return { nodes, edges }
}
