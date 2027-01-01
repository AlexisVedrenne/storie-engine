// The settings of an app as a whole, of one of its screens, of one of its
// windows, as lines (see SettingRows.vue).
import { useStoryStore } from '@/engine/stores/story'
import { renameSheet, sheetsOf } from '@/project/appBlocks'
import { settingLine } from '@/editor/utils/settingLine'
import { useEditorI18n } from '@/editor/i18n'

// [key in the palette, what the game uses without it]
const PALETTE = [
  ['background', '#15121d'],
  ['surface', '#2b2f36'],
  ['text', '#ffffff'],
  ['primary', '#4c8bf5'],
  ['secondary', '#607d8b'],
  ['danger', '#e05252'],
]
const STYLE = {
  fontStack: ['sans', 'serif', 'mono', 'rounded'],
  radius: ['normal', 'sharp', 'round'],
  spacing: ['normal', 'tight', 'loose'],
}

export function useAppRows() {
  const { t } = useEditorI18n()
  const story = useStoryStore()
  const line = settingLine({
    label: (id) => t(`appBuilder.fields.${id}`),
    none: t('stepSettings.none'),
  })
  const option = (id) => t(`appBuilder.options.${id}`)
  const pick = (id, target, key, values, group) =>
    line('pick', id, target, key, {
      value: target[key] || values[0],
      options: values.map((value) => ({ value, label: option(`${group}.${value}`) })),
    })

  function style(app) {
    const theme = app.theme || {}
    const palette = theme.palette || {}
    const setTheme = (key) => (value) => {
      app.theme ??= {}
      app.theme[key] = value
    }
    const others = story.project.customApps.filter((a) => a !== app && a.id !== app.id && a.theme)
    return [
      line('text', 'name', app, 'label'),
      line('icon', 'icon', app, 'icon', { needed: true }),
      line('color', 'color', app, 'color', { none: option('usual'), fallback: '#4c8bf5' }),
      ...PALETTE.map(([key, fallback]) =>
        line('color', `palette.${key}`, palette, key, {
          // `accent`: the former name of `primary`.
          value: palette[key] ?? (key === 'primary' ? palette.accent : undefined),
          none: option('usual'),
          fallback,
          set(value) {
            app.theme ??= {}
            app.theme.palette ??= {}
            app.theme.palette[key] = value
            if (key === 'primary') delete app.theme.palette.accent
          },
        }),
      ),
      ...Object.entries(STYLE).map(([key, values]) => ({
        ...pick(key, theme, key, values, key),
        set: setTheme(key),
      })),
      others.length && {
        ...line('pick', 'copyStyle', app, 'theme', {
          value: null,
          none: option('otherApp'),
          options: others.map((a) => ({ value: a.id, label: a.label || a.id })),
        }),
        soft: true,
        set: (id) =>
          (app.theme = JSON.parse(JSON.stringify(others.find((a) => a.id === id).theme))),
      },
    ].filter(Boolean)
  }

  const screen = (s) => [
    line('text', 'name', s, 'label', { none: s.id === 'home' ? t('appBuilder.home') : s.id }),
    pick('behind', s, 'backgroundType', ['image', 'video'], 'behind'),
    line('file', 'background', s, 'background', {
      accept: s.backgroundType === 'video' ? 'video' : 'image',
    }),
    ...(s.background
      ? [line('number', 'opacity', s, 'backgroundOpacity', { none: '100', unit: '%' })]
      : []),
  ]

  const sheet = (b, app, onRename) => [
    line('name', 'name', b, 'sheetId', {
      // What opens it knows it by this name.
      set(raw) {
        const name = raw.trim()
        const taken = app.screens.flatMap(sheetsOf).some((w) => w.sheet.sheetId === name)
        if (!name || (taken && name !== b.sheetId)) return false
        renameSheet(app, b, name)
        onRename(name)
        return true
      },
    }),
    pick('opensFrom', b, 'position', ['bottom', 'center', 'top'], 'from'),
    pick('size', b, 'size', ['auto', 'full-width', 'full-height', 'full-screen'], 'sheetSize'),
    line('color', 'background', b, 'bgColor', { none: option('usual'), fallback: '#1c1f26' }),
    line('number', 'opacity', b, 'opacity', { none: '95', unit: '%' }),
  ]

  return { style, screen, sheet }
}
