// Auto-discovers every phone app instead of hand-maintaining a list —
// ANY folder at src/components/apps/<id>/ with a manifest.js (default-
// exporting {id, order, labelKey, icon, color, badge(story)}) and an
// App.vue shows up here automatically, no other file needs editing. This
// is what makes the engine genuinely extensible for an open-source
// contributor: add a properly-shaped folder, get a working app — not just
// toggleable, actually pluggable at the source level.
//
// `icon` is a Material icon name (rendered via q-icon) — for a custom
// image instead, add an `iconImage` field pointing at an imported asset
// (`import icon from './icon.png'` at the top of manifest.js, then
// `iconImage: icon`) and leave `icon` unset. HomeScreen.vue/SetupWizard.vue
// render `iconImage` (a full-bleed image tile) in preference to `icon`
// (a centered glyph on a `color` background) when both are absent/present.
//
// App.vue's own styling can be a single inline <style scoped> block like
// the 5 built-ins use, or — for anyone who'd rather keep markup/script/
// style in separate files — Vue's native
// `<style scoped src="./App.css"></style>` works unmodified here too;
// nothing about this registry cares either way.
//
// Root-absolute glob patterns (the leading `/`) resolve against whichever
// project Vite is currently building, not against this file's own location
// — so this still works unmodified inside the temp shell src-electron/ipc/
// build.js assembles for an exported game (it copies src/components/apps
// and src/engine wholesale, then runs its own `quasar build` on that copy).
// A contributed app added to the editor's own source is therefore shipped
// in every exported game from that point on (until toggled off per-project
// via game.disabledApps, see PhoneApps.vue's "Applications" panel).
//
// Every consumer (PhoneShell.vue, HomeScreen.vue, SetupWizard.vue,
// PhoneApps.vue) reads APP_REGISTRY — none of them hardcode the app list
// anymore.
const manifestModules = import.meta.glob('/src/components/apps/*/manifest.js', { eager: true })
const componentModules = import.meta.glob('/src/components/apps/*/App.vue', { eager: true })

const MANIFEST_SUFFIX = '/manifest.js'
const APPS_ROOT = '/src/components/apps/'

function appDirFromManifestPath(path) {
  return path.slice(APPS_ROOT.length, path.length - MANIFEST_SUFFIX.length)
}

export const APP_REGISTRY = Object.entries(manifestModules)
  .map(([path, mod]) => {
    const dir = appDirFromManifestPath(path)
    const component = componentModules[`${APPS_ROOT}${dir}/App.vue`]?.default
    if (!component) {
      // A manifest with no matching App.vue is a broken/half-written app
      // module — skip it rather than register something with nothing to
      // render (PhoneShell.vue would just show a blank screen for it).
      console.warn(`[stories-engine] app "${dir}" has a manifest.js but no App.vue — skipped`)
      return null
    }
    return { ...mod.default, component }
  })
  .filter(Boolean)
  // `order` is optional — an app that doesn't set one sorts after every one
  // that does, in whatever order import.meta.glob happened to enumerate
  // them (stable sort keeps that enumeration order among ties).
  .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))
