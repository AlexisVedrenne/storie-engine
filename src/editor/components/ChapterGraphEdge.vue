<template>
  <BaseEdge
    :path="path[0]"
    :interaction-width="22"
    :style="{ stroke: data.isOpen ? 'var(--color-accent)' : undefined }"
  />
  <EdgeLabelRenderer>
    <button
      type="button"
      class="link-tag nodrag nopan"
      :class="[tag.tone, { open: data.isOpen, tight }]"
      :style="{
        transform: `translate(-50%, -50%) translate(${path[1]}px, ${path[2] + (tight ? 34 : 0)}px)`,
      }"
      :title="description || undefined"
      :aria-label="t('chapterMap.editLink', { from: data.from, to: data.to, when: tag.text })"
      @click="data.onOpen(true)"
    >
      <span class="link-text">{{ tag.text }}</span>
      <q-menu
        :model-value="data.isOpen"
        no-parent-event
        class="bubble"
        anchor="center right"
        self="center left"
        :offset="[14, 0]"
        @update:model-value="(v) => data.onOpen(v)"
      >
        <div class="bubble-title">
          <span>{{ t('chapterMap.linkTitle') }}</span>
          <q-btn v-close-popup dense flat round icon="close" size="sm">
            <q-tooltip>{{ t('common.close') }}</q-tooltip>
          </q-btn>
        </div>
        <dl class="bubble-rows">
          <dt>{{ t('chapterMap.after') }}</dt>
          <dd class="plain-value">{{ data.from }}</dd>
          <dt>{{ t('chapterMap.goTo') }}</dt>
          <dd>
            <PickMenu
              :model-value="data.link.to"
              :options="data.targets"
              :placeholder="data.link.to"
              @update:model-value="(to) => data.onEdit({ to })"
            />
          </dd>
          <dt>{{ t('chapterMap.onlyIf') }}</dt>
          <dd>
            <ConditionSentences
              :model-value="data.link.requires || null"
              :none="isFallback ? t('chapterMap.otherwiseHint') : t('chapterMap.always')"
              @update:model-value="(requires) => data.onEdit({ requires })"
            />
          </dd>
          <dt>{{ t('chapterMap.name') }}</dt>
          <dd>
            <input
              class="text-value"
              type="text"
              :value="data.link.label || ''"
              :placeholder="t('chapterMap.noName')"
              :aria-label="t('chapterMap.name')"
              @change="(e) => data.onEdit({ label: e.target.value.trim() || undefined })"
            />
          </dd>
        </dl>
        <p v-if="!hasCondition && !isLast" class="note bad">{{ t('chapterMap.hidesOthers') }}</p>
        <p v-else-if="hasCondition && isLast" class="note">{{ t('chapterMap.mayStop') }}</p>
        <p v-if="data.count > 1" class="note">
          {{ t('chapterMap.order', { n: data.index + 1, total: data.count }) }}
        </p>
        <div class="bubble-actions">
          <template v-if="data.count > 1">
            <q-btn
              dense
              flat
              round
              icon="arrow_upward"
              size="sm"
              :disable="data.index === 0"
              :aria-label="t('chapterMap.checkBefore')"
              @click="data.onMove(-1)"
            >
              <q-tooltip>{{ t('chapterMap.checkBefore') }}</q-tooltip>
            </q-btn>
            <q-btn
              dense
              flat
              round
              icon="arrow_downward"
              size="sm"
              :disable="isLast"
              :aria-label="t('chapterMap.checkAfter')"
              @click="data.onMove(1)"
            >
              <q-tooltip>{{ t('chapterMap.checkAfter') }}</q-tooltip>
            </q-btn>
          </template>
          <div class="grow" />
          <q-btn dense flat no-caps color="negative" @click="data.onRemove()">{{
            t('chapterMap.removeLink')
          }}</q-btn>
        </div>
      </q-menu>
    </button>
  </EdgeLabelRenderer>
</template>

<script setup>
// An arrow between two chapters. Its condition is written on it, and clicking
// it opens the settings right there. Everything that changes the project goes
// through `data` callbacks (see ChapterGraph.vue): this component holds no
// state of its own.
import { computed } from 'vue'
import { BaseEdge, EdgeLabelRenderer, getBezierPath } from '@vue-flow/core'
import { useStoryStore } from '@/engine/stores/story'
import { describeRequires, hasAnyCondition } from '@/project/conditions'
import ConditionSentences from '@/editor/components/ConditionSentences.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { useEditorI18n } from '@/editor/i18n'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  sourceX: { type: Number, required: true },
  sourceY: { type: Number, required: true },
  targetX: { type: Number, required: true },
  targetY: { type: Number, required: true },
  sourcePosition: { type: String, default: 'right' },
  targetPosition: { type: String, default: 'left' },
  data: { type: Object, required: true },
})
const { t } = useEditorI18n()
const story = useStoryStore()

const path = computed(() => getBezierPath(props))
// Chapters close together and level: the label would cover the cards and the
// "+" button, so it goes narrower and under the line.
const tight = computed(
  () =>
    Math.abs(props.targetX - props.sourceX) < 170 && Math.abs(props.targetY - props.sourceY) < 60,
)
const hasCondition = computed(() => hasAnyCondition(props.data.link.requires))
const isLast = computed(() => props.data.index === props.data.count - 1)
const isFallback = computed(() => isLast.value && props.data.count > 1)
const description = computed(() => describeRequires(props.data.link.requires, story.project, t))

const tag = computed(() => {
  if (props.data.link.label) return { text: props.data.link.label }
  if (hasCondition.value) return { text: t('chapterMap.ifText', { text: description.value }) }
  if (props.data.count === 1) return { text: t('chapterMap.addCondition'), tone: 'soft' }
  if (isLast.value) return { text: t('chapterMap.otherwise') }
  return { text: t('chapterMap.conditionNeeded'), tone: 'bad' }
})
</script>

<style scoped>
.link-tag {
  position: absolute;
  z-index: 1;
  max-width: 190px;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: 13px;
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  pointer-events: all;
}

.link-text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.link-tag.tight {
  max-width: 96px;
  padding: 2px var(--space-2);
  font-size: 11px;
}

.link-tag:hover,
.link-tag.open {
  border-color: var(--color-accent);
}

.link-tag.soft {
  border-style: dashed;
  color: var(--color-text-muted);
  font-weight: 400;
}

.link-tag.bad {
  border-color: var(--color-danger);
}
</style>
