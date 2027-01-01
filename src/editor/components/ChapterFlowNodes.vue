<template>
  <div class="flow-seq">
    <template v-for="(node, i) in nodes" :key="node.id">
      <div v-if="i || stem" class="stem" />

      <section
        v-if="node.kind === 'scene'"
        class="card scene"
        :data-node="node.id"
        :aria-label="node.label"
      >
        <button
          type="button"
          class="card-head"
          :aria-expanded="opened.has(node.id)"
          @click="emit('toggle', node.id)"
        >
          <q-icon name="folder" size="18px" />
          <span class="card-title">{{ node.label || text.t('chapterFlow.scene') }}</span>
          <q-icon :name="opened.has(node.id) ? 'expand_less' : 'expand_more'" size="20px" />
        </button>
        <p class="card-text">{{ text.contentText(node.nodes) }}</p>
      </section>

      <section v-else-if="node.kind === 'talk'" class="card talk">
        <div class="card-head">
          <q-icon name="chat_bubble_outline" size="18px" />
          <span class="card-title">{{ text.channelText(node.channel) }}</span>
        </div>
        <p v-if="node.conds.length" class="mark block">{{ text.conditionText(node.conds) }}</p>
        <div
          v-for="(line, j) in node.lines"
          :key="line.id"
          class="line"
          :class="{ me: line.from === 'me', next: node.lines[j - 1]?.from === line.from }"
        >
          <template v-if="line.from !== 'me'">
            <AppAvatar
              v-if="node.lines[j - 1]?.from !== line.from"
              :name="text.personName(line.from)"
              :color="contactOf(line.from)?.color"
              :image="contactOf(line.from)?.avatar || ''"
              :size="28"
            />
            <span v-else />
          </template>
          <div class="said">
            <small
              v-if="
                line.from !== 'me' &&
                text.isGroup(node.channel.with) &&
                node.lines[j - 1]?.from !== line.from
              "
              >{{ text.personName(line.from) }}</small
            >
            <div v-if="lineText(line) || !line.entry.image" class="bubble-text">
              {{ lineText(line) || text.t('chapterFlow.noText') }}
            </div>
            <img
              v-if="line.entry.image"
              class="line-image"
              :src="resolveAssetUrl(line.entry.image)"
              loading="lazy"
              alt=""
            />
            <span v-for="m in lineMarks(line)" :key="m" class="mark">{{ m }}</span>
          </div>
        </div>
      </section>

      <section v-else class="card" :class="{ fork: node.arms }">
        <div class="card-head">
          <q-icon
            :name="node.kind === 'choice' ? 'call_split' : text.kindIcon(node.entry.type)"
            size="18px"
          />
          <span class="card-title">{{
            node.kind === 'choice'
              ? text.t('chapterFlow.playerChooses')
              : text.kindName(node.entry.type)
          }}</span>
        </div>
        <p v-if="node.conds.length" class="mark block">{{ text.conditionText(node.conds) }}</p>
        <p v-if="node.kind === 'choice'" class="card-text">
          {{ text.channelText(node.channel) }}
          <template v-if="node.entry.prompt"><br />{{ node.entry.prompt }}</template>
        </p>
        <p v-else class="card-text">{{ text.summary(node.entry) }}</p>
        <p v-if="node.kind === 'choice' && !node.arms.length" class="card-text bad">
          {{ text.t('chapterFlow.noAnswer') }}
        </p>
      </section>

      <!-- An open scene: its steps, then a way to close it from the bottom. -->
      <template v-if="node.kind === 'scene' && opened.has(node.id)">
        <ChapterFlowNodes
          stem
          :nodes="node.nodes"
          :opened="opened"
          :depth="depth"
          @toggle="(id) => emit('toggle', id)"
        />
        <div class="stem" />
        <button type="button" class="join" @click="emit('toggle', node.id)">
          {{ text.t('chapterFlow.sceneEnd', { name: node.label || text.t('chapterFlow.scene') }) }}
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
            <div class="answer">
              <small>{{
                text.t(arm.result ? 'chapterFlow.ifGesture' : 'chapterFlow.ifAnswer')
              }}</small>
              <b>{{
                arm.result
                  ? text.t(`chapterFlow.${arm.result}`)
                  : arm.option.text || text.t('chapterFlow.noText')
              }}</b>
              <span v-for="m in armMarks(arm)" :key="m" class="mark">{{ m }}</span>
            </div>
            <ChapterFlowNodes
              stem
              :nodes="arm.nodes"
              :opened="opened"
              :depth="depth + 1"
              @toggle="(id) => emit('toggle', id)"
            />
            <div class="stem fill" />
          </div>
        </div>
        <div class="stem" />
        <div class="join">{{ text.t('chapterFlow.thenAll') }}</div>
      </template>
    </template>
  </div>
