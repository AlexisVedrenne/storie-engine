<template>
  <q-page class="editor-page">
    <!-- Guards every child below (ChapterList/ContactList/.../GameSettingsDialog) from
         ever mounting with story.project === null — several of them read
         story.project.<field> directly at setup() top level (not behind
         optional chaining), so without this the page hard-crashes instead
         of just showing nothing. Reachable with no project loaded via
         dev-server HMR resetting the Pinia store while still routed to
         /editor, or landing here directly (browser back/forward, a stale
         URL) without going through OpenProjectPage's load flow first. -->
    <div v-if="!story.project" class="editor-empty">
      <q-spinner color="primary" size="32px" />
      <p>{{ t('editorPage.noProject') }}</p>
    </div>

    <template v-else>
      <EditorNav
        :current="place.section.id"
        :project-name="story.project?.manifest?.name || t('editorPage.untitledProject')"
        :compact="navCompact"
        @go="goToSection"
        @open-game="gameSettingsRef?.open()"
        @open-settings="editorSettingsDialogRef?.open()"
        @open-concepts="conceptsDialogRef?.open()"
        @switch-project="closeProject"
      />

      <div class="workspace">
        <EditorHeader
          :title="
            viewMode === 'apps' && itemOnScreen ? tabName(place.tab) : sectionName(place.section)
          "
          :item="itemOnScreen"
          :siblings="itemSiblings"
          :tabs="headerTabs"
          :current-tab="place.tab.id"
          :back-label="backTarget?.label"
          @up="viewMode === 'apps' ? goToTab('apps') : goToSection(place.section.id)"
          @pick="pickItem"
          @tab="goToTab"
          @back="goBack"
        >
          <template #actions>
            <span v-if="dirty" class="dirty-dot">
              {{ navCompact ? '●' : t('editorPage.unsavedTooltip') }}
              <q-tooltip v-if="navCompact">{{ t('editorPage.unsavedTooltip') }}</q-tooltip>
            </span>
            <q-btn dense flat round icon="undo" :disable="!canUndo" @click="undo">
              <q-tooltip>{{ t('editorPage.undoTooltip') }}</q-tooltip>
            </q-btn>
            <q-btn dense flat round icon="redo" :disable="!canRedo" @click="redo">
              <q-tooltip>{{ t('editorPage.redoTooltip') }}</q-tooltip>
            </q-btn>
            <!-- Owns the background auto-sync timer: must stay mounted as long
               as a project is open. -->
            <CloudSyncButton />
            <q-btn
              dense
              flat
              round
              :icon="focusPreview ? 'visibility_off' : 'smartphone'"
              class="btn-ghost"
              @click="focusPreview = !focusPreview"
            >
              <q-tooltip>{{
                focusPreview ? t('editorPage.showEditing') : t('editorPage.previewOnly')
              }}</q-tooltip>
            </q-btn>
            <q-btn dense flat round icon="refresh" class="btn-ghost" @click="restartPreview">
              <q-tooltip>{{ t('editorPage.restartPreviewTooltip') }}</q-tooltip>
            </q-btn>
            <q-btn
              dense
              outline
              no-caps
              icon="search"
              class="header-btn"
              :label="navCompact ? undefined : t('editorNav.search')"
              :aria-label="t('editorNav.search')"
              @click="globalSearchDialogRef?.open()"
            >
              <q-tooltip>{{ t('editorPage.globalSearchTooltip') }}</q-tooltip>
            </q-btn>
            <q-btn
              dense
              outline
              no-caps
              class="header-btn publish-btn"
              :label="t('editorNav.publish')"
              :loading="validating || openingBuildStepper"
            >
              <q-menu class="nav-menu">
                <q-list>
                  <q-item v-close-popup clickable @click="runValidation">
                    <q-item-section avatar><q-icon name="fact_check" /></q-item-section>
                    <q-item-section>
                      <q-item-label>{{ t('editorNav.validate') }}</q-item-label>
                      <q-item-label caption>{{ t('editorNav.validateHint') }}</q-item-label>
                    </q-item-section>
                  </q-item>
                  <q-item v-close-popup clickable @click="webPreviewDialogRef?.open()">
                    <q-item-section avatar><q-icon name="qr_code_2" /></q-item-section>
                    <q-item-section>
                      <q-item-label>{{ t('editorNav.webPreview') }}</q-item-label>
                      <q-item-label caption>{{ t('editorNav.webPreviewHint') }}</q-item-label>
                    </q-item-section>
                  </q-item>
                  <q-item v-close-popup clickable @click="openBuildStepper">
                    <q-item-section avatar><q-icon name="rocket_launch" /></q-item-section>
                    <q-item-section>
                      <q-item-label>{{ t('editorNav.build') }}</q-item-label>
                      <q-item-label caption>{{ t('editorNav.buildHint') }}</q-item-label>
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-menu>
            </q-btn>
            <!-- Main action: always visible, always at the far right. -->
            <q-btn
              dense
              unelevated
              no-caps
              icon="save"
              class="header-btn save-btn"
              :label="navCompact ? undefined : t('editorPage.saveBtn')"
              :aria-label="t('editorPage.saveBtn')"
              color="primary"
              :disable="!dirty"
              @click="save()"
            />
          </template>
        </EditorHeader>

        <EditorSettingsDialog
          ref="editorSettingsDialogRef"
          :autosave="autosave"
          :building="openingBuildStepper"
          @update:autosave="autosave = $event"
          @switch-project="closeProject"
        />
        <GlobalSearchDialog ref="globalSearchDialogRef" @navigate="followLink" />
        <ConceptsDialog ref="conceptsDialogRef" />

        <div class="panes">
          <!-- Default state for the Chapitres tab: nothing selected yet =
             full-bleed graph, no form/preview clutter (user feedback: the
             3-pane split made the graph itself unreadably cramped and the
             UI noisy before a chapter is even picked). A separate absolute
             overlay ON TOP of the untouched splitter below, rather than
             conditionally removing that splitter/its Teleport target.
             v-show (not v-if) — same permanently-mounted rule as the
             focus/docked panes below applies here too: #phone-slot-
             chapterpage (in the sibling overlay) is one of 3 Teleport
             targets now, and a target that disappears out from under an
             active Teleport is exactly the "Invalid Teleport target" crash
             class already hit once in this codebase (that's also why THIS
             overlay stays mounted even though it holds no Teleport target
             itself — toggling between v-if and v-show for the two sibling
             overlays independently would still fight the same Teleport,
             simplest to keep both always-mounted). Clicking a node sets
             `selectedIndex`, which hides this overlay and reveals the
             chapter-page overlay below (which has a "← Retour au graphe"
             button to come back). -->
          <!-- `<transition>` works fine wrapping a v-show'd element — it only
             toggles CSS classes around the show/hide, the element itself
             never unmounts, so this doesn't reopen the Teleport-target risk
             the comments below are so careful about. -->
          <transition name="pane-fade">
            <div v-show="graphActive" class="graph-fullscreen">
              <ChapterGraph
                v-model="selectedIndex"
                :active="graphActive"
                @preview-from="previewFrom"
              />
            </div>
          </transition>

          <!-- Once a chapter IS selected: a full-page 2-pane layout (form |
             phone), no graph column at all. v-show on the wrapper (see
             above) + v-if on the inner content (guards `selectedChapter.*`
             field access for when this is hidden and selectedChapter is
             null) — #phone-slot-chapterpage itself must stay permanently
             in the DOM regardless of which of the two states is active. -->
          <transition name="pane-fade">
            <div
              v-show="!focusPreview && viewMode === 'chapters' && selectedChapter"
              class="chapter-page-fullscreen"
            >
              <q-splitter v-model="splitInner" :limits="[30, 85]" class="full-splitter">
                <template #before>
                  <div class="pane timeline-pane" :class="{ 'flow-pane': chapterView === 'flow' }">
                    <template v-if="selectedChapter">
                      <div class="panel chapter-header">
                        <q-btn-toggle
                          v-model="chapterView"
                          no-caps
                          padding="4px 12px"
                          unelevated
                          toggle-color="primary"
                          :options="chapterViewOptions"
                        />
                        <q-input
                          class="chapter-title"
                          dense
                          outlined
                          ref="chapterTitleInputRef"
                          :label="t('editorPage.chapterTitleLabel')"
                          v-model="selectedChapter.title"
                          @blur="renameChapterIfNeeded"
                        >
                          <template #append>
                            <EmojiPickerBtn
                              @pick="
                                (e) =>
                                  (selectedChapter.title = insertEmojiAtCaret(
                                    chapterTitleInputRef,
                                    selectedChapter.title,
                                    e,
                                  ))
                              "
                            />
                          </template>
                        </q-input>
                        <q-btn
                          dense
                          flat
                          round
                          icon="play_arrow"
                          color="primary"
                          class="btn-ghost"
                          @click="previewFrom(selectedChapter.id)"
                        >
                          <q-tooltip>{{ t('editorPage.previewFromChapterTooltip') }}</q-tooltip>
                        </q-btn>
                        <q-btn
                          dense
                          flat
                          round
                          icon="flag"
                          class="btn-ghost"
                          @click="flagsDialogOpen = true"
                        >
                          <q-tooltip>{{ t('editorPage.flagsTooltip') }}</q-tooltip>
                        </q-btn>
                      </div>

                      <template v-if="chapterView === 'flow'">
                        <ChapterFlow
                          ref="chapterFlowRef"
                          class="chapter-flow-slot"
                          :chapter="selectedChapter"
                          @open="openChapter"
                          @checkpoint="resyncUndoHistory"
                          @undo="undo"
                        />
                      </template>
                      <template v-else>
                        <ChapterEndScreenForm v-if="isEndingChapter" :chapter="selectedChapter" />
                        <TimelineEditor :entries="selectedChapter.timeline" />
                      </template>
                    </template>
                  </div>
                </template>
                <template #after>
                  <div class="pane preview-pane">
                    <div id="phone-slot-chapterpage" class="phone-slot"></div>
                  </div>
                </template>
              </q-splitter>
            </div>
          </transition>

          <transition name="pane-fade">
            <div v-if="peopleActive" class="people-fullscreen">
              <PeoplePage
                :list="dataSubTab"
                :index="dataSubTab === 'threads' ? selectedThreadIndex : selectedContactIndex"
                @open="openPerson"
                @follow="followUse"
                @checkpoint="resyncUndoHistory"
                @undo="undo"
              />
            </div>
          </transition>

          <transition name="pane-fade">
            <div v-if="phonePage" class="people-fullscreen phone-page">
              <component
                :is="phonePage"
                :game="story.project.gameConfig"
                @apps="goToTab('apps')"
                @checkpoint="resyncUndoHistory"
                @open="(index) => (selectedCustomAppIndex = index)"
              />
            </div>
          </transition>

          <!-- v-show while the app is tried: what was open stays open. -->
          <transition name="pane-fade">
            <div
              v-if="viewMode === 'apps' && selectedCustomApp"
              v-show="!focusPreview"
              class="people-fullscreen phone-page"
            >
              <AppBuilder
                :key="selectedCustomApp.id"
                v-model:place="appPlace"
                :app="selectedCustomApp"
                @try="tryApp"
                @checkpoint="resyncUndoHistory"
                @undo="undo"
              />
            </div>
          </transition>

          <transition name="pane-fade">
            <div v-if="viewMode === 'seed' && !focusPreview" class="people-fullscreen phone-page">
              <PhoneSeed
                :bucket="selectedSeedBucket"
                :talk="selectedSeedTalk"
                @show="showSeed"
                @checkpoint="resyncUndoHistory"
                @undo="undo"
              />
            </div>
          </transition>

          <!-- Both layouts stay permanently mounted (v-show, not v-if/v-else) —
           only their CSS display toggles with focusPreview. A single
           <PhoneShell/> lives outside both, Teleported into whichever
           layout's slot is currently visible: v-if/v-else here would
           unmount/remount PhoneShell on every "Aperçu seul" toggle (the
           same bug already fixed once for viewMode tab switches — see the
           note below — this is the other place it still existed). -->
          <div v-show="focusPreview" class="pane preview-pane focus-mode">
            <!-- The topbar's "Aperçu seul" toggle does the exact same thing,
               but it's easy to miss once you're staring at a full-screen
               phone — a small "click to exit" hint right where the eye
               already is doesn't require reading the toolbar first. -->
            <button class="preview-exit-hint" @click="focusPreview = false">
              <q-icon name="visibility_off" size="14px" />
              {{ t('editorPage.previewExitHint') }}
            </button>
            <div id="phone-slot-focus" class="phone-slot"></div>
            <VariableInspectorPanel v-if="viewMode === 'apps' && selectedCustomApp" />
          </div>

          <!-- Single splitter tree shared by all view modes — only the
           list/form content inside switches with viewMode. PhoneShell stays
           mounted at the same template position across tab switches so it
           never gets destroyed/recreated (it used to live in separate
           branches, one per viewMode, which made Vue tear down and reboot
           the whole preview on every tab click). -->
          <q-splitter
            v-show="!focusPreview"
            :model-value="hasListPane ? splitOuter : 0"
            :limits="hasListPane ? [12, 45] : [0, 45]"
            :separator-style="hasListPane ? undefined : 'display: none'"
            class="full-splitter"
            @update:model-value="(v) => hasListPane && (splitOuter = v)"
          >
            <template #before>
              <q-tab-panels class="pane chapters-pane" v-model="viewMode" animated>
                <q-tab-panel name="reactions" class="data-panel">
                  <q-tabs
                    dense
                    no-caps
                    v-model="reactionsSubTab"
                    class="data-subtabs"
                    active-color="primary"
                    indicator-color="primary"
                    align="left"
                  >
                    <q-tab name="events" :label="t('editorPage.reactionsSubEvents')" />
                    <q-tab name="automations" :label="t('editorPage.reactionsSubAutomations')" />
                  </q-tabs>
                  <q-separator />
                  <div class="data-subpanel">
                    <EventList v-if="reactionsSubTab === 'events'" v-model="selectedEventIndex" />
                    <AutomationList
                      v-else-if="reactionsSubTab === 'automations'"
                      v-model="selectedAutomationIndex"
                    />
                  </div>
                </q-tab-panel>
                <q-tab-panel name="interactions">
                  <InteractionDefList v-model="selectedInteractionIndex" />
                </q-tab-panel>
                <q-tab-panel name="apps" />
                <q-tab-panel name="data">
                  <EntitySchemaList v-if="dataSubTab === 'schemas'" v-model="selectedSchemaIndex" />
                </q-tab-panel>
                <q-tab-panel name="game" />
                <q-tab-panel name="assets">
                  <AssetTree v-model="selectedAssetFolder" />
                </q-tab-panel>
                <q-tab-panel name="i18n"><LocaleList v-model="selectedLocale" /> </q-tab-panel>
                <q-tab-panel name="seed" />
              </q-tab-panels>
            </template>

            <template #after>
              <q-splitter v-model="splitInner" :limits="[30, 85]" class="full-splitter">
                <template #before>
                  <q-tab-panels
                    v-model="viewMode"
                    animated
                    transition-prev="fade"
                    transition-next="fade"
                    class="pane timeline-pane"
                  >
                    <q-tab-panel name="reactions">
                      <template v-if="reactionsSubTab === 'events'">
                        <EventForm v-if="selectedEvent" :event="selectedEvent" />
                        <div v-else class="empty-state">
                          <q-icon name="sensors" size="40px" />
                          {{ t('editorPage.eventsEmptyState') }}
                        </div>
                      </template>
                      <template v-else-if="reactionsSubTab === 'automations'">
                        <AutomationForm v-if="selectedAutomationDef" :def="selectedAutomationDef" />
                        <div v-else class="empty-state">
                          <q-icon name="bolt" size="40px" />
                          {{ t('editorPage.automationsEmptyState') }}
                        </div>
                      </template>
                    </q-tab-panel>

                    <q-tab-panel name="interactions">
                      <InteractionDefForm
                        v-if="selectedInteractionDef"
                        :def="selectedInteractionDef"
                      />
                      <div v-else class="empty-state">
                        <q-icon name="touch_app" size="40px" />
                        {{ t('editorPage.interactionsEmptyState') }}
                      </div>
                    </q-tab-panel>

                    <q-tab-panel name="apps" />

                    <q-tab-panel name="data">
                      <FlagsPanel v-if="dataSubTab === 'flags'" :game="story.project.gameConfig" />
                      <template v-else-if="dataSubTab === 'schemas'">
                        <EntitySchemaForm v-if="selectedSchemaDef" :def="selectedSchemaDef" />
                        <div v-else class="empty-state">
                          <q-icon name="dataset" size="40px" />
                          {{ t('editorPage.schemasEmptyState') }}
                        </div>
                      </template>
                    </q-tab-panel>

                    <q-tab-panel name="game" />

                    <q-tab-panel name="assets">
                      <AssetsPanel v-model:folder="selectedAssetFolder" />
                    </q-tab-panel>

                    <q-tab-panel name="i18n">
                      <I18nBucketEditor
                        v-if="selectedLocale"
                        :locale="selectedLocale"
                        v-model:bucket="selectedBucket"
                      />
                      <div v-else class="empty-state">
                        <q-icon name="translate" size="40px" />
                        {{ t('editorPage.i18nEmptyState') }}
                      </div>
                    </q-tab-panel>

                    <q-tab-panel name="seed" />
                  </q-tab-panels>
                </template>

                <template #after>
                  <div class="pane preview-pane">
                    <div id="phone-slot-docked" class="phone-slot"></div>
                  </div>
                </template>
              </q-splitter>
            </template>
          </q-splitter>

          <!-- defer (Vue 3.5+) — the target divs live inside the same render
           tree as this Teleport (nested in q-splitter slots above), not
           some pre-existing DOM node outside the component tree, so they
           don't exist yet on the very first synchronous mount pass without
           it. Without `defer`, this intermittently threw "Failed to locate
           Teleport target"/"Invalid Teleport target: null" on first
           navigation into the editor, which then corrupted later renders
           (unrelated-looking "Cannot read properties of null
           (reading 'emitsOptions')" crashes on subsequent clicks were a
           downstream symptom of the same failed mount, not a separate bug).
           Third target (#phone-slot-chapterpage) added for the chapter
           full-page overlay above — its condition and its target div are
           driven by the same reactive state (viewMode/selectedChapter), so
           the target always exists whenever this computed points at it,
           same safety property the original two targets already relied on. -->
          <Teleport
            defer
            :to="
              focusPreview
                ? '#phone-slot-focus'
                : viewMode === 'chapters' && selectedChapter
                  ? '#phone-slot-chapterpage'
                  : '#phone-slot-docked'
            "
          >
            <!-- Always the raised size cap (600x1200 vs. 480x960 default, see
               PhoneShell.vue's own `large` comment) — not just in focus
               mode. The docked/chapter-page panes are user-resizable
               splitters with plenty of room on anything but a small window,
               and PhoneShell's own min(94vw, cap, 94vh*9/18) sizing already
               shrinks it back down on a narrower one — so there was never a
               real reason to cap it lower there specifically. -->
            <PhoneShell large />
          </Teleport>
        </div>
      </div>

      <!-- Opened from the chapter-header "flag" button (not a tab — flags
           are project-wide, but the author wants them a click away while
           actually writing a chapter's conditions/effects, not a context
           switch to a whole separate view). Saves gameConfig straight to
           disk on close: this dialog can be open while viewMode is still
           'chapters', so the normal dirty/save watch (armed on
           selectedChapter, see activeResource) never sees gameConfig
           change on its own. -->
      <GameSettingsDialog ref="gameSettingsRef" />

      <q-dialog v-model="flagsDialogOpen" @hide="onFlagsDialogHide">
        <q-card class="flags-dialog-card">
          <q-card-section>
            <div class="text-subtitle1">{{ t('editorPage.flagsDialogTitle') }}</div>
          </q-card-section>
          <q-card-section class="flags-dialog-body scroll">
            <FlagsPanel :game="story.project.gameConfig" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat :label="t('common.close')" color="primary" v-close-popup />
          </q-card-actions>
        </q-card>
      </q-dialog>
    </template>

    <WebPreviewDialog ref="webPreviewDialogRef" :root-path="story.project.rootPath" />
    <BuildStepper ref="buildStepperRef" />
    <!-- position: fixed, mounted once at the page root — stays reachable
         above the phone regardless of which of its 3 Teleport slots is
         currently active (docked/chapter-page/focus-preview), without
         needing a topbar button or touching any of those Teleport targets
         (see the "Invalid Teleport target" warnings elsewhere in this
         file). Self-contained: owns its own toggle button. -->
    <DebugPanel v-if="story.started" />
  </q-page>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Dialog, Notify, useQuasar } from 'quasar'
import { useStoryStore } from '@/engine/stores/story'
import { usePhoneStore } from '@/engine/stores/phone'
import {
  serializeChapter,
  serializeContacts,
  serializeThreads,
  serializeGame,
  serializeI18nBucket,
  serializeSeedBucket,
} from '@/project/serializeChapter'
import { validateProject, collectAssetPaths } from '@/project/validateProject'
import { generateChapterId } from '@/editor/utils/chapterId'
import { DEFAULT_LOCALE } from '@/engine/i18n/locales'
import PhoneShell from '@/components/phone/PhoneShell.vue'
import ChapterGraph from '@/editor/components/ChapterGraph.vue'
import TimelineEditor from '@/editor/components/TimelineEditor.vue'
import ChapterFlow from '@/editor/components/ChapterFlow.vue'
import ChapterEndScreenForm from '@/editor/components/ChapterEndScreenForm.vue'
import PeoplePage from '@/editor/components/PeoplePage.vue'
import GameSettingsDialog from '@/editor/components/GameSettingsDialog.vue'
import PhoneApps from '@/editor/components/PhoneApps.vue'
import PhoneLook from '@/editor/components/PhoneLook.vue'
import PhoneSounds from '@/editor/components/PhoneSounds.vue'
import FlagsPanel from '@/editor/components/FlagsPanel.vue'
import EventList from '@/editor/components/EventList.vue'
import EventForm from '@/editor/components/EventForm.vue'
import InteractionDefList from '@/editor/components/InteractionDefList.vue'
import InteractionDefForm from '@/editor/components/InteractionDefForm.vue'
import AppBuilder from '@/editor/components/AppBuilder.vue'
import VariableInspectorPanel from '@/editor/components/VariableInspectorPanel.vue'
import { generateTestData } from '@/editor/utils/generateTestData'
import EntitySchemaList from '@/editor/components/EntitySchemaList.vue'
import EntitySchemaForm from '@/editor/components/EntitySchemaForm.vue'
import AutomationList from '@/editor/components/AutomationList.vue'
import AutomationForm from '@/editor/components/AutomationForm.vue'
import AssetsPanel from '@/editor/components/AssetsPanel.vue'
import AssetTree from '@/editor/components/AssetTree.vue'
import LocaleList from '@/editor/components/LocaleList.vue'
import I18nBucketEditor from '@/editor/components/I18nBucketEditor.vue'
import PhoneSeed from '@/editor/components/PhoneSeed.vue'
import EmojiPickerBtn from '@/components/shared/EmojiPickerBtn.vue'
import { insertEmojiAtCaret } from '@/components/shared/emojiInsert'
import EditorNav from '@/editor/components/EditorNav.vue'
import EditorHeader from '@/editor/components/EditorHeader.vue'
import EditorSettingsDialog from '@/editor/components/EditorSettingsDialog.vue'
import GlobalSearchDialog from '@/editor/components/GlobalSearchDialog.vue'
import ConceptsDialog from '@/editor/components/ConceptsDialog.vue'
import DebugPanel from '@/editor/components/DebugPanel.vue'
import WebPreviewDialog from '@/editor/components/WebPreviewDialog.vue'
import BuildStepper from '@/editor/components/BuildStepper.vue'
import CloudSyncButton from '@/editor/components/CloudSyncButton.vue'
import { useUndoHistory, descriptorsEqual } from '@/editor/composables/useUndoHistory'
import { SECTIONS, locate } from '@/editor/utils/sections'
import { useEditorI18n } from '@/editor/i18n'

const { t } = useEditorI18n()

const AUTOSAVE_KEY = 'stories-engine-autosave'
const SPLIT_OUTER_KEY = 'stories-engine-split-outer'
const SPLIT_INNER_KEY = 'stories-engine-split-inner'
const CHAPTER_VIEW_KEY = 'stories-engine-chapter-view'
const AUTOSAVE_DEBOUNCE_MS = 1200
// Coalescing window for undo history commits — see useUndoHistory.js's own
// comment for why this is deliberately separate from AUTOSAVE_DEBOUNCE_MS.
const UNDO_COMMIT_DEBOUNCE_MS = 600
// Shared with OpenProjectPage.vue (set on open/create) — "Changer de projet"
// clears it so leaving a project is a deliberate exit, not something the
// next launch silently undoes by reopening the same project.
const LAST_PROJECT_KEY = 'stories-engine-last-project'

const router = useRouter()
const story = useStoryStore()
const phone = usePhoneStore()
const chapterTitleInputRef = ref(null)

// Below this width the menu keeps its 6 entries in the same order, but only
// shows an icon and a short name (the default window is 1000px wide).
const $q = useQuasar()
const NAV_COMPACT_WIDTH = 1300
const navCompact = computed(() => $q.screen.width < NAV_COMPACT_WIDTH)

const flagsDialogOpen = ref(false)
const gameSettingsRef = ref(null)
const webPreviewDialogRef = ref(null)
const buildStepperRef = ref(null)
const editorSettingsDialogRef = ref(null)
const globalSearchDialogRef = ref(null)
const conceptsDialogRef = ref(null)
// Explicit persist — this dialog opens on top of the 'chapters' tab, whose
// dirty/save watch is armed on `selectedChapter`, not on `gameConfig` (see
// activeResource below), so editing a flag's label here needs its own
// write, same IPC call as the 'game'/'reactions' tabs' own save() branch.
async function onFlagsDialogHide() {
  await window.storieAPI.saveGame({
    rootPath: story.project.rootPath,
    source: serializeGame(story.project.gameConfig),
  })
}

// See the template comment above the v-if="!story.project" guard — this
// sends the user back to pick/reload a project instead of leaving them on
// a permanently empty page.
if (!story.project) {
  router.replace({ name: 'open-project' })
}

// Which project-wide resource is being edited — chapters keep their existing
// 3-pane layout, contacts/threads/game reuse the same list+form+preview
// shape (see docs/phase3-plan.md Phase 4 roadmap). Reuses the app's existing
// q-btn-toggle mode-switch convention (see ChoiceEntryForm.vue's SMS/DM
// toggle) rather than introducing routing/tabs, which have no precedent here.
const viewMode = ref('chapters')

// `null` = nothing selected — the Chapitres tab's default state (full-bleed
// graph, see the `graph-fullscreen` overlay above) unlike every other tab's
// index ref, which always defaults to row 0.
const selectedIndex = ref(null)
const selectedChapter = computed(() =>
  selectedIndex.value == null ? null : story.project?.chapters?.[selectedIndex.value] || null,
)
// Same "no outgoing edges" condition ChapterGraph.vue already uses for the
// "FIN" badge — gates ChapterEndScreenForm.vue's visibility so it only ever
// shows up on a chapter that's actually an ending, never dead UI on an
// ordinary one.
const isEndingChapter = computed(() => !selectedChapter.value?.next?.length)
// Whether the chapter graph (not a chapter's own 2-pane form) is the thing
// actually on screen — passed to ChapterGraph.vue as `active` too, so it
// can re-fit the view on every transition into this state, not just once
// on first mount (see its own comment).
const graphActive = computed(
  () => !focusPreview.value && viewMode.value === 'chapters' && !selectedChapter.value,
)
// null: the page shows everyone.
const selectedContactIndex = ref(null)
const selectedContact = computed(
  () => story.project?.contacts?.[selectedContactIndex.value] || null,
)
const selectedThreadIndex = ref(null)
const selectedThread = computed(() => story.project?.threads?.[selectedThreadIndex.value] || null)
const selectedEventIndex = ref(0)
const selectedEvent = computed(
  () => story.project?.gameConfig?.events?.[selectedEventIndex.value] || null,
)
const selectedInteractionIndex = ref(0)
const selectedInteractionDef = computed(
  () => story.project?.gameConfig?.interactions?.[selectedInteractionIndex.value] || null,
)
// null: the page shows all the apps.
const selectedCustomAppIndex = ref(null)
const selectedCustomApp = computed(
  () => story.project?.customApps?.[selectedCustomAppIndex.value] || null,
)
// Used instead of the raw index below to re-arm the dirty-tracking watch —
// bug fix (user-reported: created a first app, edited it, closed, edits
// gone with no warning). Creating a project's FIRST custom app moves
// `selectedCustomAppIndex` from 0 to 0 (still the only/first slot) — no
// actual value change, so a watch keyed on the index never fires, so
// watchActiveResource() never re-arms onto the new app, so every edit made
// afterward is invisible to the dirty flag/autosave/close-warning. The id
// always genuinely changes (undefined/old-app's-id -> the new app's own
// id), even when the index coincidentally repeats.
const selectedCustomAppId = computed(() => selectedCustomApp.value?.id ?? null)
const selectedSchemaIndex = ref(0)
const selectedSchemaDef = computed(
  () => story.project?.gameConfig?.entitySchemas?.[selectedSchemaIndex.value] || null,
)
const selectedAutomationIndex = ref(0)
const selectedAutomationDef = computed(
  () => story.project?.gameConfig?.automations?.[selectedAutomationIndex.value] || null,
)
// The 'Données' tab groups 4 catalogs that used to each have their own
// top-level tab (Flags was a dialog, not even a tab) — one topbar slot
// instead of four, with this picking which of the four shows. 'flags' has
// no per-item selection (FlagsPanel lists everything at once), so it's the
// only one with nothing analogous to selectedContactIndex.
const dataSubTab = ref('flags')
// Same merge, one level up: Events and Automations are the same shape
// (trigger/condition -> effects/then) and used to each have their own slot
// (Events was standalone, Automations briefly lived under Données) — one
// 'Réactions' tab instead, picking which of the two shows. Interactions
// stays its OWN top-level tab: it's a gesture-sequence builder referenced by
// id from the timeline, not a condition-driven reaction like these two.
const reactionsSubTab = ref('events')
// Flags and the phone's look are a single page each: no list to pick from, so
// the left pane closes instead of holding a placeholder.
const hasListPane = computed(
  () =>
    !['game', 'apps', 'seed'].includes(viewMode.value) &&
    !(viewMode.value === 'data' && dataSubTab.value === 'flags'),
)

// The pages of the phone section, full width. An app being built keeps the
// three-pane layout, with the phone next to it.
const phonePage = computed(() => {
  if (focusPreview.value) return null
  if (viewMode.value === 'game') return dataSubTab.value === 'sounds' ? PhoneSounds : PhoneLook
  return viewMode.value === 'apps' && !selectedCustomApp.value ? PhoneApps : null
})
// Selected folder path within assets/ ('' = root) — same lift-state-up
// pattern as the selection refs above, shared between AssetTree (left pane)
// and AssetsPanel (middle pane, filters its grid to this folder).
const selectedAssetFolder = ref('')
const selectedLocale = ref('')
const selectedBucket = ref('common')
const selectedSeedBucket = ref('messages')
// The screen and the window open in the app being built (see AppBuilder.vue).
const appPlace = ref({ screen: '', sheet: '' })
// The conversation open in it ('' : the first one).
const selectedSeedTalk = ref('')
function showSeed(bucket, talk) {
  selectedSeedBucket.value = bucket
  selectedSeedTalk.value = talk
}

// Identity of whatever's currently being edited — used both to know what
// the dirty flag/autosave watch below is watching (via resolveResource) and
// to give the global undo/redo history (useUndoHistory.js) something
// stable to tag each entry with, independent of what's on screen at the
// moment an entry is undone. 'game'/'reactions'/'interactions' deliberately
// collapse to the SAME descriptor — they all live in game.js, one file,
// one resource, not three (see resolveResource's own comment).
function currentDescriptor() {
  switch (viewMode.value) {
    case 'chapters':
      return selectedChapter.value ? { kind: 'chapter', id: selectedChapter.value.id } : null
    case 'data':
      if (dataSubTab.value === 'contacts') return { kind: 'contacts' }
      if (dataSubTab.value === 'threads') return { kind: 'threads' }
      // 'flags'/'schemas' both live in gameConfig, same file as
      // reactions/interactions below.
      return { kind: 'game' }
    case 'game':
    case 'reactions':
    case 'interactions':
      return { kind: 'game' }
    case 'apps':
      // The list of apps edits their order and visibility, in game.js.
      return selectedCustomApp.value
        ? { kind: 'app', id: selectedCustomApp.value.id }
        : { kind: 'game' }
    case 'assets':
      // Assets tab has no dirty/save flow — imports/deletes are immediate
      // IPC side effects (see AssetsPanel.vue), not a buffered edit.
      return null
    case 'i18n':
      return selectedLocale.value
        ? { kind: 'i18n', locale: selectedLocale.value, bucket: selectedBucket.value }
        : null
    case 'seed':
      return { kind: 'seed', bucket: selectedSeedBucket.value }
    default:
      return null
  }
}

// Resolves a descriptor to the live reactive object/array it names — may
// return null if the target was deleted since (a chapter/app removed via a
// structural op, which always writes to disk immediately and is never
// itself undoable, see docs). Single source of truth: activeResource below
// is just this applied to the CURRENT descriptor, and useUndoHistory.js
// calls it directly to resolve whatever descriptor a stack entry names.
function resolveResource(descriptor) {
  if (!descriptor) return null
  switch (descriptor.kind) {
    case 'chapter':
      return story.project?.chapters?.find((c) => c.id === descriptor.id) || null
    case 'contacts':
      return story.project?.contacts || null
    case 'threads':
      return story.project?.threads || null
    case 'game':
      // Events AND interactions both live inside game.js too
      // (gameConfig.events/gameConfig.interactions) — same file on disk,
      // same dirty/save flow as the Jeu tab, not a separate resource.
      return story.project?.gameConfig || null
    case 'app':
      // Unlike events/interactions, each custom app is its OWN file (see
      // src-electron/ipc/customApps.js) — watched per-app, saved via
      // saveCustomApp, not the whole-project saveGame() below.
      return story.project?.customApps?.find((a) => a.id === descriptor.id) || null
    case 'i18n':
      return story.project?.i18n?.[descriptor.locale]?.[descriptor.bucket] ?? null
    case 'seed':
      // Whole bucket watched (dict or array), same as contacts/threads —
      // NOT narrowed to whichever conversation is open within
      // messages/dms, matching the established "which sub-item is
      // selected doesn't rearm" rule.
      return story.project?.seed?.[descriptor.bucket] ?? null
    default:
      return null
  }
}

// Where to land the user so an undo/redo is actually VISIBLE, not just a
// data change off-screen. Returns false if the target no longer exists
// (chapter/app deleted since this history entry was recorded) so the
// caller can drop the entry instead of navigating nowhere.
function navigateToResource(descriptor, hint) {
  if (!descriptor) return false
  // "Aperçu seul" hides the entire editing panel behind the phone preview
  // — same fix previewFrom() applies in the opposite direction, needed here
  // so whatever we navigate to is actually visible, not just correctly
  // mutated off-screen.
  focusPreview.value = false
  switch (descriptor.kind) {
    case 'chapter': {
      const idx = story.project?.chapters?.findIndex((c) => c.id === descriptor.id)
      if (idx == null || idx < 0) return false
      viewMode.value = 'chapters'
      selectedIndex.value = idx
      return true
    }
    case 'contacts':
      viewMode.value = 'data'
      dataSubTab.value = 'contacts'
      if (hint?.contactIndex !== undefined) selectedContactIndex.value = hint.contactIndex
      return true
    case 'threads':
      viewMode.value = 'data'
      dataSubTab.value = 'threads'
      if (hint?.threadIndex !== undefined) selectedThreadIndex.value = hint.threadIndex
      return true
    case 'game':
      // navHint picks the right sub-tab/row (Jeu/Réactions/Interactions/
      // Données all share one descriptor, see currentDescriptor's comment)
      // — without it, an edit made in Events would land on Jeu, which shows
      // neither the event list nor its form: correctly undone, invisibly so.
      // 'schemas'/'flags' route through the merged Données tab, 'events'/
      // 'automations' through the merged Réactions tab, rather than being
      // top-level viewModes themselves.
      if (hint?.viewMode === 'schemas') {
        viewMode.value = 'data'
        dataSubTab.value = 'schemas'
        if (hint.schemaIndex != null) selectedSchemaIndex.value = hint.schemaIndex
      } else if (hint?.viewMode === 'flags') {
        viewMode.value = 'data'
        dataSubTab.value = 'flags'
      } else if (hint?.viewMode === 'events') {
        viewMode.value = 'reactions'
        reactionsSubTab.value = 'events'
        if (hint.eventIndex != null) selectedEventIndex.value = hint.eventIndex
      } else if (hint?.viewMode === 'automations') {
        viewMode.value = 'reactions'
        reactionsSubTab.value = 'automations'
        if (hint.automationIndex != null) selectedAutomationIndex.value = hint.automationIndex
      } else if (hint?.viewMode === 'interactions') {
        viewMode.value = 'interactions'
        if (hint.interactionIndex != null) selectedInteractionIndex.value = hint.interactionIndex
      } else if (hint?.viewMode === 'apps') {
        viewMode.value = 'apps'
        selectedCustomAppIndex.value = null
      } else {
        viewMode.value = 'game'
        dataSubTab.value = hint?.part === 'sounds' ? 'sounds' : 'look'
      }
      return true
    case 'app': {
      const idx = story.project?.customApps?.findIndex((a) => a.id === descriptor.id)
      if (idx == null || idx < 0) return false
      viewMode.value = 'apps'
      selectedCustomAppIndex.value = idx
      if (hint?.appPlace) appPlace.value = hint.appPlace
      return true
    }
    case 'i18n':
      viewMode.value = 'i18n'
      selectedLocale.value = descriptor.locale
      selectedBucket.value = descriptor.bucket
      return true
    case 'seed':
      viewMode.value = 'seed'
      showSeed(descriptor.bucket, hint?.seedTalk || '')
      return true
    default:
      return false
  }
}

// Non-identity context captured alongside a history entry — see
// navigateToResource's 'game' case for why this exists (Jeu/Réactions/
// Interactions/Données-schémas-et-flags share one descriptor but need
// different sub-tab navigation).
function currentNavHint() {
  if (peopleActive.value) {
    return { contactIndex: selectedContactIndex.value, threadIndex: selectedThreadIndex.value }
  }
  if (viewMode.value === 'apps') return { viewMode: 'apps', appPlace: appPlace.value }
  if (viewMode.value === 'seed') return { seedTalk: selectedSeedTalk.value }
  if (viewMode.value === 'game') return { viewMode: 'game', part: dataSubTab.value }
  if (viewMode.value === 'reactions' && reactionsSubTab.value === 'events') {
    return { viewMode: 'events', eventIndex: selectedEventIndex.value }
  }
  if (viewMode.value === 'reactions' && reactionsSubTab.value === 'automations') {
    return { viewMode: 'automations', automationIndex: selectedAutomationIndex.value }
  }
  if (viewMode.value === 'interactions') {
    return { viewMode: 'interactions', interactionIndex: selectedInteractionIndex.value }
  }
  if (viewMode.value === 'data' && dataSubTab.value === 'schemas') {
    return { viewMode: 'schemas', schemaIndex: selectedSchemaIndex.value }
  }
  if (viewMode.value === 'data' && dataSubTab.value === 'flags') {
    return { viewMode: 'flags' }
  }
  return null
}

// ---- Menu, tabs, position (see utils/sections.js) ----
const place = computed(() => locate(viewMode.value, dataSubTab.value))
const sectionName = (section) => t(`editorNav.sections.${section.id}.name`)
const tabName = (tab) => t(`editorNav.tabs.${tab.id}`)
const headerTabs = computed(() =>
  place.value.section.tabs.map((tab) => ({ id: tab.id, label: tabName(tab) })),
)
const selectedChapterOnScreen = computed(
  () => viewMode.value === 'chapters' && !!selectedChapter.value,
)
// ---- characters and groups, one page for both (PeoplePage.vue)
const peopleActive = computed(
  () =>
    !focusPreview.value &&
    viewMode.value === 'data' &&
    ['contacts', 'threads'].includes(dataSubTab.value),
)
const selectedPerson = computed(() => {
  if (viewMode.value !== 'data') return null
  return { contacts: selectedContact, threads: selectedThread }[dataSubTab.value]?.value || null
})
function openPerson(list, index) {
  dataSubTab.value = list
  selectedContactIndex.value = list === 'contacts' ? index : null
  selectedThreadIndex.value = list === 'threads' ? index : null
}
const personName = (p) => (p.id === 'me' ? t('chapterFlow.player') : p.name || p.id)

// What is open inside the section, and the others it can be swapped for.
const itemOnScreen = computed(() => {
  if (selectedChapterOnScreen.value) return selectedChapter.value.title || selectedChapter.value.id
  if (viewMode.value === 'apps')
    return selectedCustomApp.value ? appTitle(selectedCustomApp.value) : ''
  return selectedPerson.value ? personName(selectedPerson.value) : ''
})
const appTitle = (app) => app.label || app.id
const itemSiblings = computed(() => {
  const { chapters = [], contacts = [], threads = [] } = story.project || {}
  if (selectedPerson.value) {
    return [...contacts, ...threads].map((p, i) => ({
      value: i,
      label: personName(p),
      active: p === selectedPerson.value,
    }))
  }
  if (viewMode.value === 'apps') {
    return (story.project?.customApps || []).map((app, i) => ({
      value: i,
      label: appTitle(app),
      active: i === selectedCustomAppIndex.value,
    }))
  }
  return chapters.map((c, i) => ({
    value: i,
    label: c.title || c.id,
    active: i === selectedIndex.value,
  }))
})
function pickItem(i) {
  if (viewMode.value === 'apps') {
    selectedCustomAppIndex.value = i
    return
  }
  if (!selectedPerson.value) {
    selectedIndex.value = i
    return
  }
  const people = story.project.contacts.length
  if (i < people) openPerson('contacts', i)
  else openPerson('threads', i - people)
}

// From "where is it used" to the exact place. See personUses().
const chapterFlowRef = ref(null)
async function followUse(use) {
  const index = use.index
  const [descriptor, hint] = {
    chapter: () => [{ kind: 'chapter', id: use.chapterId }],
    link: () => [{ kind: 'chapter', id: use.chapterId }],
    group: () => [{ kind: 'threads' }, { threadIndex: index }],
    seed: () => [{ kind: 'seed', bucket: use.bucket }, { seedTalk: use.talk }],
    reaction: () => [
      { kind: 'game' },
      { viewMode: use.list, eventIndex: index, automationIndex: index },
    ],
    app: () => [{ kind: 'app', id: use.appId }],
    settings: () => [{ kind: 'game' }],
  }[use.kind]()
  followLink(descriptor, hint)
  // The condition of a way out is on the map, not in the chapter.
  if (use.kind === 'link') selectedIndex.value = null
  if (use.kind !== 'chapter') return
  chapterView.value = 'flow'
  await nextTick()
  // After the diagram has found its zoom.
  setTimeout(() => chapterFlowRef.value?.reveal(use.entry), 60)
}

// A chapter as a diagram, or as the list it is still written in.
const chapterView = ref(localStorage.getItem(CHAPTER_VIEW_KEY) === 'list' ? 'list' : 'flow')
watch(chapterView, (val) => localStorage.setItem(CHAPTER_VIEW_KEY, val))
const chapterViewOptions = computed(() => [
  { value: 'flow', label: t('chapterFlow.viewFlow') },
  { value: 'list', label: t('chapterFlow.viewList') },
])
function openChapter(id) {
  const index = story.project.chapters.findIndex((c) => c.id === id)
  if (index >= 0) selectedIndex.value = index
}

function showTab(tab) {
  if (tab.viewMode === 'apps') selectedCustomAppIndex.value = null
  if (tab.dataSubTab) dataSubTab.value = tab.dataSubTab
  viewMode.value = tab.viewMode
}

// A click in the menu or on a tab is a fresh start: nothing to go back to.
function goToSection(id) {
  const section = SECTIONS.find((s) => s.id === id)
  backTarget.value = null
  focusPreview.value = false
  if (id === 'story') selectedIndex.value = null
  if (id === 'people') openPerson('contacts', null)
  showTab(section.tabs[0])
}

function goToTab(id) {
  backTarget.value = null
  focusPreview.value = false
  showTab(place.value.section.tabs.find((tab) => tab.id === id))
}

// Following a link that leaves the current page (search results) remembers
// that page, so "Back to ..." can restore it exactly.
const backTarget = ref(null)
const PLACE_REFS = {
  viewMode,
  dataSubTab,
  reactionsSubTab,
  selectedIndex,
  selectedContactIndex,
  selectedThreadIndex,
  selectedEventIndex,
  selectedInteractionIndex,
  selectedCustomAppIndex,
  selectedSchemaIndex,
  selectedAutomationIndex,
  selectedAssetFolder,
  selectedLocale,
  selectedBucket,
  selectedSeedBucket,
  selectedSeedTalk,
  appPlace,
}
function capturePlace() {
  return Object.fromEntries(Object.entries(PLACE_REFS).map(([key, r]) => [key, r.value]))
}
function placeLabel() {
  if (itemOnScreen.value) return itemOnScreen.value
  const { section, tab } = place.value
  return section.tabs.length > 1 ? tabName(tab) : sectionName(section)
}

function followLink(descriptor, hint) {
  const from = { label: placeLabel(), state: capturePlace() }
  if (!navigateToResource(descriptor, hint)) return
  const now = capturePlace()
  if (Object.keys(now).some((key) => now[key] !== from.state[key])) backTarget.value = from
}

function goBack() {
  const { state } = backTarget.value
  backTarget.value = null
  focusPreview.value = false
  // Chapters and apps may have been deleted since: an index past the end
  // simply shows the list, same as on first open.
  for (const [key, value] of Object.entries(state)) PLACE_REFS[key].value = value
}

// The object currently watched for the dirty flag/autosave.
const activeResource = computed(() => resolveResource(currentDescriptor()))

const dirty = ref(false)
const autosave = ref(localStorage.getItem(AUTOSAVE_KEY) === 'true')
watch(autosave, (val) => localStorage.setItem(AUTOSAVE_KEY, String(val)))

// Global undo/redo, shared across every resource in the project — see
// useUndoHistory.js for why this is a per-instance composable (not a
// module-level singleton) and how it uses currentDescriptor/resolveResource/
// navigateToResource to survive switching tabs instead of resetting.
const {
  canUndo,
  canRedo,
  undo,
  redo,
  notifyMutated: notifyUndoableMutation,
  resync: resyncUndoHistory,
} = useUndoHistory(currentDescriptor, resolveResource, navigateToResource, {
  commitDebounceMs: UNDO_COMMIT_DEBOUNCE_MS,
  navHint: currentNavHint,
})

// Panes are resizable (drag the splitter handles) and their ratio persists
// across sessions — "Aperçu seul" hides the chapters/timeline panes
// entirely so the phone can be judged full-size without the forms.
const focusPreview = ref(false)
const splitOuter = ref(Number(localStorage.getItem(SPLIT_OUTER_KEY)) || 20)
const splitInner = ref(Number(localStorage.getItem(SPLIT_INNER_KEY)) || 55)
watch(splitOuter, (val) => localStorage.setItem(SPLIT_OUTER_KEY, String(val)))
watch(splitInner, (val) => localStorage.setItem(SPLIT_INNER_KEY, String(val)))

let debounceTimer = null
let stopWatch = null

function watchActiveResource() {
  stopWatch?.()
  if (!activeResource.value) return
  stopWatch = watch(
    activeResource,
    () => {
      // Also runs when another resource comes on screen: nothing was edited,
      // and counting it would rewrite the file being left.
      if (!descriptorsEqual(previousDescriptor, currentDescriptor())) return
      dirty.value = true
      notifyUndoableMutation()
      if (autosave.value) {
        clearTimeout(debounceTimer)
        debounceTimer = setTimeout(save, AUTOSAVE_DEBOUNCE_MS)
      }
    },
    { deep: true },
  )
}
// Re-arm on viewMode/selectedIndex/selectedLocale/selectedBucket change, NOT
// on selectedContactIndex/selectedThreadIndex — those pick which item the
// form *displays* within the same already-watched array, so re-arming on
// them would wrongly reset `dirty` just from selecting a different row.
// selectedLocale/selectedBucket are different: like selectedIndex, they
// change WHICH object is watched (a different dict entirely per
// locale+bucket), not just which row is shown within the same object.
// selectedSeedBucket is the same case (messages vs. posts vs. ... are
// different objects) — but not selectedSeedTalk, the conversation open WITHIN
// messages/dms.
// Tracks the descriptor the watcher below is about to leave — separate
// from useUndoHistory's own internal baselineDescriptor (that one only
// updates via resyncUndoHistory(), which we call further down in this same
// handler; reading currentDescriptor() again after that point would just
// return the NEW descriptor, same as `newDescriptor` below).
let previousDescriptor = currentDescriptor()

watch(
  [
    viewMode,
    selectedIndex,
    selectedCustomAppId,
    dataSubTab,
    selectedLocale,
    selectedBucket,
    selectedSeedBucket,
  ],
  async () => {
    const newDescriptor = currentDescriptor()
    const changed = !descriptorsEqual(previousDescriptor, newDescriptor)
    // Was: `dirty.value = false` unconditionally on any resource change —
    // that cleared the "unsaved changes" dot (and disabled Save) the moment
    // you left a chapter/app/bucket via the most routine navigation in the
    // editor (e.g. "← Retour au graphe"), even though the edit had only
    // ever been pushed to the in-memory undo stack, never written to disk.
    // With autosave off (the default) that edit was then gone for good the
    // next time the project closed. Fix: flush-save the resource we're
    // LEAVING before the indicator is allowed to go quiet — save() is
    // descriptor-driven (see below) specifically so it can target the old
    // resource even though every viewMode/selection ref has already flipped
    // to the new one by the time this watcher runs. If the save fails,
    // dirty stays true and the failure Notify (already inside save())
    // tells the author why — never a silent clear.
    let flushed = true
    if (changed && dirty.value) {
      flushed = await save(previousDescriptor)
    }
    // resync() flushes whatever undo-history commit was pending on the OLD
    // resource — independent of the disk save above, it only touches the
    // in-memory undo stack, so ordering between the two doesn't matter.
    resyncUndoHistory()
    if (changed && flushed) dirty.value = false
    clearTimeout(debounceTimer)
    watchActiveResource()
    previousDescriptor = newDescriptor
  },
)
watchActiveResource()
resyncUndoHistory()

// Chapter ids are auto-generated from the title at creation time (see
// ChapterGraph.vue's createChapter) but never revisited after — this is
// what keeps them in sync on rename, fired on the title field's blur
// (not every keystroke: mid-typing collision bumps and file churn would be
// noisy and pointless). Cascades to everything the id drives: the on-disk
// chapter file + its per-locale i18n bucket (renamed together by the
// project:renameChapter handler, see project.js), every other chapter's
// `next[].to` pointing at the old id (same cleanup ChapterGraph.vue's
// confirmDelete does for deletion), and the in-memory i18n dict (so the
// bucket editor doesn't show the chapter's existing translations as
// orphaned under the old key).
//
// save() awaits this: clicking "← Retour au graphe" straight from the title
// field blurs it, so a flush-save can start while the rename is still moving
// the file. Writing then would recreate the old file next to the new one.
let pendingRename = null

function renameChapterIfNeeded() {
  const run = (pendingRename || Promise.resolve()).then(doRenameChapter)
  pendingRename = run
  return run.finally(() => {
    if (pendingRename === run) pendingRename = null
  })
}

async function doRenameChapter() {
  const chapter = selectedChapter.value
  if (!chapter) return
  const title = chapter.title.trim()
  if (!title) return
  const newId = generateChapterId(title, story.project.chapters, chapter.id)
  if (newId === chapter.id) return

  const oldId = chapter.id
  const oldSourceFile = chapter.__sourceFile
  clearTimeout(debounceTimer)
  // Same resource under a new id. The re-arm watcher above doesn't run on a
  // rename, so its descriptor has to follow by hand: left stale, leaving the
  // chapter would resolve to nothing and silently skip saving later edits.
  const setId = (id) => {
    const from = chapter.id
    chapter.id = id
    if (previousDescriptor?.kind === 'chapter' && previousDescriptor.id === from) {
      previousDescriptor = { kind: 'chapter', id }
    }
  }
  setId(newId)
  const source = serializeChapter(chapter)
  let renamed = false
  try {
    const result = await window.storieAPI.renameChapter({
      rootPath: story.project.rootPath,
      oldId,
      newId,
      oldSourceFile,
      source,
    })
    chapter.__sourceFile = result.sourceFile
    renamed = true

    const affected = story.project.chapters.filter(
      (c) => c !== chapter && (c.next || []).some((link) => link.to === oldId),
    )
    for (const other of affected) {
      other.next = other.next.map((link) => (link.to === oldId ? { ...link, to: newId } : link))
      await window.storieAPI.saveChapter({
        rootPath: story.project.rootPath,
        sourceFile: other.__sourceFile,
        source: serializeChapter(other),
      })
    }

    for (const locale of Object.keys(story.project.i18n || {})) {
      const bucket = story.project.i18n[locale][oldId]
      if (bucket) {
        story.project.i18n[locale][newId] = bucket
        delete story.project.i18n[locale][oldId]
      }
    }
    if (selectedBucket.value === oldId) selectedBucket.value = newId

    // The game's boot chapter (see GameSettingsDialog.vue's entry-chapter picker) is
    // stored by id too — silently going stale here would drop the player
    // into the wrong chapter (or, if the id it's still pointing at now
    // collides with nothing, fail validateProject's entryChapterId check).
    if (story.project.manifest?.entryChapterId === oldId) {
      story.project.manifest.entryChapterId = newId
      await window.storieAPI.saveManifest({
        rootPath: story.project.rootPath,
        manifest: JSON.parse(JSON.stringify(story.project.manifest)),
      })
    }

    Notify.create({ type: 'positive', message: t('editorPage.chapterRenamed') })
  } catch (err) {
    // Once the file has moved, going back to the old id would point at a
    // file that no longer exists.
    if (!renamed) setId(oldId)
    Notify.create({ type: 'negative', message: err.message || String(err) })
  } finally {
    await nextTick()
    if (selectedChapter.value === chapter) {
      resyncUndoHistory()
      // Only what was sent with the rename is on disk: an edit typed while
      // it was running, or a failed rename, still needs saving.
      if (renamed && serializeChapter(chapter) === source) dirty.value = false
    }
  }
}

// Descriptor-driven (defaults to whatever's currently active, e.g. the
// Save button's plain `@click="save"`) rather than reading viewMode/
// selectedX refs directly — so it can also be called with a DIFFERENT,
// already-left-behind descriptor (see the re-arm watch above) at a point
// where those refs have already flipped to the new resource.
// resolveResource() (same lookup useUndoHistory.js uses) gives every branch
// below the live object by descriptor identity instead of "whatever's
// currently selected", which is what makes saving the outgoing resource
// possible. Returns true on success, false on a caught error — callers that
// use the result to decide whether it's safe to clear `dirty` must never
// clear it on a false return, or the failure becomes silent.
async function save(descriptor = currentDescriptor()) {
  if (!descriptor) return true
  try {
    if (descriptor.kind === 'chapter') {
      // Resolved before waiting: a rename that fails puts the old id back.
      const chapter = resolveResource(descriptor)
      if (!chapter) return true
      if (pendingRename) await pendingRename
      await window.storieAPI.saveChapter({
        rootPath: story.project.rootPath,
        sourceFile: chapter.__sourceFile,
        source: serializeChapter(chapter),
      })
    } else if (descriptor.kind === 'contacts') {
      await window.storieAPI.saveContacts({
        rootPath: story.project.rootPath,
        source: serializeContacts(story.project.contacts),
      })
    } else if (descriptor.kind === 'threads') {
      await window.storieAPI.saveThreads({
        rootPath: story.project.rootPath,
        source: serializeThreads(story.project.threads),
      })
    } else if (descriptor.kind === 'game') {
      await window.storieAPI.saveGame({
        rootPath: story.project.rootPath,
        source: serializeGame(story.project.gameConfig),
      })
    } else if (descriptor.kind === 'app') {
      const app = resolveResource(descriptor)
      if (!app) return true
      const { __sourceFile, ...data } = app
      await window.storieAPI.saveCustomApp({
        rootPath: story.project.rootPath,
        sourceFile: __sourceFile,
        // Unlike chapters/events/etc (sent as a serialized JS source
        // string, see serializeChapter.js), custom apps are sent as plain
        // JSON — but `app` is a live Pinia-reactive object (it's an item of
        // story.project.customApps), and `{ ...app }` only shallow-copies:
        // nested screens/blocks/card-children are still reactive Proxies a
        // few levels down, which Electron's IPC structured-clone rejects
        // ("An object could not be cloned"). Round-tripping through
        // JSON strips every Proxy, same defensive trick project.js's own
        // loadProjectFromDisk uses on the way back.
        data: JSON.parse(JSON.stringify(data)),
      })
    } else if (descriptor.kind === 'i18n') {
      await window.storieAPI.saveI18nBucket({
        rootPath: story.project.rootPath,
        locale: descriptor.locale,
        bucket: descriptor.bucket,
        source: serializeI18nBucket(resolveResource(descriptor) || {}),
      })
    } else if (descriptor.kind === 'seed') {
      await window.storieAPI.saveSeedBucket({
        rootPath: story.project.rootPath,
        bucket: descriptor.bucket,
        source: serializeSeedBucket(resolveResource(descriptor)),
      })
    }
    if (descriptorsEqual(descriptor, currentDescriptor())) dirty.value = false
    Notify.create({ type: 'positive', message: t('editorPage.saved') })
    return true
  } catch (err) {
    Notify.create({ type: 'negative', message: err.message || String(err) })
    return false
  }
}

function restartPreview() {
  // loadProject() alone only refreshes the story data (picks up in-memory
  // edits) — it never touches phone.rebootCount, which is the ONLY thing
  // PhoneShell watches to actually replay the boot animation (see
  // phone.js's requestReboot(), otherwise only called from the Settings
  // app's "reset phone"). Without this, the button silently did nothing
  // visible: same screen, same lock state, just fresher data underneath.
  story.loadProject(story.project)
  phone.requestReboot()
}

function previewFrom(chapterId) {
  // Always fired from a graph node (see ChapterGraph.vue/ChapterGraphNode.vue
  // — no chapter selected at that moment), so the Teleport target below
  // would otherwise resolve to '#phone-slot-docked', which sits in the
  // splitter that the full-bleed graph overlay covers (see graphActive) —
  // the phone would run (sounds, flags...) completely out of sight.
  // Focus mode is always visible and takes the overlay down with it
  // (graphActive depends on !focusPreview), so this is the one Teleport
  // target guaranteed to actually show something right after this call.
  focusPreview.value = true

  // A brand-new save has no playerName yet, so PhoneShell would show the
  // first-boot Setup Wizard instead of the phone — story.startChapter()
  // below doesn't wait for that, it starts advancing (and playing sounds)
  // immediately regardless of what's on screen, which is exactly the "I
  // hear it but see nothing, stuck at the wizard" bug. Auto-fill it with
  // throwaway preview defaults instead of forcing a manual click-through
  // every time: OS locale if it's one of the project's, else the engine
  // default; a fixed placeholder name; the wizard's own first color swatch
  // (SetupWizard.vue's `colorChoices[0]`). phone.requestReboot() replays
  // the boot animation, which is what actually re-evaluates playerName and
  // routes to 'ready' instead of 'setup' (see PhoneShell.vue's onBootDone).
  if (!story.playerName) {
    const osLocale = story.availableLocales.some((l) => l.code === navigator.language)
      ? navigator.language
      : DEFAULT_LOCALE
    story.setLocale(osLocale)
    story.setPlayerName('DemoName')
    story.setPlayerColor('#9c27b0')
    phone.requestReboot()
  }

  if (!story.started) story.seedInitialContent()
  story.startChapter(chapterId)
}

// Jumps the (already-visible, docked) phone preview straight to the custom
// app currently being built in the Apps tab — same "no playerName yet"
// bootstrap as previewFrom() above, but skips the lock screen too (unlike a
// chapter preview, there's no narrative reason to see the lock screen
// first, the author wants to look at the app itself). Reused live: since
// CustomAppRenderer.vue reads story.project.customApps reactively, every
// block edit shows up on the preview immediately, no extra wiring needed
// beyond having the right app open.
//
// ALWAYS resets via story.loadProject() first (same mechanism the topbar's
// "Relancer l'aperçu" button uses, see restartPreview() above) — not just
// when playerName is empty. story.startIfNeeded()'s own `if (this.started)
// return` guard otherwise makes this a no-op once a session has started
// once, which used to mean entity-schema seed instances (or anything else
// re-derived at start) added mid-session never showed up in the Apps tab
// without a manual full restart first — confirmed by a real user hitting
// exactly this. playerName/locale/color are preserved across the reset
// (defaulted only the first time) so the identity shown doesn't churn on
// every app switch.
// "Test as player" mode (pilier 07) — a per-open-app-session toggle, reset
// whenever `selectedCustomApp` changes (see the watch just below) so it
// never silently carries fake data into a DIFFERENT app. Turning it OFF
// just calls previewCustomApp() again — the exact same clean reset
// "Relancer l'aperçu" already does — rather than tracking/undoing exactly
// what was injected.
// `sample`: with made-up records and lists, for an app whose story has not
// filled them yet.
async function tryApp(screenId, sample) {
  const app = selectedCustomApp.value
  // Closed first: open already, it would stay on the screen it is on.
  phone.goHome()
  await nextTick()
  previewCustomApp(app.id, { screenId, reboot: false })
  if (sample) {
    const { entities, flagCollections } = generateTestData(
      app,
      story.project?.gameConfig,
      story.project?.contacts,
    )
    Object.assign(story.entities, entities)
    Object.assign(story.flagCollections, flagCollections)
  }
  focusPreview.value = true
}

function previewCustomApp(appId, { screenId = null, reboot = true } = {}) {
  const prevName = story.playerName
  const prevLocale = story.locale
  const prevColor = story.playerColor
  story.loadProject(story.project)
  story.setLocale(
    prevLocale ||
      (story.availableLocales.some((l) => l.code === navigator.language)
        ? navigator.language
        : DEFAULT_LOCALE),
  )
  story.setPlayerName(prevName || 'DemoName')
  story.setPlayerColor(prevColor || '#9c27b0')
  // Seeds only, no chapter: with a playerName already set, the reboot below
  // lands on 'ready' without ever calling startIfNeeded(), which left entity
  // seeds (and every block reading them) empty in this preview.
  story.seedInitialContent()
  if (reboot) phone.requestReboot()
  phone.unlock()
  phone.openApp(appId, { screenId })
}

// Auto-follows the Apps tab's own selection — switching into "apps" or
// picking a different app in the list re-triggers this (selectedCustomApp
// only changes reference on those two occasions, not on every block edit,
// since edits mutate the same object in place).
watch(
  () => (viewMode.value === 'apps' ? selectedCustomApp.value : null),
  (app) => {
    if (app) {
      previewCustomApp(app.id)
    }
  },
)

// `story.entities` (what a `schedule`/`ledger`/`list source:'entity'` block
// actually reads) is a SNAPSHOT taken from each schema's `seed` the moment
// previewCustomApp() last ran — editing a seed instance's fields afterward
// (e.g. adding a schedule slot in the Données > Schémas tab, still with the
// same app open) mutates the schema's `seed` template but not that already-
// materialized snapshot, so the preview silently keeps showing stale data
// until something forces a fresh loadProject() — confirmed by a real user
// whose schedule slot never highlighted until they used "Relancer l'aperçu".
//
// The source is a JSON STRING, not the live `entitySchemas` array with
// `deep: true` — a deep watch on that array recurses into itself here:
// previewCustomApp() calls story.loadProject(story.project), which does
// `Object.assign(this, defaultState())` (defaultState().project is `null`)
// immediately followed by `this.project = projectData` — two writes to
// story.project in the same tick, which a deep watcher rooted at
// `story.project?.gameConfig?.entitySchemas` sees as its own dependency
// changing and re-fires on, calling previewCustomApp() again, forever
// ("Maximum recursive updates exceeded", hit by a real user). A string
// snapshot only changes when the actual seed CONTENT changes — loadProject()
// doesn't touch schema.seed itself, so re-running it can't perturb this
// string, and the watcher can't retrigger itself.
watch(
  () =>
    viewMode.value === 'apps'
      ? JSON.stringify(story.project?.gameConfig?.entitySchemas?.map((s) => s.seed) || null)
      : null,
  (signature) => {
    if (signature && selectedCustomApp.value) previewCustomApp(selectedCustomApp.value.id)
  },
)

function onKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault()
    save()
    return
  }
  // Global takeover, same as Ctrl+S above (unconditional, regardless of
  // focused element) — undo/redo operate on the whole activeResource, not
  // a single field's native text-input undo.
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
    return
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
    e.preventDefault()
    redo()
    return
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    globalSearchDialogRef.value?.open()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

