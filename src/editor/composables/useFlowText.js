// Everything the chapter diagram says in words: names, icons, one-line
// summaries, conditions and consequences.
import { useStoryStore } from '@/engine/stores/story'
import { CUSTOM_ENTRY_TYPE_BY_TYPE } from '@/engine/apps/entryTypeRegistry'
import { describeRequires, hasAnyCondition } from '@/project/conditions'
import { describeEffects } from '@/project/effects'
import { flowContent } from '@/project/chapterFlow'
import { entryTypeLabel } from '@/editor/i18n/sharedOverrides'
import { useEditorI18n } from '@/editor/i18n'

const ICONS = {
  post: 'dynamic_feed',
  photo: 'photo',
  story: 'auto_awesome',
  reel: 'movie',
  call: 'call',
  effect: 'bookmark_added',
  vfx: 'broken_image',
  music: 'music_note',
  timeskip: 'update',
  interaction: 'touch_app',
  hallucination: 'blur_on',
  fakeTyping: 'more_horiz',
  pause: 'pause',
}

export function useFlowText() {
  const story = useStoryStore()
  const { t, locale } = useEditorI18n()

  const count = (n, one, many) => (n ? t(`chapterFlow.${n > 1 ? many : one}`, { n }) : '')
  const seconds = (ms) =>
    t('chapterFlow.seconds', {
      n: (ms / 1000).toLocaleString(locale?.value, { maximumFractionDigits: 1 }),
    })
  const filled = (parts) => parts.filter(Boolean).join(', ')
  const fileName = (path) => (path || '').split(/[\\/]/).pop()

  function personName(id) {
    if (id === 'me') return t('chapterFlow.player')
    return story.project?.contacts?.find((c) => c.id === id)?.name || id || '?'
  }
  function conversationName(id) {
    return story.project?.threads?.find((g) => g.id === id)?.name || personName(id)
  }
  function isGroup(id) {
    return !!story.project?.threads?.some((g) => g.id === id)
  }
  function appName(app) {
    if (app === 'sms') return t('chapterFlow.sms')
    if (app === 'pixly') return 'Pixly'
    return story.project?.customApps?.find((a) => a.id === app)?.label || app
  }
  const channelText = (channel) =>
    t('chapterFlow.channel', { app: appName(channel.app), name: conversationName(channel.with) })

  function conditionText(conds) {
    const texts = (conds || [])
      .filter(hasAnyCondition)
      .map((requires) => describeRequires(requires, story.project, t))
    return texts.length
      ? t('chapterFlow.onlyIf', { text: texts.join(` ${t('conditions.and')} `) })
      : ''
  }
  const effectTexts = (effects) => describeEffects(effects, story.project, t)

  function kindName(type) {
    return ICONS[type]
      ? t(`chapterFlow.kinds.${type}`)
      : CUSTOM_ENTRY_TYPE_BY_TYPE[type]
        ? entryTypeLabel(CUSTOM_ENTRY_TYPE_BY_TYPE[type])
        : type
  }
  const kindIcon = (type) => ICONS[type] || CUSTOM_ENTRY_TYPE_BY_TYPE[type]?.icon || 'help_outline'

  function summary(entry) {
    const from = (id) => t('chapterFlow.from', { name: personName(id) })
    switch (entry.type) {
      case 'post':
        return entry.content ? `${personName(entry.author)} : ${entry.content}` : from(entry.author)
      case 'photo':
        return entry.caption || from(entry.from)
      case 'story':
        return filled([from(entry.contact), entry.caption || entry.emoji])
      case 'reel':
        return entry.caption || from(entry.author)
      case 'call':
        return filled([
          t('chapterFlow.calls', { name: personName(entry.contact) }),
          count(entry.script?.length, 'line', 'lines'),
        ])
      case 'effect':
        return effectTexts(entry.effects).join(' · ') || t('chapterFlow.nothing')
      case 'vfx':
        if (entry.mode === 'stop') return t('chapterFlow.vfxStop')
        return filled([
          t(`entries.vfx.kinds.${entry.effect || 'glitch'}`),
          entry.duration ? seconds(entry.duration) : t('chapterFlow.untilStopped'),
        ])
      case 'music':
        if (entry.mode === 'stop') return t('chapterFlow.musicStop')
        return entry.title || fileName(entry.track) || t('chapterFlow.noTrack')
      case 'timeskip':
        return filled([entry.label, entry.date, entry.clock]) || t('chapterFlow.nothing')
      case 'interaction':
        return (
          story.project?.gameConfig?.interactions?.find((d) => d.id === entry.interactionId)
            ?.name ||
          entry.interactionId ||
          t('chapterFlow.noGesture')
        )
      case 'hallucination':
        return (
          count(entry.messages?.length, 'fakeMessage', 'fakeMessages') || t('chapterFlow.nothing')
        )
      case 'fakeTyping':
        return t('chapterFlow.typesFor', {
          name: personName(entry.mode === 'dm' ? entry.from : entry.contact),
          time: seconds(entry.duration ?? 2000),
        })
      case 'pause':
        return seconds(entry.duration ?? 1000)
      default:
        return entry.subject || entry.title || entry.text || ''
    }
  }

  function contentText(nodes) {
    const c = flowContent(nodes)
    const names = c.people.slice(0, 3).map(personName).join(', ')
    return (
      filled([
        names && names + (c.people.length > 3 ? '…' : ''),
        count(c.messages, 'message', 'messages'),
        count(c.choices, 'choice', 'choices'),
        count(c.others, 'other', 'others'),
      ]) || t('chapterFlow.empty')
    )
  }

  return {
    t,
    story,
    seconds,
    personName,
    isGroup,
    channelText,
    conditionText,
    effectTexts,
    kindName,
    kindIcon,
    summary,
    contentText,
  }
}
