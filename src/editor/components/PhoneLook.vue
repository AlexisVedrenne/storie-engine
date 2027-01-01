<template>
  <div class="trio">
    <section>
      <h2>{{ t('phoneLook.lock') }}</h2>
      <PhoneGlimpse screen="lock" />
      <dl class="bubble-rows">
        <dt>{{ t('phoneLook.wallpaper') }}</dt>
        <dd>
          <AssetPick v-model="game.lockWallpaper" :none="t('phoneLook.sameAsHome')" />
        </dd>
      </dl>
    </section>

    <section>
      <h2>{{ t('phoneLook.home') }}</h2>
      <PhoneGlimpse screen="home" />
      <dl class="bubble-rows">
        <dt>{{ t('phoneLook.wallpaper') }}</dt>
        <dd><AssetPick v-model="game.wallpaper" :none="t('phoneLook.drawn')" /></dd>
        <dt>{{ t('editorNav.tabs.apps') }}</dt>
        <dd>
          <button type="button" class="link" @click="emit('apps')">
            {{ t('phoneLook.sortApps') }}
          </button>
        </dd>
      </dl>
    </section>

    <section>
      <h2>{{ t('phoneLook.everywhere') }}</h2>
      <PhoneGlimpse>
        <div class="talk">
          <b>{{ sampleName }}</b>
          <span class="them">{{ t('phoneLook.sampleThem') }}</span>
          <span class="me">{{ t('phoneLook.sampleMe') }}</span>
          <strong>{{ game.osName || 'PhoneOS' }}</strong>
        </div>
      </PhoneGlimpse>
      <dl class="bubble-rows">
        <dt>{{ t('people.color') }}</dt>
        <dd>
          <ColorPick
            v-model="game.accentColor"
            fallback="#4c8bf5"
            :none="t('phoneLook.original')"
            :label="t('people.color')"
          />
        </dd>
        <dt>{{ t('phoneLook.case') }}</dt>
        <dd>
          <ColorPick
            v-model="game.caseColor"
            fallback="#0b0b12"
            :none="t('phoneLook.original')"
            :label="t('phoneLook.case')"
          />
        </dd>
        <dt>{{ t('phoneLook.system') }}</dt>
        <dd>
          <input
            v-model="game.osName"
            class="text-value"
            type="text"
            placeholder="PhoneOS"
            :aria-label="t('phoneLook.system')"
          />
        </dd>
        <dt>{{ t('phoneLook.social') }}</dt>
        <dd>
          <input
            v-model="game.socialAppName"
            class="text-value"
            type="text"
            placeholder="Pixly"
            :aria-label="t('phoneLook.social')"
          />
        </dd>
      </dl>
    </section>
  </div>
</template>

<script setup>
// What the phone looks like, set under each of its screens.
import { computed } from 'vue'
import { useStoryStore } from '@/engine/stores/story'
import AssetPick from '@/editor/components/AssetPick.vue'
import ColorPick from '@/editor/components/ColorPick.vue'
import PhoneGlimpse from '@/editor/components/PhoneGlimpse.vue'
import { useEditorI18n } from '@/editor/i18n'

defineProps({ game: { type: Object, required: true } })
const emit = defineEmits(['apps'])
const { t } = useEditorI18n()
const story = useStoryStore()

const sampleName = computed(() => story.contactsList.find((c) => c.id !== 'me')?.name || '')
</script>

<style scoped>
.trio {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(310px, 1fr));
  gap: 40px 32px;
  justify-items: center;
}

section {
  width: 330px;
}

h2 {
  margin: 0 0 14px;
  font: 650 19px / 1.3 var(--font-title);
}

.bubble-rows {
  margin-top: 16px;
}

.link {
  padding: 5px var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.link:hover {
  background: var(--color-surface-hover);
}

.talk {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  height: 100%;
  padding: 54px 20px 40px;
  font-size: 17px;
}

.talk b {
  align-self: center;
  margin-bottom: 20px;
  font-size: 20px;
}

.them,
.me {
  max-width: 80%;
  padding: 10px 16px;
  border-radius: 20px;
  background: #322d3f;
}

.me {
  align-self: flex-end;
  background: var(--phone-accent, #4c8bf5);
}

.talk strong {
  align-self: center;
  margin-top: auto;
  font-size: 26px;
}
</style>
