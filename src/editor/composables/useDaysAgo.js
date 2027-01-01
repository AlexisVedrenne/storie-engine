// "24 days ago", "yesterday"... in the language of the editor. Without a
// number the game counts one day (see daysAgoIso in engine/stores/story.js).
import { useEditorI18n } from '@/editor/i18n'

export function useDaysAgo() {
  const { locale } = useEditorI18n()
  // `exact`: never rounded to weeks or months.
  return (daysAgo, exact = false) => {
    const days = Math.round(daysAgo ?? 1)
    const [n, unit] =
      exact || days < 14
        ? [days, 'day']
        : days < 60
          ? [Math.round(days / 7), 'week']
          : [Math.round(days / 30), 'month']
    const said = new Intl.RelativeTimeFormat(locale.value, { numeric: 'auto' }).format(-n, unit)
    return said[0].toUpperCase() + said.slice(1)
  }
}
