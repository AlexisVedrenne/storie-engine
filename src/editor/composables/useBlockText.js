// The blocks of an app in words: their names, what they do, when they show.
import { computed } from 'vue'
import { BLOCK_KINDS } from '@/engine/customApps/blockKinds'
import { BLOCK_PRESETS } from '@/engine/customApps/blockPresets'
import { actionsOf } from '@/project/appBlocks'
import { useAppName } from '@/editor/composables/useAppName'
import { useFlowText } from '@/editor/composables/useFlowText'

// By intent. A window is not added among the blocks: it belongs to a screen.
const GROUPS = {
  show: ['header', 'text', 'image', 'avatar', 'row', 'badge', 'divider'],
  act: ['button', 'form', 'lookup', 'map'],
  arrange: ['card', 'layout', 'footer', 'tabs', 'tabPanel', 'overlay'],
  know: ['list', 'conversations', 'schedule', 'ledger'],
}

export function useBlockText() {
  const text = useFlowText()
  const { t, story } = text
  const appName = useAppName()

  const kindName = (type) => t(`appBuilder.kinds.${type}.name`)
  const screenName = (screen) =>
    screen?.label || (screen?.id === 'home' ? t('appBuilder.home') : screen?.id || '')

  const choices = computed(() => [
    ...Object.entries(GROUPS).flatMap(([group, types]) => [
      { section: t(`appBuilder.groups.${group}`) },
      ...types.map((type) => ({
        value: type,
        label: kindName(type),
        hint: t(`appBuilder.kinds.${type}.hint`),
        icon: BLOCK_KINDS.find((k) => k.type === type).icon,
      })),
    ]),
    { section: t('appBuilder.groups.ready') },
    ...BLOCK_PRESETS.map(({ id, icon }) => ({
      value: `+${id}`,
      label: t(`appBuilder.ready.${id}.name`),
      hint: t(`appBuilder.ready.${id}.hint`),
      icon,
    })),
  ])

  function actionText(action) {
    const say = (id, values) => t(`appBuilder.does.${id}`, values)
    const screens = (story.project?.customApps || []).flatMap((a) => a.screens || [])
    switch (action.type) {
      case 'navigateScreen':
        return say('go', { name: screenName(screens.find((s) => s.id === action.screenId)) || '?' })
      case 'openSheet':
        return say('go', { name: action.sheetId || '?' })
      case 'openApp': {
        const app = story.orderedApps.find((a) => a.id === action.appId)
        return say('go', { name: app ? appName(app) : '?' })
      }
      case 'effect':
        return text.effectTexts(action.effects).join(', ') || say('nothingYet')
      case 'toast':
        return say('toast', { text: action.toastText || '…' })
      case 'wait':
        return text.seconds(action.ms ?? 1000)
      default:
        return say(action.type)
    }
  }

  return {
    t,
    story,
    text,
    kindName,
    screenName,
    choices,
    marksOf: (block) => [
      ...[text.conditionText([block.requires])].filter(Boolean),
      ...actionsOf({ action: block.action }).map(actionText),
    ],
  }
}
