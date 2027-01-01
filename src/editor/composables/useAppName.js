// The name of an app as the player reads it: a built-in one is translated by
// the game itself, unless the social network was given another name.
import { useI18n } from 'vue-i18n'
import { useStoryStore } from '@/engine/stores/story'

export function useAppName() {
  const { t } = useI18n()
  const story = useStoryStore()
  return (app) => {
    if (app.id === 'social' && story.gameConfig?.socialAppName)
      return story.gameConfig.socialAppName
    return app.labelKey ? t(app.labelKey) : app.label || app.id
  }
}
