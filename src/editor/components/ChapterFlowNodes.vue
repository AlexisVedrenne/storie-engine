<template>
  <div class="flow-seq">
    <template v-for="(node, i) in nodes" :key="node.id">
      <FlowSlot :at="node.slot" :channel="channelAt(i)" />

      <section
        v-if="node.kind === 'scene'"
        class="card scene"
        :data-node="node.id"
        :aria-label="node.label || t('chapterFlow.scene')"
      >
        <div
          class="card-head"
          draggable="true"
          @dragstart="drag($event, node)"
          @dragend="flow.dragEnd"
        >
          <q-icon name="folder" size="18px" />
          <input
            class="scene-title"
            type="text"
            :value="node.label"
            :placeholder="t('chapterFlow.sceneTitle')"
            :aria-label="t('chapterFlow.sceneTitle')"
            @change="flow.renameScene(node, $event.target.value)"
            @keydown.enter="$event.target.blur()"
          />
          <button
            type="button"
            class="head-btn fold"
            :aria-expanded="opened.has(node.id)"
            :aria-label="t(opened.has(node.id) ? 'chapterFlow.foldScene' : 'chapterFlow.openScene')"
            @click="flow.toggle(node.id)"
          >
            <q-icon :name="opened.has(node.id) ? 'expand_less' : 'expand_more'" size="20px" />
          </button>
          <button
            type="button"
            class="head-btn"
            :aria-label="t('chapterFlow.stepOptions')"
            @click="flow.nodeMenu($event.currentTarget, node)"
          >
            <q-icon name="more_horiz" size="20px" />
          </button>
        </div>
        <p class="card-text clickable" @click="flow.toggle(node.id)">
          {{ text.contentText(node.nodes) }}
        </p>
      </section>

      <section
        v-else
        class="card"
        :class="{ fork: node.arms }"
        :data-node="node.id"
        :aria-label="nodeName(node)"
      >
        <div
          class="card-head"
          draggable="true"
          @dragstart="drag($event, node)"
          @dragend="flow.dragEnd"
        >
          <q-icon :name="nodeIcon(node)" size="18px" />
          <span class="card-title">
            <PickMenu
              v-if="node.kind === 'talk'"
              :model-value="channelValue(node.channel)"
              :options="text.channelOptions.value"
              :aria-label="t('chapterFlow.changeChannel')"
              @update:model-value="(v) => flow.setChannel(node, v)"
              >{{ text.channelText(node.channel) }}</PickMenu
            >
            <template v-else>{{ nodeName(node) }}</template>
          </span>
          <button
            v-if="node.kind === 'choice'"
            type="button"
            class="small-btn"
            @click="flow.addAnswer(node.entry)"
          >
            {{ t('chapterFlow.addAnswer') }}
          </button>
          <button
            type="button"
            class="head-btn"
            :aria-label="t('chapterFlow.stepOptions')"
            @click="flow.nodeMenu($event.currentTarget, node)"
          >
            <q-icon name="more_horiz" size="20px" />
          </button>
        </div>
        <button
          v-if="node.conds.length"
          type="button"
          class="mark block"
          @click="(flow.settings[node.kind] || flow.settings.step)(node)"
        >
          {{ text.conditionText(node.conds) }}
        </button>

        <ChapterFlowTalk v-if="node.kind === 'talk'" :node="node" />
        <div v-else-if="node.kind === 'choice'" class="card-text">
          <PickMenu
            soft
            :model-value="channelValue(node.channel)"
            :options="text.channelOptions.value"
            :aria-label="t('chapterFlow.changeChannel')"
            @update:model-value="(v) => flow.setChannel(node, v)"
            >{{ text.channelText(node.channel) }}</PickMenu
          >
          <FlowText
            v-model="node.entry.prompt"
            class="prompt"
            :placeholder="t('chapterFlow.promptHint')"
            :aria-label="t('chapterFlow.promptHint')"
            @keydown.enter.exact.prevent
          />
          <p v-if="!node.arms.length" class="bad">{{ t('chapterFlow.noAnswer') }}</p>
        </div>
        <button
          v-else
          type="button"
          class="card-text step-text"
          :aria-label="t('chapterFlow.settingsOf', { name: nodeName(node) })"
          @click="flow.settings.step(node)"
        >
          {{ text.summary(node.entry) }}
        </button>
      </section>

      <!-- An open scene: its steps, then a way to close it from the bottom. -->
      <template v-if="node.kind === 'scene' && opened.has(node.id)">
        <ChapterFlowNodes
          :nodes="node.nodes"
          :end="node.end"
          :opened="opened"
          :depth="depth"
          :channel="channelAt(i)"
        />
        <button type="button" class="join" @click="flow.toggle(node.id)">
          {{ t('chapterFlow.sceneEnd', { name: node.label || t('chapterFlow.scene') }) }}
        </button>
      </template>

      <template v-if="node.arms?.length">
        <div class="stem" />
        <div class="arms">
          <div
            v-for="(arm, j) in node.arms"
            :key="arm.id"
            class="arm"
            :style="{ '--path': PATHS[(j + depth * 2) % PATHS.length] }"
          >
            <div class="answer" :data-arm="arm.id">
              <div class="answer-head">
                <small>{{
                  t(arm.result ? 'chapterFlow.ifGesture' : 'chapterFlow.ifAnswer')
                }}</small>
                <button
                  type="button"
                  class="head-btn"
                  :aria-label="t('chapterFlow.answerOptions')"
                  @click="
                    arm.option
                      ? flow.answerMenu($event.currentTarget, node.entry, j)
                      : flow.settings.result(arm, node.entry)
                  "
                >
                  <q-icon :name="arm.option ? 'more_horiz' : 'tune'" size="20px" />
                </button>
              </div>
              <b v-if="arm.result">{{ t(`chapterFlow.${arm.result}`) }}</b>
              <FlowText
                v-else
                v-model="arm.option.text"
                class="answer-text"
                :data-text="arm.id"
                :placeholder="t('chapterFlow.writeAnswer')"
                :aria-label="t('chapterFlow.answerN', { n: j + 1 })"
                @keydown.enter.exact.prevent="flow.focusAnswer(node.arms[j + 1])"
              />
              <button
                v-for="m in armMarks(arm)"
                :key="m"
                type="button"
                class="mark"
                @click="
                  arm.option
                    ? flow.settings.answer(node.entry, j)
                    : flow.settings.result(arm, node.entry)
                "
              >
                {{ m }}
              </button>
            </div>
            <ChapterFlowNodes
              :nodes="arm.nodes"
              :end="arm.end"
              :opened="opened"
              :depth="depth + 1"
              :channel="node.channel || channelAt(i)"
            />
            <div class="stem fill" />
          </div>
        </div>
        <div class="stem" />
        <div class="join">{{ t('chapterFlow.thenAll') }}</div>
      </template>
    </template>

    <FlowSlot :at="end" :channel="channelAt(nodes.length)" :label="emptyLabel" />
  </div>
