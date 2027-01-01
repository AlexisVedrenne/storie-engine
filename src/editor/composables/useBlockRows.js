// The settings of a block of an app, as lines (see SettingRows.vue). What is
// written on the phone itself (its texts, the blocks it holds) is not here.
import { Dialog } from 'quasar'
import { collectFlags } from '@/project/collectFlags'
import { collectListKeys } from '@/project/conditions'
import BlockActionEditor from '@/editor/components/BlockActionEditor.vue'
import { useAppValues } from '@/editor/composables/useAppValues'
import { useBlockText } from '@/editor/composables/useBlockText'
import { useNewInfo } from '@/editor/composables/useNewInfo'
import { settingLine } from '@/editor/utils/settingLine'

const NEW = '+new'
// Where a value can be put in the text.
const TEXT = { header: 'title', text: 'content', avatar: 'label', row: 'label', badge: 'label' }
const FILLABLE = ['text', 'number', 'boolean', 'ref:contact']

// `editor`: what AppBuilder.vue provides to the blocks.
export function useBlockRows(editor) {
  const { t, story, screenName } = useBlockText()
  const values = useAppValues()
  const askNewInfo = useNewInfo()
  const label = (id) => t(`appBuilder.fields.${id}`)
  const line = settingLine({ label, none: t('stepSettings.none') })
  const option = (id) => t(`appBuilder.options.${id}`)

  // `role`: the color of the app used without one of its own.
  const ROLES = {
    primary: '#4c8bf5',
    secondary: '#607d8b',
    surface: '#2b2f36',
    background: '#15121d',
    text: '#ffffff',
  }
  const color = (id, target, key, role = 'primary') =>
    line('color', id, target, key, {
      none: option('fromApp'),
      fallback: editor.app.value.theme?.palette?.[role] || ROLES[role],
    })
  const picture = (kind, id, target, key, more) =>
    line(kind, id, target, key, { none: t('effectEdit.none'), ...more })
  // `choices`: { value: name of the option }, the first being the one used
  // when nothing is stored.
  const pick = (id, target, key, choices, more) =>
    line('pick', id, target, key, {
      value: target[key] || choices[0][0],
      options: choices.map(([value, name]) => ({ value, label: option(name) })),
      ...more,
    })
  const yesNo = (id, target, key, yes, no) =>
    pick(
      id,
      target,
      key,
      [
        [false, no],
        [true, yes],
      ],
      { value: !!target[key] },
    )
  const px = (id, target, key, usual, more) =>
    line('number', id, target, key, { none: String(usual), unit: 'px', ...more })
  const action = (target) => ({
    kind: 'form',
    id: 'action',
    label: label('action'),
    wide: true,
    form: BlockActionEditor,
    props: {
      target,
      screens: editor.app.value.screens.map((s) => ({ id: s.id, label: screenName(s) })),
      sheets: editor.sheets.value.map(({ sheet }) => ({
        id: sheet.sheetId,
        label: sheet.sheetId || option('unnamed'),
      })),
    },
  })
  const condition = (target) =>
    line('condition', 'requires', target, 'requires', {
      set: (v) => (target.requires = v || undefined),
    })

  // ---- what the game remembers, and its records
  const schemas = () => story.project.gameConfig.entitySchemas || []
  const schemaOf = (target) => schemas().find((s) => s.id === target.schemaId)
  const fieldsWith = (types) =>
    schemas().flatMap((s) =>
      (s.fields || [])
        .filter((f) => types.includes(f.type))
        .map((f) => ({
          value: `${s.id}:${f.key}`,
          label: `${s.label || s.id}, ${f.label || f.key}`,
        })),
    )
  const setField = (target) => (value) => {
    const cut = value.indexOf(':')
    Object.assign(target, {
      schemaId: value.slice(0, cut),
      fieldKey: value.slice(cut + 1),
      entityId: '*',
    })
  }
  const field = (target, types) =>
    line('pick', 'record', target, 'fieldKey', {
      value: target.fieldKey ? `${target.schemaId}:${target.fieldKey}` : null,
      options: fieldsWith(types),
      none: option('choose'),
      set: setField(target),
    })
  // Which record, when there are several.
  function instance(target) {
    const ids = (schemaOf(target)?.seed || []).map((r) => r.entityId).filter(Boolean)
    const current = target.entityId || '*'
    if (ids.length < 2 && current === '*') return null
    return line('pick', 'which', target, 'entityId', {
      value: current,
      options: [
        { value: '*', label: t('conditions.firstRecord') },
        ...[...new Set([...ids, current])]
          .filter((id) => id !== '*')
          .map((id) => ({ value: id, label: id })),
      ],
    })
  }
  const infos = () => {
    const lists = new Set(collectListKeys(story.project))
    const named = story.project.gameConfig.flags || {}
    return collectFlags(story.project)
      .filter((f) => !lists.has(f.key))
      .map((f) => ({ key: f.key, label: named[f.key]?.label || f.key }))
  }
  function remembered(target) {
    const keys = collectListKeys(story.project)
    if (target.flagKey && !keys.includes(target.flagKey)) keys.push(target.flagKey)
    return line('pick', 'rememberedList', target, 'flagKey', {
      value: target.flagKey || null,
      none: option('choose'),
      options: [
        ...keys.map((key) => ({ value: key, label: key })),
        { value: NEW, label: t('effectEdit.newList') },
      ],
      set(key) {
        if (key !== NEW) target.flagKey = key
        else
          Dialog.create({
            title: t('effectEdit.newListTitle'),
            message: t('effectEdit.newListHint'),
            prompt: { model: '', type: 'text', isValid: (v) => !!v.trim() },
            cancel: true,
          }).onOk((name) => (target.flagKey = name.trim()))
      },
    })
  }
  // Where what the player fills in goes.
  function keptIn(target) {
    const toInfo = (key) => Object.assign(target, { target: 'flag', flagKey: key })
    const inRecord = target.target === 'entity'
    return [
      line('pick', 'keptIn', target, 'flagKey', {
        value: inRecord
          ? `field:${target.schemaId}:${target.fieldKey}`
          : target.flagKey
            ? `info:${target.flagKey}`
            : null,
        none: option('choose'),
        options: [
          { section: t('conditions.groupInfo') },
          ...infos().map((f) => ({ value: `info:${f.key}`, label: f.label })),
          { value: NEW, label: t('conditions.newInfo') },
          { section: t('conditions.groupRecords') },
          ...fieldsWith(FILLABLE).map((o) => ({ ...o, value: `field:${o.value}` })),
        ],
        set(value) {
          if (value === NEW) return askNewInfo(toInfo)
          const cut = value.indexOf(':')
          const rest = value.slice(cut + 1)
          if (value.startsWith('info:')) return toInfo(rest)
          target.target = 'entity'
          setField(target)(rest)
        },
      }),
      inRecord
        ? instance(target)
        : pick('inputType', target, 'inputType', [
            ['text', 'typesText'],
            ['number', 'typesNumber'],
            ['boolean', 'typesYesNo'],
          ]),
    ]
  }

  // ---- several things in one block
  const items = (id, list, rows, name, add, addLabel, least = 0) => ({
    kind: 'items',
    id,
    label: label(id),
    wide: true,
    items: list.map((item, i) => ({
      name: name(item) || t('appBuilder.nth', { n: i + 1 }),
      rows: () => rows(item).flat().filter(Boolean),
      remove:
        list.length > least &&
        (() => {
          editor.checkpoint()
          list.splice(i, 1)
        }),
    })),
    add() {
      editor.checkpoint()
      list.push(add())
    },
    addLabel,
  })
  const shown = (text) => values.toShown(text)
  const stored = (kind, id, target, key, more) =>
    line(kind, id, target, key, {
      value: shown(target[key]),
      set: (text) => (target[key] = values.toStored(text)),
      ...more,
    })
  const screenChoice = (tab) =>
    line('pick', 'opens', tab, 'screenId', {
      none: option('choose'),
      options: editor.app.value.screens.map((s) => ({ value: s.id, label: screenName(s) })),
    })

  function place(poi) {
    const numbers = (schemaOf(poi.link || {})?.fields || [])
      .filter((f) => f.type === 'number')
      .map((f) => ({ value: f.key, label: f.label || f.key }))
    return [
      stored('text', 'name', poi, 'label'),
      picture('icon', 'icon', poi, 'icon'),
      color('color', poi, 'color'),
      picture('file', 'image', poi, 'image'),
      px('size', poi, 'size', 16),
      px('textSize', poi, 'labelSize', 12),
      color('textColor', poi, 'labelColor', 'text'),
      line('pick', 'position', poi, 'link', {
        value: !!poi.link,
        options: [
          { value: false, label: option('fixed') },
          { value: true, label: option('follows') },
        ],
        set: (on) =>
          (poi.link = on ? { schemaId: '', entityId: '*', xField: '', yField: '' } : null),
      }),
      poi.link && [
        line('pick', 'record', poi.link, 'schemaId', {
          value: poi.link.schemaId || null,
          none: option('choose'),
          options: schemas().map((s) => ({ value: s.id, label: s.label || s.id })),
        }),
        instance(poi.link),
        line('pick', 'across', poi.link, 'xField', { options: numbers, none: option('choose') }),
        line('pick', 'down', poi.link, 'yField', { options: numbers, none: option('choose') }),
      ],
      pick(
        'pin',
        poi,
        'content',
        [
          [false, 'pinLabel'],
          [true, 'pinBlocks'],
        ],
        {
          value: !!poi.content?.length,
          set: (on) => (poi.content = on ? [{ type: 'text', style: 'body', content: '' }] : []),
        },
      ),
      action(poi),
    ].flat()
  }

  // ---- each kind: [always shown, behind "more settings"]
  const KINDS = {
    header: (b) => [
      [picture('icon', 'icon', b, 'icon'), color('color', b, 'color')],
      [yesNo('scrolling', b, 'sticky', 'staysTop', 'scrollsAway')],
    ],
    footer: (b) => [
      [
        pick('direction', b, 'direction', [
          ['row', 'row'],
          ['column', 'column'],
        ]),
        color('background', b, 'bgColor', 'surface'),
      ],
      [yesNo('scrolling', b, 'sticky', 'staysBottom', 'followsPage'), px('gap', b, 'gap', 8)],
    ],
    text: (b) => [
      [
        pick('style', b, 'style', [
          ['body', 'paragraph'],
          ['title', 'bigTitle'],
        ]),
        pick('align', b, 'align', [
          ['', 'left'],
          ['center', 'center'],
          ['right', 'right'],
        ]),
        color('color', b, 'color', 'text'),
      ],
      [px('size', b, 'size', b.style === 'title' ? 20 : 14)],
    ],
    image: (b) => [
      [
        picture('file', 'image', b, 'src'),
        yesNo('width', b, 'fullBleed', 'edgeToEdge', 'withMargin'),
      ],
      [],
    ],
    avatar(b) {
      const own = !(b.useItemAvatar && inContacts(b))
      return [
        [
          inContacts(b) && yesNo('photo', b, 'useItemAvatar', 'theirPhoto', 'ownPhoto'),
          own && picture('file', 'image', b, 'src'),
          own && picture('icon', 'icon', b, 'icon'),
          color('color', b, 'color', 'secondary'),
        ],
        [px('size', b, 'size', 64)],
      ]
    },
    row: (b) => [
      [
        picture('icon', 'icon', b, 'icon'),
        yesNo('arrow', b, 'chevron', 'yes', 'no'),
        color('textColor', b, 'textColor', 'text'),
      ],
      [color('iconColor', b, 'iconColor', 'text')],
    ],
    card: (b) => [[action(b), color('background', b, 'bgColor', 'surface')], []],
    overlay: (b) => [
      [
        pick('place', b, 'anchor', [
          ['top-right', 'topRight'],
          ['top-left', 'topLeft'],
          ['bottom-right', 'bottomRight'],
          ['bottom-left', 'bottomLeft'],
          ['center', 'middle'],
        ]),
      ],
      [
        px('shiftRight', b, 'offsetX', 0, { min: -999 }),
        px('shiftDown', b, 'offsetY', 0, { min: -999 }),
      ],
    ],
    layout: (b) => [
      [
        pick('direction', b, 'direction', [
          ['row', 'row'],
          ['column', 'column'],
        ]),
        pick('spread', b, 'justify', [
          ['', 'start'],
          ['center', 'center'],
          ['flex-end', 'end'],
          ['space-between', 'edges'],
          ['space-around', 'evenly'],
        ]),
        color('background', b, 'bgColor', 'surface'),
      ],
      [
        pick('lineUp', b, 'align', [
          ['', 'stretched'],
          ['flex-start', 'start'],
          ['center', 'center'],
          ['flex-end', 'end'],
        ]),
        px('gap', b, 'gap', 8),
      ],
    ],
    badge: (b) => [
      [color('color', b, 'color')],
      [color('textColor', b, 'textColor', 'text'), px('rounding', b, 'radius', 999)],
    ],
    divider: () => [[], []],
    button: (b) => [
      [action(b), picture('icon', 'icon', b, 'icon'), color('color', b, 'color')],
      [
        yesNo('look', b, 'flat', 'textOnly', 'filled'),
        pick('size', b, 'size', [
          ['normal', 'normal'],
          ['small', 'small'],
          ['large', 'large'],
        ]),
        !b.flat && color('textColor', b, 'textColor', 'text'),
        px('rounding', b, 'radius', option('fromApp')),
      ],
    ],
    tabs: (b) => [
      [
        items(
          'tabs',
          b.tabs,
          (tab) => [stored('text', 'name', tab, 'label'), screenChoice(tab)],
          (tab) => shown(tab.label),
          () => ({ label: '', screenId: '' }),
          t('appBuilder.addTab'),
          1,
        ),
      ],
      [],
    ],
    tabPanel: (b) => [
      [
        items(
          'tabs',
          b.tabs,
          (tab) => [stored('text', 'name', tab, 'label')],
          (tab) => shown(tab.label),
          () => ({ label: '', blocks: [] }),
          t('appBuilder.addTab'),
          1,
        ),
      ],
      [],
    ],
    list(b) {
      const source = b.source || 'contacts'
      return [
        [
          line('pick', 'shows', b, 'source', {
            value: source === 'contacts' && b.onlyFollowed ? 'followed' : source,
            options: ['contacts', 'followed', 'flagCollection', 'entity', 'entityCollection'].map(
              (id) => ({ value: id, label: option(`list.${id}`) }),
            ),
            set(id) {
              b.source = id === 'followed' ? 'contacts' : id
              b.onlyFollowed = id === 'followed'
            },
          }),
          source === 'flagCollection' && remembered(b),
          source === 'entity' &&
            line('pick', 'record', b, 'schemaId', {
              value: b.schemaId || null,
              none: option('choose'),
              options: schemas().map((s) => ({ value: s.id, label: s.label || s.id })),
            }),
          ...(source === 'entityCollection' ? [field(b, ['collection']), instance(b)] : []),
        ],
        [],
      ]
    },
    conversations: (b) => [
      [
        pick('shownName', b, 'nameField', [
          ['name', 'theirName'],
          ['pseudo', 'theirPseudo'],
        ]),
        pick(
          'photo',
          b,
          'showAvatar',
          [
            [true, 'yes'],
            [false, 'no'],
          ],
          {
            value: b.showAvatar !== false,
          },
        ),
      ],
      [],
    ],
    schedule: (b) => [[field(b, ['schedule']), instance(b)], []],
    ledger: (b) => [[remembered(b)], []],
    form: (b) => [
      [stored('said', 'asked', b, 'label'), ...keptIn(b)],
      [
        pick('saved', b, 'commitMode', [
          ['live', 'atOnce'],
          ['blur', 'onLeave'],
          ['button', 'withButton'],
        ]),
        yesNo('editable', b, 'readonly', 'no', 'yes'),
      ],
    ],
    lookup: (b) => [
      [
        stored('text', 'asked', b, 'placeholder'),
        items(
          'results',
          b.results,
          (r) => [
            stored('text', 'title', r, 'title'),
            stored('said', 'excerpt', r, 'excerpt'),
            stored('text', 'source', r, 'source'),
            line('condition', 'found', r, 'requires', {
              set: (v) => (r.requires = v || null),
            }),
            action(r),
          ],
          (r) => shown(r.title),
          () => ({
            title: '',
            excerpt: '',
            source: '',
            requires: null,
            action: { type: 'none' },
          }),
          t('appBuilder.addResult'),
        ),
      ],
      [],
    ],
    map: (b) => [
      [
        picture('file', 'image', b, 'src', { set: (path) => (b.src = path || '') }),
        items(
          'places',
          b.pois,
          place,
          (poi) => shown(poi.label),
          () => ({ x: 50, y: 50, label: '', icon: '', color: '', action: { type: 'none' } }),
          t('appBuilder.addPlace'),
        ),
      ],
      [
        px('height', b, 'height', 280),
        line('number', 'zoom', b, 'initialZoom', { none: '100', unit: '%' }),
      ],
    ],
  }
  const inContacts = (b) => {
    const list = editor.listAround(b)
    return !!list && (list.source || 'contacts') === 'contacts'
  }

  function insertValue(block) {
    const key = TEXT[block.type] || (block.type === 'button' && 'label')
    if (!key) return null
    return {
      kind: 'pick',
      id: 'insert',
      label: label('insert'),
      soft: true,
      value: null,
      none: option('aValue'),
      options: values.options(editor.listAround(block)),
      set: (token) => (block[key] = [block[key], token].filter(Boolean).join(' ')),
    }
  }

  return (block) => {
    const [main, more] = KINDS[block.type]?.(block) || [[], []]
    return {
      main: [...main, insertValue(block), condition(block)].filter(Boolean),
      more: [
        ...more,
        px('before', block, 'spacingBefore', 0),
        px('after', block, 'spacingAfter', 0),
      ].filter(Boolean),
    }
  }
}
