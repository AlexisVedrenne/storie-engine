// The values of the game that can be put in a text of an app. Stored as
// `{flag:money}`, `{item:name}`... (see resolveDynamicText.js), written and
// read by the author as `{Money}`, `{name}`.
import { computed } from 'vue'
import { useStoryStore } from '@/engine/stores/story'
import {
  COLLECTION_ITEM_TOKENS,
  CONTACT_ITEM_TOKENS,
  FIXED_TOKENS,
  entityItemTokens,
} from '@/engine/customApps/resolveDynamicText'
import { collectFlags } from '@/project/collectFlags'
import { collectListKeys } from '@/project/conditions'
import { useEditorI18n } from '@/editor/i18n'

export function useAppValues() {
  const { t } = useEditorI18n()
  const story = useStoryStore()
  const game = computed(() => story.project?.gameConfig || {})
  const schemas = computed(() => game.value.entitySchemas || [])
  const named = (tokens) =>
    tokens.map(({ id, token }) => ({ token, label: t(`appBuilder.values.${id}`) }))

  const common = computed(() => {
    const lists = new Set(collectListKeys(story.project))
    return [
      {
        section: t('conditions.groupInfo'),
        values: collectFlags(story.project)
          .filter((f) => !lists.has(f.key))
          .map((f) => ({
            token: `{flag:${f.key}}`,
            label: game.value.flags?.[f.key]?.label || f.key,
          })),
      },
      {
        section: t('conditions.groupRecords'),
        values: schemas.value.flatMap((s) =>
          (s.fields || [])
            .filter((f) => !['collection', 'schedule'].includes(f.type))
            .map((f) => ({
              token: `{entity:${s.id}:*:${f.key}}`,
              label: `${s.label || s.id}, ${f.label || f.key}`,
            })),
        ),
      },
      { section: t('appBuilder.phoneValues'), values: named(FIXED_TOKENS) },
    ]
  })

  // Inside the model of a list, what each of its items holds.
  function itemValues(list) {
    if (!list) return []
    if (list.source === 'entity') {
      const schema = schemas.value.find((s) => s.id === list.schemaId)
      return entityItemTokens(schema)
    }
    return named(
      ['flagCollection', 'entityCollection'].includes(list.source)
        ? COLLECTION_ITEM_TOKENS
        : CONTACT_ITEM_TOKENS,
    )
  }

  // A name used twice only stands for the first one: the other stays as it is
  // stored.
  const names = (list) => {
    const byName = new Map()
    const byToken = new Map()
    for (const { token, label } of [
      ...itemValues(list),
      ...common.value.flatMap((g) => g.values),
    ]) {
      const name = label.replace(/[{}]/g, '')
      if (!name || byName.has(name)) continue
      byName.set(name, token)
      byToken.set(token, `{${name}}`)
    }
    return { byName, byToken }
  }
  const TOKEN = /\{[^{}]+\}/g

  return {
    // For a menu. `list`: the list block whose model the text is in, if any.
    options: (list) =>
      [{ section: t('appBuilder.itemValues'), values: itemValues(list) }, ...common.value]
        .filter((g) => g.values.length)
        .flatMap((g) => [
          { section: g.section },
          ...g.values.map((v) => ({ value: v.token, label: v.label })),
        ]),
    toShown(text, list) {
      if (!text?.includes('{')) return text || ''
      const { byToken } = names(list)
      return text.replace(TOKEN, (token) => byToken.get(token) || token)
    },
    toStored(text, list) {
      if (!text.includes('{')) return text
      const { byName } = names(list)
      return text.replace(TOKEN, (token) => byName.get(token.slice(1, -1)) || token)
    },
  }
}
