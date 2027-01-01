<template>
  <p class="lead">{{ t('phoneSounds.hint') }}</p>
  <div class="sound-groups">
    <section v-for="(keys, group) in GROUPS" :key="group">
      <h2>{{ group === 'social' ? game.socialAppName || 'Pixly' : t(`phoneSounds.${group}`) }}</h2>
      <div v-for="key in keys" :key="key" class="sound" :data-sound="key">
        <button
          type="button"
          :aria-label="t('phoneSounds.listen', { name: t(`phoneSounds.names.${key}`) })"
          @click="listen(key)"
        >
          <q-icon :name="playing === key ? 'stop' : 'play_arrow'" size="20px" />
        </button>
        <span>{{ t(`phoneSounds.names.${key}`) }}</span>
        <AssetPick
          bare
          :model-value="game.sounds?.[key]"
          :kinds="['audio']"
          :none="t('phoneSounds.original')"
          :label="t('phoneSounds.change', { name: t(`phoneSounds.names.${key}`) })"
          @update:model-value="(path) => change(key, path)"
        >
          <span :class="{ original: !game.sounds?.[key] }">{{
            game.sounds?.[key]?.split('/').pop() || t('phoneSounds.original')
          }}</span>
          <q-icon name="expand_more" size="16px" />
        </AssetPick>
      </div>
    </section>
  </div>
</template>

<script setup>
// The small noises of the phone: each has one already, only the changed ones
// are stored (`game.sounds`).
import { onBeforeUnmount, ref } from 'vue'
import { resolveAssetUrl } from '@/engine/assets'
import { SOUND_FILES } from '@/engine/utils/sound'
import AssetPick from '@/editor/components/AssetPick.vue'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({ game: { type: Object, required: true } })
const { t } = useEditorI18n()

// Every key of SOUND_FILES, by where it is heard.
const GROUPS = {
  messages: ['sms-receive', 'sms-send'],
  calls: ['call-ringtone', 'call-accept', 'call-end'],
  social: [
    'dm-receive',
    'social-send',
    'social-like',
    'social-new-follower',
    'social-story-tap',
    'social-post-share',
  ],
  phone: ['system-boot', 'system-unlock', 'system-notification', 'system-low-battery'],
}

function change(key, path) {
  stop()
  if (path) {
    props.game.sounds ??= {}
    props.game.sounds[key] = path
  } else if (props.game.sounds) delete props.game.sounds[key]
}

const playing = ref(null)
let audio = null
function stop() {
  audio?.pause()
  audio = null
  playing.value = null
}
function listen(key) {
  const again = playing.value === key
  stop()
  if (again) return
  const own = props.game.sounds?.[key]
  audio = new Audio(own ? resolveAssetUrl(own) : SOUND_FILES[key])
  playing.value = key
  audio.onended = stop
  audio.play().catch(stop)
}
onBeforeUnmount(stop)
</script>

<style scoped>
.lead {
  margin: 0 0 24px;
  color: var(--color-text-muted);
}

.sound-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
  gap: 32px 48px;
}

h2 {
  margin: 0 0 8px;
  font: 650 19px / 1.3 var(--font-title);
}

.sound {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-height: 46px;
  border-bottom: 1px solid var(--color-border);
}

.sound > button {
  display: flex;
  padding: 6px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--color-accent);
  cursor: pointer;
}

.sound > button:hover {
  background: var(--color-surface-hover);
}

.original {
  color: var(--color-text-muted);
  font-weight: 400;
}
</style>
