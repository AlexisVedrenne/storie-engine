<template>
  <q-dialog v-model="shown" @before-show="before = snapshot()" @hide="save">
    <q-card class="bubble game-settings">
      <div class="bubble-title">
        <span>{{ t('gameSettings.title') }}</span>
        <q-btn v-close-popup dense flat round icon="close" size="sm">
          <q-tooltip>{{ t('common.close') }}</q-tooltip>
        </q-btn>
      </div>
      <dl class="bubble-rows">
        <dt>{{ t('gameSettings.name') }}</dt>
        <dd>
          <input
            v-model="game.title"
            class="text-value"
            type="text"
            :placeholder="t('gameSettings.name')"
            :aria-label="t('gameSettings.name')"
          />
        </dd>
        <dt>{{ t('gameSettings.icon') }}</dt>
        <dd><AssetPick v-model="game.icon" :none="t('phoneLook.original')" /></dd>
        <dt>{{ t('gameSettings.startsWith') }}</dt>
        <dd>
          <PickMenu
            :model-value="story.project.manifest?.entryChapterId || ''"
            :options="chapters"
            @update:model-value="setStart"
          />
        </dd>
        <dt>{{ t('gameSettings.adults') }}</dt>
        <dd>
          <PickMenu
            :model-value="!!game.matureContent"
            :options="[
              { value: false, label: t('gameSettings.noWarning') },
              { value: true, label: t('gameSettings.warning') },
            ]"
            @update:model-value="(v) => (game.matureContent = v || undefined)"
          />
        </dd>
        <dt>{{ t('gameSettings.credits') }}</dt>
        <dd>
          <textarea
            v-model="game.credits"
            class="text-value"
            rows="5"
            :placeholder="t('gameSettings.noCredits')"
            :aria-label="t('gameSettings.credits')"
          />
        </dd>
      </dl>
    </q-card>
  </q-dialog>
</template>

<script setup>
// What concerns the whole game rather than its phone. Opened from the project
// menu, over any page: it saves by itself when closed, since the page below
// may be watching another file.
import { computed, ref } from 'vue'
import { Notify } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import { serializeGame } from '@/project/serializeChapter'
import AssetPick from '@/editor/components/AssetPick.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useEditorI18n } from '@/editor/i18n'

const { t } = useEditorI18n()
const story = useStoryStore()
const game = computed(() => story.project.gameConfig)
const shown = ref(false)

const chapters = computed(() => [
  { value: '', label: t('gameSettings.firstChapter') },
  ...story.project.chapters.map((c) => ({ value: c.id, label: c.title || c.id })),
])

const failed = (err) => Notify.create({ type: 'negative', message: err.message || String(err) })

// The first chapter is in project.json, not in game.js.
function setStart(id) {
  story.project.manifest ??= {}
  story.project.manifest.entryChapterId = id || undefined
  window.storieAPI
    .saveManifest({
      rootPath: story.project.rootPath,
      manifest: JSON.parse(JSON.stringify(story.project.manifest)),
    })
    .catch(failed)
}

const snapshot = () => serializeGame(game.value)
const before = ref('')
function save() {
  const source = snapshot()
  if (source === before.value) return
  window.storieAPI.saveGame({ rootPath: story.project.rootPath, source }).catch(failed)
}

defineExpose({ open: () => (shown.value = true) })
</script>

<style scoped>
.game-settings {
  width: 460px;
  max-width: 92vw;
  padding: 16px;
  border-radius: 16px;
  font-family: var(--font-ui);
}

.game-settings .bubble-rows {
  grid-template-columns: 130px minmax(0, 1fr);
}
</style>