</template>

<script setup>
// The steps of a chapter drawn one under the other, each choice opening into
// side-by-side branches that meet again below. Calls itself for the inside of
// a scene and for every branch. Lines between cards are plain CSS, so nothing
// has to be measured or redrawn when a text grows. What the buttons do is in
// ChapterFlow.vue, provided as `chapterFlow`.
import { inject } from 'vue'
import ChapterFlowTalk from '@/editor/components/ChapterFlowTalk.vue'
import FlowSlot from '@/editor/components/FlowSlot.vue'
import FlowText from '@/editor/components/FlowText.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import { channelValue, useFlowText } from '@/editor/composables/useFlowText'

defineOptions({ name: 'ChapterFlowNodes' })
const props = defineProps({
  // See src/project/chapterFlow.js for the shape of a node and of a slot.
  nodes: { type: Array, required: true },
  // Where a step added last goes.
  end: { type: Object, required: true },
  // Ids of the scenes currently unfolded.
  opened: { type: Set, required: true },
  depth: { type: Number, default: 0 },
  // The conversation going on before the first step.
  channel: { type: Object, default: null },
  emptyLabel: { type: String, default: '' },
})
const flow = inject('chapterFlow')
const text = useFlowText()
const t = text.t

// Light enough for dark text, and told apart from one branch to the next.
const PATHS = ['#9cc4ff', '#ffb38a', '#a5dfae', '#e5b1f2', '#f2d479', '#8fdcdc']

const nodeName = (node) =>
  node.kind === 'choice'
    ? t('chapterFlow.playerChooses')
    : node.kind === 'talk'
      ? text.channelText(node.channel)
      : text.kindName(node.entry.type)
const nodeIcon = (node) =>
  text.kindIcon(node.kind === 'talk' || node.kind === 'choice' ? node.kind : node.entry.type)

function channelAt(i) {
  for (let k = i - 1; k >= 0; k--) if (props.nodes[k].channel) return props.nodes[k].channel
  return props.channel || props.nodes[i]?.channel || null
}

const armMarks = (arm) =>
  [text.conditionText(arm.conds), ...text.effectTexts(arm.effects)].filter(Boolean)

