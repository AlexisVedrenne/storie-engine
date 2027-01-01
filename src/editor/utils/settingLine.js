// One line of settings (see SettingRows.vue) for the value kept under `key` in
// `target`. `words`: { label(id), none } of the page.
export const settingLine =
  (words) =>
  (kind, id, target, key, more = {}) => ({
    kind,
    id,
    label: words.label(id),
    value: target[key],
    set: (value) => (target[key] = value),
    none: words.none,
    ...more,
  })