function closeProject() {
  // dirty tracks the currently-active resource only (see the re-arm watch
  // above, which already flushes any resource left BEHIND) — so by the
  // time this runs, dirty=true can only mean the resource on screen right
  // now has edits neither saved nor yet auto-saved. Previously this wiped
  // story.project unconditionally, discarding that in-memory edit with no
  // warning at all.
  if (dirty.value) {
    Dialog.create({
      title: t('editorPage.unsavedCloseTitle'),
      message: t('editorPage.unsavedCloseMessage'),
      cancel: true,
      persistent: true,
      color: 'negative',
    }).onOk(doCloseProject)
    return
  }
  doCloseProject()
}

function doCloseProject() {
  localStorage.removeItem(LAST_PROJECT_KEY)
  story.loadProject(null)
  router.push({ name: 'open-project' })
}

// Last-resort net for closing the window/tab itself (not caught by
// closeProject() above, which only guards the in-app "switch project"
// action) — native browser/Electron confirm, so no i18n string involved.
function onBeforeUnload(e) {
  if (!dirty.value) return
  e.preventDefault()
  e.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

// Shared by the "Valider le projet" button and the pre-build check below —
// runs the pure scanner (validateProject.js) plus the asset-existence IPC
// round trip (renderer has no fs access) and folds missing assets into
// `errors`, same shape either caller needs.
async function computeValidation() {
  const { errors, warnings } = validateProject(story.project)
  const assetRefs = collectAssetPaths(story.project)
  const missing = await window.storieAPI.checkAssets({
    rootPath: story.project.rootPath,
    assetsRoot: story.project.assetsRoot,
    paths: assetRefs.map((a) => a.path),
  })
  for (const missingPath of missing) {
    const ref = assetRefs.find((a) => a.path === missingPath)
    errors.push(
      t('editorPage.missingAssetError', { path: missingPath, labels: ref.labels.join(', ') }),
    )
  }
  return { errors, warnings }
}

function showValidationDialog(errors, warnings) {
  if (!errors.length && !warnings.length) {
    Dialog.create({
      title: t('editorPage.validationTitle'),
      message: t('editorPage.validationNone'),
      ok: true,
      color: 'primary',
    })
    return
  }
  const parts = []
  if (errors.length)
    parts.push(
      `${t('editorPage.validationErrorsHeader', { n: errors.length })}\n${errors.join('\n')}`,
    )
  if (warnings.length)
    parts.push(
      `${t('editorPage.validationWarningsHeader', { n: warnings.length })}\n${warnings.join('\n')}`,
    )
  Dialog.create({
    title: t('editorPage.validationTitle'),
    message: parts.join('\n\n'),
    ok: true,
    color: 'primary',
  })
}

const validating = ref(false)
async function runValidation() {
  validating.value = true
  try {
    const { errors, warnings } = await computeValidation()
    showValidationDialog(errors, warnings)
  } catch (err) {
    Notify.create({ type: 'negative', message: err.message || String(err) })
  } finally {
    validating.value = false
  }
}

// The Build button's only job now is the pre-flight project validation
// (asset refs, chapter graph, etc. — story-store-coupled logic that lives
// here, not in BuildStepper.vue, so that component stays focused on
// version/distribution/toolchain/progress). BuildStepper.vue owns
// everything from the version step onward.
const openingBuildStepper = ref(false)
async function openBuildStepper() {
  openingBuildStepper.value = true
  try {
    const { errors, warnings } = await computeValidation()
    if (errors.length) {
      showValidationDialog(errors, warnings)
      Notify.create({ type: 'negative', message: t('editorPage.buildCancelled') })
      return
    }
    if (warnings.length) {
      const proceed = await new Promise((resolve) => {
        Dialog.create({
          title: t('editorPage.warningsDialogTitle'),
          message: t('editorPage.warningsDialogMessage', {
            n: warnings.length,
            list: warnings.join('\n'),
          }),
          cancel: true,
          persistent: true,
          color: 'primary',
        })
          .onOk(() => resolve(true))
          .onCancel(() => resolve(false))
      })
      if (!proceed) return
    }
    buildStepperRef.value?.open()
  } finally {
    openingBuildStepper.value = false
  }
}
</script>

<style scoped>
.editor-page {
  height: 100vh;
  display: flex;
  background: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-ui);
}

