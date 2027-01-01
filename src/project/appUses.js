// How many steps of the story need an app of the phone: hiding it would make
// them disappear from the game without a word (see ENTRY_TYPE_APP in
// engine/apps/appIds.js, passed in to keep this module pure).
import { walkSteps } from './personUses'

// { appId: number }
export function appUseCounts(project, typeApp) {
  const counts = {}
  for (const chapter of project?.chapters || []) {
    walkSteps(chapter.timeline, (entry) => {
      const apps = new Set([entry.app, entry.landApp, typeApp[entry.type]])
      if (entry.type === 'choice' && !entry.app) apps.add(entry.thread ? 'social' : 'messages')
      if (entry.type === 'fakeTyping') apps.add(entry.mode === 'dm' ? 'social' : 'messages')
      for (const app of apps) if (app) counts[app] = (counts[app] || 0) + 1
    })
  }
  return counts
}
