// The editor's fixed main menu: 6 sections that never move, each with its own
// tabs shown on top of the page. Game content (chapters, characters...) is
// never listed in the menu itself, only inside the page.
//
// A tab only NAMES a combination of the refs EditorPage.vue already has
// (`viewMode`, plus `dataSubTab` for the 'data' and 'game' views). Those refs stay the
// single source of truth: saving, undo history and search all rely on them.
export const SECTIONS = [
  { id: 'story', icon: 'account_tree', tabs: [{ id: 'chapters', viewMode: 'chapters' }] },
  {
    id: 'people',
    icon: 'person_outline',
    // One page for both: a group is opened from the same place as a character.
    tabs: [{ id: 'contacts', viewMode: 'data', dataSubTab: 'contacts', also: 'threads' }],
  },
  {
    id: 'phone',
    icon: 'smartphone',
    tabs: [
      { id: 'look', viewMode: 'game', dataSubTab: 'look' },
      { id: 'apps', viewMode: 'apps' },
      { id: 'sounds', viewMode: 'game', dataSubTab: 'sounds' },
      { id: 'seed', viewMode: 'seed' },
    ],
  },
  {
    id: 'logic',
    icon: 'bolt',
    tabs: [
      { id: 'flags', viewMode: 'data', dataSubTab: 'flags' },
      { id: 'reactions', viewMode: 'reactions' },
      { id: 'gestures', viewMode: 'interactions' },
      { id: 'sheets', viewMode: 'data', dataSubTab: 'schemas' },
    ],
  },
  { id: 'files', icon: 'image', tabs: [{ id: 'assets', viewMode: 'assets' }] },
  { id: 'languages', icon: 'translate', tabs: [{ id: 'i18n', viewMode: 'i18n' }] },
]

// Which menu entry and tab the current view belongs to.
export function locate(viewMode, dataSubTab) {
  for (const section of SECTIONS) {
    const tab = section.tabs.find(
      (x) =>
        x.viewMode === viewMode && (!x.dataSubTab || [x.dataSubTab, x.also].includes(dataSubTab)),
    )
    if (tab) return { section, tab }
  }
  // `dataSubTab` may still name a tab of the page being left.
  for (const section of SECTIONS) {
    const tab = section.tabs.find((x) => x.viewMode === viewMode)
    if (tab) return { section, tab }
  }
  return { section: SECTIONS[0], tab: SECTIONS[0].tabs[0] }
}