</template>

<script setup>
// The steps of a chapter drawn one under the other, each choice opening into
// side-by-side branches that meet again below. Calls itself for the inside of
// a scene and for every branch. Lines between cards are plain CSS, so nothing
// has to be measured or redrawn when a text grows.
import AppAvatar from '@/components/phone/AppAvatar.vue'
import { resolveAssetUrl } from '@/engine/assets'
import { useFlowText } from '@/editor/composables/useFlowText'

defineOptions({ name: 'ChapterFlowNodes' })
defineProps({
  // See src/project/chapterFlow.js for the shape of a node.
  nodes: { type: Array, required: true },
  // Ids of the scenes currently unfolded.
  opened: { type: Set, required: true },
  depth: { type: Number, default: 0 },
  // Draw a line above the first card: there is something before it.
  stem: { type: Boolean, default: false },
})
const emit = defineEmits(['toggle'])
const text = useFlowText()

// Light enough for dark text, and told apart from one branch to the next.
const PATHS = ['#9cc4ff', '#ffb38a', '#a5dfae', '#e5b1f2', '#f2d479', '#8fdcdc']

const contactOf = (id) => text.story.project?.contacts?.find((c) => c.id === id)
const lineText = (line) => (line.option ? line.option.text : line.entry.text)

function lineMarks({ entry, option }) {
  return [
    entry.deleteAfter && text.t('chapterFlow.vanishes', { time: text.seconds(entry.deleteAfter) }),
    option && entry.prompt && text.t('chapterFlow.question', { text: entry.prompt }),
    option && text.conditionText([option.requires]),
    ...(option ? text.effectTexts(option.effects) : []),
  ].filter(Boolean)
}
const armMarks = (arm) =>
  [text.conditionText(arm.conds), ...text.effectTexts(arm.effects)].filter(Boolean)
</script>

<style scoped>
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
  padding: 11px 14px 6px;
  border: 0;
  background: none;
  color: var(--color-text);
  font: inherit;
  font-weight: 650;
  text-align: left;
}

button.card-head {
  cursor: pointer;
}

.scene .card-title {
  font-family: var(--font-title);
  font-size: 17px;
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

.card-text.bad {
  color: var(--color-danger);
}

.mark {
  display: inline-block;
  max-width: 100%;
  padding: 1px 8px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  color: var(--color-text-muted);
  font-size: 12.5px;
  overflow-wrap: anywhere;
}

.mark.block {
  display: block;
  width: fit-content;
  max-width: calc(100% - 55px);
  margin: 0 14px 6px 41px;
}

.line {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 8px;
  padding: 7px 44px 0 12px;
}

.line.next {
  padding-top: 3px;
}

.line.me {
  grid-template-columns: minmax(0, 1fr);
  padding-left: 60px;
  padding-right: 12px;
}

.said {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}

.me .said {
  align-items: flex-end;
}

.said small {
  color: var(--color-text-muted);
}

.bubble-text {
  max-width: 100%;
  padding: 6px 12px;
  border-radius: 15px;
  background: #403b4a;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.me .bubble-text {
  background: #e9e5ee;
  color: #1d1b22;
}

.line-image {
  max-width: 160px;
  max-height: 160px;
  border-radius: 12px;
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
  padding: 9px 14px 11px;
  border-radius: 14px;
  background: var(--path);
  color: #1d1b22;
}

.answer small,
.answer b {
  display: block;
}

.answer small {
  font-weight: 600;
}

.answer b {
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

button.card-head:hover,
button.join:hover {
  color: var(--color-accent);
}
</style>