function drag(ev, node) {
  // Selecting text in the title must not carry the card away.
  if (ev.target.tagName === 'INPUT') return
  ev.dataTransfer.effectAllowed = 'move'
  ev.dataTransfer.setData('text/plain', '')
  flow.dragStart(node)
}
</script>

<style scoped>
.answer-text:focus {
  outline-color: #1d1b22;
}

.flow-seq,
.arm {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.stem {
  width: 2px;
  height: 28px;
  flex-shrink: 0;
  background: var(--path, #8d8696);
}

.card {
  width: 350px;
  padding-bottom: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
}

.card.scene {
  border-color: #69616f;
  background: #342f3d;
}

.card.fork {
  border: 2px solid var(--color-accent);
}

.card-head {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 8px 8px 6px 14px;
  border: 0;
  background: none;
  color: var(--color-text);
  font: inherit;
  font-weight: 650;
  text-align: left;
}

.card-head[draggable] {
  cursor: grab;
}

.scene-title {
  flex: 1;
  min-width: 0;
  padding: 2px 4px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text);
  font: 650 17px var(--font-title);
}

.scene-title:hover {
  background: var(--color-surface-hover);
}

.scene-title:focus {
  outline: 2px solid var(--color-accent);
}

.head-btn {
  display: flex;
  padding: 3px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: inherit;
  cursor: pointer;
}

.head-btn:hover {
  background: rgba(128, 120, 140, 0.35);
}

.small-btn {
  flex-shrink: 0;
  padding: 2px 9px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: 400;
  cursor: pointer;
}

.small-btn:hover {
  border-color: var(--color-accent);
}

.card-title {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.card-text {
  margin: 0;
  padding: 0 16px 0 41px;
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.card-text .bad {
  margin: 4px 0 0;
  color: var(--color-danger);
}

.card-text.clickable {
  cursor: pointer;
}

.step-text {
  display: block;
  width: calc(100% - 16px);
  margin: 0 8px;
  padding: 3px 8px 3px 33px;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.step-text:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.prompt {
  width: 100%;
  margin-top: 4px;
}

.mark {
  display: inline-block;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
  max-width: 100%;
  padding: 1px 8px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  color: var(--color-text-muted);
  font-size: 12.5px;
  overflow-wrap: anywhere;
}

.mark:hover {
  border-color: var(--color-accent);
}

.answer .mark:hover {
  border-color: #1d1b22;
}

.mark.block {
  display: block;
  width: fit-content;
  max-width: calc(100% - 55px);
  margin: 0 14px 6px 41px;
}

.arms {
  display: flex;
  align-items: stretch;
}

.arm {
  position: relative;
  padding: 24px 18px;
}

/* The fork and the join: half a frame on the outer branches, a straight line
   across the inner ones. */
.arm::before,
.arm::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  height: 24px;
  border: 0 solid #8d8696;
}

.arm::before {
  top: 0;
  border-top-width: 2px;
}

.arm::after {
  bottom: 0;
  border-bottom-width: 2px;
}

.arm:first-child::before,
.arm:first-child::after {
  left: calc(50% - 1px);
  border-left-width: 2px;
}

.arm:last-child::before,
.arm:last-child::after {
  right: calc(50% - 1px);
  border-right-width: 2px;
}

.arm:first-child::before {
  border-top-left-radius: 14px;
}

.arm:first-child::after {
  border-bottom-left-radius: 14px;
}

.arm:last-child::before {
  border-top-right-radius: 14px;
}

.arm:last-child::after {
  border-bottom-right-radius: 14px;
}

.arm:not(:first-child, :last-child)::before,
.arm:not(:first-child, :last-child)::after {
  background: linear-gradient(#8d8696, #8d8696) center / 2px 100% no-repeat;
}

/* Shorter branches reach down to the join. */
.stem.fill {
  flex: 1 0 20px;
  height: auto;
}

.answer {
  width: 350px;
  padding: 4px 8px 11px 14px;
  border-radius: 14px;
  background: var(--path);
  color: #1d1b22;
}

.answer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 26px;
}

.answer small {
  font-weight: 600;
}

.answer b,
.answer-text {
  display: block;
  width: 100%;
  font-size: 16px;
  font-weight: 650;
  overflow-wrap: anywhere;
}

.answer .mark {
  margin: 5px 4px 0 0;
  border-color: rgba(29, 27, 34, 0.45);
  color: #1d1b22;
}

.join {
  padding: 4px 12px;
  border: 1px solid var(--color-border);
  border-radius: 99px;
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-sm);
}

button.join {
  cursor: pointer;
}

button.join:hover {
  color: var(--color-accent);
}
</style>
