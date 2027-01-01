<template>
  <dl class="bubble-rows">
    <template v-for="row in rows" :key="row.id">
      <dt v-if="row.label" :class="{ above: row.wide }">{{ row.label }}</dt>
      <dd :class="{ wide: row.wide || !row.label }">
        <PickMenu
          v-if="row.kind === 'pick'"
          :model-value="row.value ?? null"
          :options="row.options"
          :placeholder="row.none"
          :soft="row.soft"
          :aria-label="row.label"
          @update:model-value="row.set"
        />
        <input
          v-else-if="row.kind === 'text'"
          class="text-value"
          type="text"
          :value="row.value"
          :placeholder="row.none"
          :aria-label="row.label"
          @input="row.set($event.target.value)"
        />
        <!-- A name other things point to: only once it is fully typed. -->
        <input
          v-else-if="row.kind === 'name'"
          class="text-value"
          type="text"
          :value="row.value"
          :aria-label="row.label"
          @change="row.set($event.target.value) || ($event.target.value = row.value)"
          @keydown.enter="$event.target.blur()"
        />
        <EmojiText
          v-else-if="row.kind === 'said'"
          :model-value="row.value"
          :placeholder="row.none"
          :label="row.label"
          @update:model-value="row.set"
        />
        <div v-else-if="row.kind === 'number'" class="number">
          <input
            class="text-value"
            type="number"
            step="any"
            :min="row.min ?? 0"
            :value="row.value"
            :placeholder="row.none"
            :aria-label="row.label"
            @input="row.set(readNumber($event.target.value))"
          />
          <span v-if="row.unit && row.value !== undefined">{{ row.unit }}</span>
        </div>
        <ColorPick
          v-else-if="row.kind === 'color'"
          :model-value="row.value"
          :fallback="row.fallback || '#6a4c7d'"
          :none="row.none"
          :label="row.label"
          @update:model-value="row.set"
        />
        <div v-else-if="row.kind === 'icon'" class="icon-row">
          <q-icon v-if="row.value" :name="row.value" size="20px" />
          <span v-else>{{ row.none }}</span>
          <IconPickerBtn @pick="row.set" />
          <button
            v-if="row.value && !row.needed"
            type="button"
            class="remove"
            :aria-label="t('assetPick.remove')"
            :title="t('assetPick.remove')"
            @click="row.set('')"
          >
            <q-icon name="close" size="14px" />
          </button>
        </div>
        <AssetPick
          v-else-if="row.kind === 'file'"
          :model-value="row.value"
          :kinds="[row.accept || 'image']"
          :none="row.none"
          :contact-id="row.contact"
          @update:model-value="row.set"
        />
        <SpokenLines
          v-else-if="row.kind === 'lines'"
          :model-value="row.value"
          :who="row.who"
          :people="row.people"
          :turns="row.turns"
          :add-label="row.add"
          @update:model-value="row.set"
        />
        <ConditionSentences
          v-else-if="row.kind === 'condition'"
          :model-value="row.value || null"
          :none="t('chapterMap.always')"
          @update:model-value="row.set"
        />
        <EffectSentences
          v-else-if="row.kind === 'effects'"
          :model-value="row.value || null"
          @update:model-value="row.set"
        />
        <!-- Several things of the same kind, one opened at a time. -->
        <div v-else-if="row.kind === 'items'" class="items">
          <div v-for="(item, i) in row.items" :key="i" class="item">
            <button
              type="button"
              class="item-name"
              :aria-expanded="openItem === i"
              @click="openItem = openItem === i ? null : i"
            >
              <q-icon :name="openItem === i ? 'expand_less' : 'expand_more'" size="18px" />
              {{ item.name }}
            </button>
            <button
              v-if="item.remove"
              type="button"
              class="remove"
              :aria-label="t('appBuilder.remove', { name: item.name })"
              :title="t('common.delete')"
              @click="(item.remove(), (openItem = null))"
            >
              <q-icon name="close" size="14px" />
            </button>
            <SettingRows v-if="openItem === i" class="inside" :rows="item.rows()" />
          </div>
          <button type="button" class="add" @click="(row.add(), (openItem = row.items.length))">
            {{ row.addLabel }}
          </button>
        </div>
        <component :is="row.form" v-else-if="row.kind === 'form'" v-bind="row.props" />
      </dd>
    </template>
  </dl>
</template>

<script setup>
// Settings, one line each: name on the left, value on the right, no form.
// A row: { kind, id, label, value, set, none?, ... }, see settingLine.js.
import { ref } from 'vue'
import IconPickerBtn from '@/components/shared/IconPickerBtn.vue'
import AssetPick from '@/editor/components/AssetPick.vue'
import ColorPick from '@/editor/components/ColorPick.vue'
import ConditionSentences from '@/editor/components/ConditionSentences.vue'
import EffectSentences from '@/editor/components/EffectSentences.vue'
import EmojiText from '@/editor/components/EmojiText.vue'
import PickMenu from '@/editor/components/PickMenu.vue'
import SpokenLines from '@/editor/components/SpokenLines.vue'
import { useEditorI18n } from '@/editor/i18n'

defineProps({ rows: { type: Array, required: true } })
const { t } = useEditorI18n()
const openItem = ref(null)

const readNumber = (raw) => (raw === '' ? undefined : Number(raw))
</script>

<style scoped>
/* Long contents take the whole width, under their name. */
.above,
.wide {
  grid-column: 1 / -1;
}

.above {
  padding-bottom: 0;
}

.number,
.icon-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.number .text-value {
  flex: 1;
}

.number:has(span) .text-value {
  flex: 0 1 90px;
}

.number span,
.icon-row span {
  color: var(--color-text-muted);
}

.icon-row {
  min-height: 30px;
  padding-left: var(--space-2);
}

.items {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  width: 100%;
}

.inside {
  grid-column: 1 / -1;
  margin: 2px 0 8px 10px;
  padding-left: 6px;
  border-left: 2px solid var(--color-border);
}

.item-name,
.remove,
.add {
  padding: var(--space-1) var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.item-name {
  color: var(--color-text);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.item-name:hover,
.remove:hover,
.add:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}
</style>