/* Everything to the right of the menu: header, then the page itself. */
.workspace {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.editor-empty {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.dirty-dot {
  flex-shrink: 0;
  color: var(--color-warning);
  font-size: var(--text-sm);
}

.header-btn {
  flex-shrink: 0;
  padding: 0 var(--space-3);
}

.header-btn :deep(.on-left) {
  margin-right: var(--space-2);
}

.btn-ghost {
  color: var(--color-text-muted);
}

.panes {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
}

.phone-page {
  padding: 32px 40px 60px;
  overflow-y: auto;
  font-size: 15px;
}

.people-fullscreen,
.graph-fullscreen,
.chapter-page-fullscreen {
  position: absolute;
  inset: 0;
  z-index: 5;
  background: var(--color-bg);
}

.pane-fade-enter-active,
.pane-fade-leave-active {
  transition: opacity var(--transition-base);
}

.pane-fade-enter-from,
.pane-fade-leave-to {
  opacity: 0;
}

.full-splitter {
  height: 100%;
  width: 100%;
}

.pane {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
}

.chapters-pane {
  border-right: 1px solid var(--color-border);
  background: var(--color-bg);
}

.timeline-pane {
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

/* Données tab (Flags/Schémas/Contacts/Groupes merged into one topbar slot) —
   the list pane gets its own small nested tab strip instead of a 4th level
   of topbar tabs; the form pane just switches on `dataSubTab` directly (see
   template), no CSS of its own needed there. */
.data-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 0;
}

.data-subtabs {
  padding: 0 var(--space-2);
  flex-shrink: 0;
}

.data-subpanel {
  flex: 1;
  overflow-y: auto;
}

.panel {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-3);
}

.chapter-header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.chapter-title {
  flex: 1;
  min-width: 0;
}

/* The diagram scrolls by itself, edge to edge. */
.flow-pane {
  gap: 0;
  padding: 0;
  overflow: hidden;
}

.flow-pane .chapter-header {
  border-width: 0 0 1px;
  border-radius: 0;
}

.chapter-flow-slot {
  flex: 1;
}

.section-label {
  display: flex;
  align-items: center;
  font-size: var(--text-xs);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
  margin-bottom: var(--space-2);
}

/* Fills the whole pane and centers content vertically — before this, an
   empty selection (no locale/contact/thread/app picked yet) left its
   message pinned to the top of a mostly-blank tall panel (confirmed on
   screen, docs/ui-ux-guidelines.md §7 backlog item), which reads as "not
   finished" rather than "nothing selected yet". Shared by all 4 usages
   above (i18n/contacts/threads/apps) — one fix benefits every one of them. */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 60vh;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  padding: var(--space-6);
  text-align: center;
}
.empty-state .q-icon {
  opacity: 0.5;
}

.preview-pane {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background: var(--color-bg);
}

/* The phone sizes itself on the window (see PhoneShell.vue), which is right in
   the game but not here, next to a menu and under a header: inside the editor
   it fits the room its slot really has. */
.phone-slot {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  container-type: size;
}

.phone-slot :deep(.phone-frame.large) {
  width: min(100cqw - 8px, 600px, (100cqh - 8px) / 2);
  height: min(100cqh - 8px, 1200px, (100cqw - 8px) * 2);
}

.preview-pane.focus-mode {
  position: relative;
  width: 100%;
  padding: var(--space-8);
}

.preview-exit-hint {
  position: absolute;
  top: var(--space-3);
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  display: flex;
  align-items: center;
  gap: var(--space-1);
  border: none;
  border-radius: var(--radius-md);
  padding: var(--space-1) var(--space-3);
  background: var(--color-surface);
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
  cursor: pointer;
  transition: color var(--transition-fast);
}

.preview-exit-hint:hover {
  color: var(--color-text);
}

.flags-dialog-card {
  min-width: 480px;
  max-width: 90vw;
  background: var(--color-surface);
  color: var(--color-text);
}

.flags-dialog-body {
  max-height: 70vh;
}
</style>
