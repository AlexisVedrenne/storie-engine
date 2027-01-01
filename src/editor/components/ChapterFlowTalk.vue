<template>
  <TalkLine
    v-for="(line, j) in node.lines"
    :key="line.id"
    :line-id="line.id"
    :model-value="line.option ? line.option.text : line.entry.text"
    :from="line.from"
    :follows="node.lines[j - 1]?.from === line.from"
    :named="!!group"
    :image="line.entry.image"
    :writing="writing === line.id"
    @update:model-value="(v) => ((line.option || line.entry).text = v)"
    @writing="writing = line.id"
    @next="flow.addLine(node, j, line.from)"
    @remove="flow.removeLine(node, j)"
    @menu="(el) => openMenu(el, line, j)"
  >
    <button
      v-for="m in marks(line)"
      :key="m"
      type="button"
      class="mark"
      @click="flow.settings.line(line)"
    >
      {{ m }}
    </button>
  </TalkLine>

  <TalkBar
    :talk="node.channel.with"
    :present="node.lines.map((l) => l.from)"
    @say="(from) => flow.addLine(node, node.lines.length - 1, from)"
  />
</template>

<script setup>
// The messages of one conversation in the diagram.
import { computed, inject, ref } from 'vue'
import TalkBar from '@/editor/components/TalkBar.vue'
import TalkLine from '@/editor/components/TalkLine.vue'
import { useFlowText } from '@/editor/composables/useFlowText'

const props = defineProps({ node: { type: Object, required: true } })
const flow = inject('chapterFlow')
const text = useFlowText()
const t = text.t

const writing = ref(null)
const group = computed(() => text.groupOf(props.node.channel.with))

function openMenu(el, line, j) {
  flow.openMenu(el, [
    {
      icon: 'tune',
      label: t('chapterFlow.settings'),
      run: () => flow.settings.line(line),
    },
    line.option && {
      icon: 'call_split',
      label: t('chapterFlow.otherAnswer'),
      run: () => flow.addAnswer(line.entry),
    },
    {
      icon: 'add',
      label: t('chapterFlow.insertAfter'),
      run: () => flow.pickStepAfter(line, props.node.channel),
    },
    j > 0 && {
      icon: 'arrow_upward',
      label: t('chapterFlow.moveUp'),
      run: () => flow.swap(line, props.node.lines[j - 1]),
    },
    j < props.node.lines.length - 1 && {
      icon: 'arrow_downward',
      label: t('chapterFlow.moveDown'),
      run: () => flow.swap(line, props.node.lines[j + 1]),
    },
    {
      icon: 'delete',
      label: t('common.delete'),
      danger: true,
      run: () => flow.removeLine(props.node, j, true),
    },
  ])
}

function marks({ entry, option }) {
  return [
    entry.deleteAfter && t('chapterFlow.vanishes', { time: text.seconds(entry.deleteAfter) }),
    option && entry.prompt && t('chapterFlow.question', { text: entry.prompt }),
    option && text.conditionText([option.requires]),
    ...(option ? text.effectTexts(option.effects) : []),
  ].filter(Boolean)
}
</script>

<style scoped>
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
</style>
