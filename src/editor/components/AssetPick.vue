<template>
  <div class="asset-pick">
    <PickMenu
      :plain="bare"
      :aria-label="label || undefined"
      :model-value="modelValue || null"
      :options="options"
      @update:model-value="choose"
      ><slot>{{ name || none }}</slot></PickMenu
    >
    <template v-if="bare" />
    <img
      v-else-if="category === 'image'"
      class="preview"
      :src="resolveAssetUrl(modelValue)"
      alt=""
    />
    <video
      v-else-if="category === 'video'"
      class="preview"
      :src="resolveAssetUrl(modelValue)"
      muted
      controls
    />
    <AudioPreview v-else-if="category === 'audio'" :src="resolveAssetUrl(modelValue)" />
  </div>
</template>

<script setup>
// A file of the game, chosen by looking at it: everything already in the
// project, folder by folder, or a new one from the computer.
import { computed, onMounted } from 'vue'
import { Notify } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import { resolveAssetUrl } from '@/engine/assets'
import AudioPreview from '@/editor/components/AudioPreview.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useAssetLibrary } from '@/editor/composables/useAssetLibrary'
import { categorizeAsset } from '@/editor/utils/assetCategory'
import { useEditorI18n } from '@/editor/i18n'

const props = defineProps({
  modelValue: { type: String, default: '' },
  // What can go there, among 'image', 'video' and 'audio'.
  kinds: { type: Array, default: () => ['image'] },
  none: { type: String, required: true },
  // Only the button, with the default slot as its content: no preview.
  bare: { type: Boolean, default: false },
  label: { type: String, default: '' },
  // { path, label }: a shortcut to a file already chosen elsewhere.
  sameAs: { type: Object, default: null },
  // Whose file it is: an import goes in that person's folder.
  contactId: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useEditorI18n()
const story = useStoryStore()
const { files, refresh } = useAssetLibrary()

const IMPORT = '+import'
const REMOVE = '+remove'
const SAME = '+same'
const fileName = (path) => path.split('/').pop()
const name = computed(() => fileName(props.modelValue || ''))
const category = computed(() => (props.modelValue ? categorizeAsset(props.modelValue) : ''))

const options = computed(() => {
  const folders = new Map()
  for (const path of files.value) {
    const kind = categorizeAsset(path)
    if (!props.kinds.includes(kind)) continue
    const folder = path.split('/').slice(0, -1).join(' › ')
    if (!folders.has(folder)) folders.set(folder, [])
    folders.get(folder).push({
      value: path,
      label: fileName(path),
      thumb: kind === 'image' ? resolveAssetUrl(path) : undefined,
    })
  }
  return [
    { value: IMPORT, label: t('assetPick.import') },
    ...(props.sameAs && props.sameAs.path !== props.modelValue
      ? [{ value: SAME, label: props.sameAs.label }]
      : []),
    ...(props.modelValue ? [{ value: REMOVE, label: t('assetPick.remove'), danger: true }] : []),
    ...[...folders]
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([folder, list]) => [{ section: folder || t('assetPick.root') }, ...list]),
  ]
})

// Files can change outside of the editor: look again each time.
onMounted(() => refresh().catch(() => {}))

async function choose(value) {
  if (value === REMOVE) emit('update:modelValue', undefined)
  else if (value === SAME) emit('update:modelValue', props.sameAs.path)
  else if (value !== IMPORT) emit('update:modelValue', value)
  else {
    try {
      const path = await window.storieAPI.importAsset({
        rootPath: story.project.rootPath,
        suggestedFolder: props.contactId ? `images/${props.contactId}` : '',
        accept:
          props.kinds.length > 1 ? 'any' : { image: 'images' }[props.kinds[0]] || props.kinds[0],
      })
      if (!path) return
      emit('update:modelValue', path)
      refresh().catch(() => {})
    } catch (err) {
      Notify.create({ type: 'negative', message: err.message || String(err) })
    }
  }
}
</script>

<style scoped>
.preview {
  display: block;
  max-width: 160px;
  max-height: 120px;
  margin: 2px var(--space-2) var(--space-1);
  border-radius: var(--radius-md);
}
</style>
