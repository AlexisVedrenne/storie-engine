<template>
  <div class="chapter-node" @click="data.onSelect">
    <Handle type="target" :position="Position.Left" class="in-handle" />
    <div class="node-head">
      <div class="node-title" :title="name">{{ name }}</div>
      <q-icon v-if="data.isVisited" name="check_circle" size="14px" class="visited-badge">
        <q-tooltip>{{ t('chapterGraph.visitedTooltip') }}</q-tooltip>
      </q-icon>
      <q-btn
        dense
        flat
        round
        icon="more_horiz"
        size="sm"
        class="nodrag"
        :aria-label="t('chapterMap.options', { name })"
        @click.stop
      >
        <q-menu class="nav-menu">
          <q-list>
            <q-item
              v-for="a in actions"
              :key="a.label"
              v-close-popup
              clickable
              :class="{ danger: a.danger }"
              @click="a.run()"
            >
              <q-item-section avatar><q-icon :name="a.icon" /></q-item-section>
              <q-item-section>{{ a.label }}</q-item-section>
            </q-item>
          </q-list>
        </q-menu>
      </q-btn>
    </div>

    <div class="node-summary" :title="data.summary">{{ data.summary }}</div>

    <div class="node-foot">
      <button v-if="data.isEnding" type="button" class="foot-btn nodrag" @click.stop>
        <q-icon name="flag" size="14px" />
        <span class="ellipsis">{{
          t('chapterMap.end', {
            title: data.chapter.endScreen?.title || t('chapterMap.defaultEnd'),
          })
        }}</span>
        <q-menu
          class="bubble"
          anchor="center right"
          self="center left"
          :offset="[14, 0]"
          @before-show="data.onEndOpen()"
          @hide="data.onEndSave()"
        >
          <div class="bubble-title">
            <span>{{ t('chapterMap.endTitle') }}</span>
            <q-btn v-close-popup dense flat round icon="close" size="sm">
              <q-tooltip>{{ t('common.close') }}</q-tooltip>
            </q-btn>
          </div>
          <dl v-if="data.chapter.endScreen" class="bubble-rows">
            <dt>{{ t('chapterMap.after') }}</dt>
            <dd class="plain-value">{{ name }}</dd>
            <dt>{{ t('chapterEndScreen.titleLabel') }}</dt>
            <dd>
              <input
                v-model="data.chapter.endScreen.title"
                class="text-value"
                type="text"
                :placeholder="t('chapterMap.defaultEnd')"
                :aria-label="t('chapterEndScreen.titleLabel')"
              />
            </dd>
            <dt>{{ t('chapterMap.endText') }}</dt>
            <dd>
              <textarea
                v-model="data.chapter.endScreen.text"
                class="text-value"
                rows="3"
                :placeholder="t('chapterMap.noText')"
                :aria-label="t('chapterMap.endText')"
              />
            </dd>
          </dl>
          <div v-if="data.chapter.endScreen" class="bubble-asset">
            <AssetField v-model="data.chapter.endScreen.image" />
          </div>
        </q-menu>
      </button>
      <button
        v-else-if="data.isOpenEnded"
        type="button"
        class="foot-btn bad nodrag"
        :title="t('chapterMap.mayStop')"
        @click.stop="adding = true"
      >
        <span class="ellipsis">{{ t('chapterMap.noOtherwise') }}</span>
      </button>
      <span v-else-if="data.isLost" class="foot-note bad">{{ t('chapterMap.lost') }}</span>
      <span v-else-if="data.isStart" class="foot-note">{{ t('chapterMap.start') }}</span>
    </div>

    <!-- Drag it to another chapter, or to an empty spot for a new one; a
         plain click offers the same choices as a menu. -->
    <Handle
      type="source"
      :position="Position.Right"
      class="add-handle"
      :title="t('chapterMap.addLink')"
      :aria-label="t('chapterMap.addLinkTo', { name })"
      role="button"
      tabindex="0"
      @click.stop="adding = true"
      @keydown.enter.stop="adding = true"
      >+</Handle
    >
    <span class="add-anchor">
      <q-menu v-model="adding" no-parent-event class="nav-menu" max-height="360px">
        <q-list dense>
          <q-item clickable @click="link(null)">
            <q-item-section>+ {{ t('chapterGraph.newChapter') }}</q-item-section>
          </q-item>
          <q-separator v-if="freeTargets.length" />
          <q-item v-for="c in freeTargets" :key="c.value" clickable @click="link(c.value)">
            <q-item-section>{{ c.label }}</q-item-section>
          </q-item>
        </q-list>
      </q-menu>
    </span>
  </div>
</template>

<script setup>
// One chapter on the map: what it contains, whether the story can stop there,
// and everything that can be done to it. Project changes go through `data`
// callbacks (see ChapterGraph.vue).
import { computed, ref } from 'vue'
import { Handle, Position } from '@vue-flow/core'
import AssetField from '@/editor/components/AssetField.vue'
import { useEditorI18n } from '@/editor/i18n'

const { t } = useEditorI18n()
const props = defineProps({
  data: { type: Object, required: true },
})

const adding = ref(false)
function link(to) {
  adding.value = false
  props.data.onLink(to)
}
const name = computed(() => props.data.chapter.title || props.data.chapter.id)
const freeTargets = computed(() => {
  const linked = new Set((props.data.chapter.next || []).map((link) => link.to))
  return props.data.targets.filter((c) => c.value !== props.data.chapter.id && !linked.has(c.value))
})
const actions = computed(() => [
  { icon: 'edit', label: t('chapterMap.write'), run: props.data.onSelect },
  { icon: 'play_arrow', label: t('chapterMap.play'), run: props.data.onPreview },
  { icon: 'content_copy', label: t('chapterGraph.duplicate'), run: props.data.onDuplicate },
  ...(props.data.isStart
    ? []
    : [{ icon: 'flag_circle', label: t('chapterMap.startHere'), run: props.data.onStartHere }]),
  { icon: 'delete', label: t('common.delete'), run: props.data.onDelete, danger: true },
])
</script>

<style scoped>
/* Fixed height, in step with chapterGraph.js's NODE_HEIGHT. */
.chapter-node {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 220px;
  height: 88px;
  padding: var(--space-2) var(--space-1) var(--space-2) var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  cursor: pointer;
}

.chapter-node:hover {
  border-color: var(--color-accent);
}

.node-head {
  display: flex;
  align-items: center;
  height: 24px;
}

.node-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-title);
  font-size: 15px;
  font-weight: 650;
  color: var(--color-text);
}

.visited-badge {
  color: var(--color-success);
}

.node-summary {
  padding-right: var(--space-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 18px;
  color: var(--color-text-muted);
}

.node-foot {
  display: flex;
  margin-top: auto;
  padding-right: var(--space-4);
  font-size: 12px;
  line-height: 18px;
  color: var(--color-accent);
}

.foot-btn {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
  margin-left: -6px;
  padding: 1px 6px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.foot-btn:hover {
  background: var(--color-surface-hover);
}

.bad {
  color: var(--color-danger);
}

.foot-btn.bad {
  border: 1px dashed var(--color-danger);
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.in-handle {
  opacity: 0;
}

.add-handle {
  right: -13px;
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--color-border);
  border-radius: 50%;
  background: var(--color-surface);
  color: var(--color-accent);
  font-size: 17px;
  line-height: 1;
}

.add-handle:hover {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.add-anchor {
  position: absolute;
  right: 0;
  top: 60px;
  width: 1px;
  height: 1px;
}

.bubble-asset {
  padding: 0 var(--space-2);
}

.danger {
  color: var(--color-danger);
}
</style>
