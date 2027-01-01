// "+ New information": asks for a sentence, adds it to what the game remembers
// and gives its key. Used wherever a condition or a consequence is written.
import { Dialog, Notify } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import { collectFlags } from '@/project/collectFlags'
import { serializeGame } from '@/project/serializeChapter'
import { uniqueId } from '@/editor/utils/uniqueId'
import { useEditorI18n } from '@/editor/i18n'

export function useNewInfo() {
  const { t } = useEditorI18n()
  const story = useStoryStore()

  return (onCreated) =>
    Dialog.create({
      title: t('conditions.newInfoTitle'),
      message: t('conditions.newInfoHint'),
      prompt: { model: '', type: 'text', isValid: (v) => !!v.trim() },
      cancel: true,
    }).onOk(async (raw) => {
      const label = raw.trim()
      const game = story.project.gameConfig
      if (!game.flags) game.flags = {}
      const key = uniqueId(
        label,
        collectFlags(story.project).map((f) => f.key),
        'info',
      )
      game.flags[key] = { label, boolean: true }
      onCreated(key)
      // game.js is its own file, not the one the sentence is saved with.
      try {
        await window.storieAPI.saveGame({
          rootPath: story.project.rootPath,
          source: serializeGame(game),
        })
      } catch (err) {
        Notify.create({ type: 'negative', message: err.message || String(err) })
      }
    })
}
