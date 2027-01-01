// The screens of an author-made app as a tree of blocks: walking it, moving
// things around, and keeping what points to a screen or a window right. Pure.

// Every list of blocks held by a block: its own, the model of a list, the
// tabs of a panel, the places of a map.
export function childLists(block) {
  return [
    block.blocks,
    block.template,
    ...(block.tabs || []).map((tab) => tab.blocks),
    ...(block.pois || []).map((poi) => poi.content),
  ].filter(Array.isArray)
}

// visit(block, list, around): `around` is the nearest `list` block above it.
export function walkBlocks(list, visit, around = null) {
  for (const block of [...(list || [])]) {
    visit(block, list, around)
    for (const child of childLists(block)) {
      walkBlocks(child, visit, block.type === 'list' ? block : around)
    }
  }
}

const appLists = (app) => (app.screens || []).map((screen) => screen.blocks || [])

export function countInside(block) {
  let n = 0
  for (const list of childLists(block)) walkBlocks(list, () => n++)
  return n
}

export const holdsList = (block, list) =>
  childLists(block).some((own) => own === list || own.some((child) => holdsList(child, list)))

// Files written by hand or by an older editor can lack an empty list, and
// nothing could be dropped in there.
export function fillLists(app) {
  app.screens ??= []
  if (!app.screens.length) app.screens.push({ id: 'home', label: '', blocks: [] })
  for (const screen of app.screens) {
    screen.blocks ??= []
    walkBlocks(screen.blocks, (block) => {
      if (['card', 'layout', 'footer', 'overlay', 'sheet'].includes(block.type)) block.blocks ??= []
      if (block.type === 'list') block.template ??= []
      if (['tabs', 'tabPanel'].includes(block.type)) block.tabs ??= []
      if (block.type === 'tabPanel') for (const tab of block.tabs) tab.blocks ??= []
      if (block.type === 'lookup') block.results ??= []
      if (block.type === 'map') block.pois ??= []
    })
  }
}

// The windows of a screen: [{ sheet, list }]
export function sheetsOf(screen) {
  const found = []
  walkBlocks(screen?.blocks, (block, list) => {
    if (block.type === 'sheet') found.push({ sheet: block, list })
  })
  return found
}

// What a block does when touched, the steps of a sequence one by one.
export function actionsOf(block) {
  const flat = (action) =>
    !action || action.type === 'none'
      ? []
      : action.type === 'sequence'
        ? (action.steps || []).flatMap(flat)
        : [action]
  return [block, ...(block.results || []), ...(block.pois || [])].flatMap((x) => flat(x.action))
}

// Windows are known by their name.
export function renameSheet(app, sheet, name) {
  const before = sheet.sheetId
  sheet.sheetId = name
  for (const list of appLists(app)) {
    walkBlocks(list, (block) => {
      for (const action of actionsOf(block)) {
        if (action.type === 'openSheet' && action.sheetId === before) action.sheetId = name
      }
    })
  }
}
