// What the list and the diagram share about timeline entries: the form of each
// kind of step without branches, and what a new one starts with.
import { CUSTOM_ENTRY_TYPES, CUSTOM_ENTRY_TYPE_BY_TYPE } from '@/engine/apps/entryTypeRegistry'
import PostEntryForm from '@/editor/components/entries/PostEntryForm.vue'
import PhotoEntryForm from '@/editor/components/entries/PhotoEntryForm.vue'
import StoryEntryForm from '@/editor/components/entries/StoryEntryForm.vue'
import ReelEntryForm from '@/editor/components/entries/ReelEntryForm.vue'
import CallEntryForm from '@/editor/components/entries/CallEntryForm.vue'
import EffectEntryForm from '@/editor/components/entries/EffectEntryForm.vue'
import VfxEntryForm from '@/editor/components/entries/VfxEntryForm.vue'
import MusicEntryForm from '@/editor/components/entries/MusicEntryForm.vue'
import TimeskipEntryForm from '@/editor/components/entries/TimeskipEntryForm.vue'
import HallucinationEntryForm from '@/editor/components/entries/HallucinationEntryForm.vue'
import FakeTypingEntryForm from '@/editor/components/entries/FakeTypingEntryForm.vue'
import PauseEntryForm from '@/editor/components/entries/PauseEntryForm.vue'

export const STEP_FORMS = {
  post: PostEntryForm,
  photo: PhotoEntryForm,
  story: StoryEntryForm,
  reel: ReelEntryForm,
  call: CallEntryForm,
  effect: EffectEntryForm,
  vfx: VfxEntryForm,
  music: MusicEntryForm,
  timeskip: TimeskipEntryForm,
  hallucination: HallucinationEntryForm,
  fakeTyping: FakeTypingEntryForm,
  pause: PauseEntryForm,
  ...Object.fromEntries(CUSTOM_ENTRY_TYPES.map((def) => [def.type, def.form])),
}

// `type` can also be `appDm::<app id>`, the list's own shortcut.
export function newEntry(type, story) {
  const firstContactId = () => story.contactsList.find((c) => c.id !== 'me')?.id
  const contact = firstContactId()
  if (type.startsWith('appDm::')) {
    return { type: 'appDm', app: type.slice(7), thread: contact, from: contact, text: '' }
  }
  switch (type) {
    case 'message':
      return { type, contact, text: '' }
    case 'choice':
      return { type, contact, prompt: '', options: [{ text: '', then: [] }] }
    case 'post':
      return { type, author: contact, content: '' }
    case 'photo':
      return { type, from: contact, url: '' }
    case 'story':
      return { type, contact, emoji: '✨' }
    case 'dm':
      return { type, thread: contact, from: contact, text: '' }
    case 'reel':
      return { type, author: contact, media: '' }
    case 'call':
      return { type, contact, script: [] }
    case 'effect':
      return { type, effects: {} }
    case 'vfx':
      return { type, mode: 'start', effect: 'glitch', duration: 1200 }
    case 'music':
      return { type, mode: 'start', track: '', title: '', loop: true }
    case 'interaction':
      return {
        type,
        interactionId: story.project?.gameConfig?.interactions?.[0]?.id || '',
        blocking: true,
        onWin: {},
        onLose: {},
      }
    case 'hallucination':
      return { type, messages: [], enterEffect: 'glitch', exitEffect: 'glitch' }
    case 'fakeTyping':
      return { type, mode: 'sms', contact, duration: 2000 }
    case 'pause':
      return { type, duration: 1000 }
    default:
      return CUSTOM_ENTRY_TYPE_BY_TYPE[type]?.defaultEntry({ firstContactId }) || { type }
  }
}
