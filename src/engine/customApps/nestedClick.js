// A clickable container (a card, a map pin with its own content) wraps an
// arbitrary block subtree. A click on its passive content (text, image...)
// belongs to the container, but a click on a control nested inside it (a
// button, a field, another clickable card...) must only run that control.
const INTERACTIVE = 'button, input, textarea, select, a, label, .clickable, .map-viewport'

export function isNestedControlClick(event) {
  const hit = event.target?.closest?.(INTERACTIVE)
  return Boolean(hit && hit !== event.currentTarget && event.currentTarget.contains(hit))
}
