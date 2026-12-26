<template>
  <div
    class="w-[min(100vw,1920px)] ml-[calc(50%-min(50vw,960px))] px-6 h-full flex flex-col gap-4 min-h-0"
  >
    <!-- The calendar's toolbar: a row on the page, on its own background like the grid under
         it, no longer a band of the header's gray (docs/decisions/0035). The negative margin
         takes back half the padding AppLayout puts above every page, so the row is as far
         under the header as the grid is under the row.

         Two groups at the row's two ends: what changes the grid at the left, and what opens
         a dialog at the right. All six fit one row from a 1366 px window up
         (docs/decisions/0031). The right group is one item of the row, so if the row ever
         wraps it moves to the next line whole rather than one button at a time, and its
         auto margin keeps it at the right. -->
    <header class="-mt-4">
      <div class="flex items-center gap-3 flex-wrap">
        <!-- Everything that changes what the grid shows, or in what order. Only the search
             box is always out: sort and filter each sit behind a button that says, in
             words, what it is set to, since a filter you can't see is otherwise a filter
             you can't tell is on. -->
        <div class="flex items-center gap-2 flex-wrap">
          <SearchField
            id="personSearch"
            v-model="searchQuery"
            class="toolbar-control w-66"
            label="Search people"
            placeholder="Search by name…"
            :tooltip="toolbarNarrow"
            @shortcut="closePopovers"
          />

          <!-- data-perf: the hooks tools/perf/harness.mjs finds these controls by, which
               stay put when a tooltip or a label is reworded.

               Both are as wide as the search box, one width for the three
               (docs/decisions/0029), which leaves room for the right group beside them from a
               1366 px window up (docs/decisions/0031). Each carries an icon before its label,
               which leaves Sort's longest option cut in either face (docs/decisions/0034),
               and Filter is with a hundred regions, so each says it all in its tooltip. Every
               other label fits in Source Sans 3. The width is still fixed, so the web font's
               arrival moves nothing after them (UI-13). -->
          <PopoverButton
            ref="sortPopover"
            class="toolbar-control w-66"
            :label="`Sort: ${sortLabel}`"
            :marked="sortMode !== DEFAULT_SORT"
            :data-tooltip="`Sort: ${sortLabel}`"
            data-perf="sort"
            :min-width="230"
          >
            <template #icon>
              <svg
                class="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />
              </svg>
            </template>
            <button
              v-for="option in SORT_OPTIONS"
              :key="option.value"
              type="button"
              :data-perf="`sort-${option.value}`"
              class="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-left text-ink hover:bg-surface"
              :class="sortMode === option.value ? 'font-semibold' : undefined"
              @click="selectSort(option.value)"
            >
              <span class="w-3 shrink-0 text-ink">{{ sortMode === option.value ? "✓" : "" }}</span>
              {{ option.label }}
            </button>
          </PopoverButton>

          <PopoverButton
            ref="regionPopover"
            class="toolbar-control w-66"
            :label="filterLabel"
            :marked="filterLabel !== 'Filter'"
            :data-tooltip="toolbarNarrow || filterLabel !== 'Filter' ? filterLabel : undefined"
            data-perf="filter"
            :min-width="260"
          >
            <template #icon>
              <svg
                class="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
              </svg>
            </template>
            <p class="px-3 pt-2 pb-1 text-xs font-semibold text-secondary">Region</p>
            <!-- The list itself, not RegionFilterSelect: its own dropdown inside this panel
                 would be a floating panel opening out of a floating panel. -->
            <RegionCheckboxList v-model="regionFilter" :groups="regionGroups" />
            <!-- One tag at a time, picked as Sort's options are, under the regions, which are
                 picked several at a time (docs/decisions/0050). Shown once some tag exists. -->
            <div v-if="tags.length > 0" class="border-t border-border mt-1" data-perf="tag-section">
              <p class="px-3 pt-2 pb-1 text-xs font-semibold text-secondary">Tag</p>
              <button
                v-for="option in tagOptions"
                :key="option.id ?? 'everyone'"
                type="button"
                data-perf="tag-option"
                class="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-left text-ink hover:bg-surface"
                :class="activeTagId === option.id ? 'font-semibold' : undefined"
                @click="selectTag(option.id)"
              >
                <span class="w-3 shrink-0 text-ink">{{
                  activeTagId === option.id ? "✓" : ""
                }}</span>
                <span class="truncate">{{ option.name }}</span>
              </button>
            </div>
          </PopoverButton>
        </div>

        <div class="ml-auto flex items-center gap-2">
          <!-- Fixed, like Sort and Filter: as wide as its label needs in Source Sans 3 and in
               DejaVu Sans, bold, with its padding, so the web font's arrival changes no
               width in the row (UI-13). -->
          <button type="button" class="btn btn-default w-26" @click="showWhosOffModal = true">
            Off today
          </button>

          <!-- Wrapper carries the tooltip: a disabled button fires no pointer events, so the
               explanation of why it's disabled would never be readable on the button itself. -->
          <span
            class="inline-flex"
            :data-tooltip="!personStore.person ? 'Set up your profile first!' : undefined"
          >
            <button
              type="button"
              class="btn w-42"
              :disabled="!personStore.person"
              @click="openAddAbsence()"
            >
              + Add absence
            </button>
          </span>
          <!-- Wrapper carries the tooltip: a disabled button fires no pointer events, so the
               explanation of why it's disabled would never be readable on the button itself. -->
          <span
            class="inline-flex"
            :data-tooltip="!personStore.person ? 'Set up your profile first!' : undefined"
          >
            <button
              type="button"
              class="btn w-42"
              :disabled="!personStore.person"
              @click="openAddBankHoliday()"
            >
              + Add bank holiday
            </button>
          </span>
        </div>
      </div>
    </header>

    <p v-if="emptyMessage" class="text-sm text-secondary">{{ emptyMessage }}</p>

    <CalendarGrid
      ref="calendarGridRef"
      :people="filteredPeople"
      :order="visibleOrder"
      :absences="absences"
      :holidays="holidays"
      :period="period"
      :loading="loading"
      :reorderable="searchScores === null"
      :tag-name="activeTag?.name ?? null"
      @add-absence="openAddAbsence"
      @edit-absence="openEditAbsence"
      @edit-holiday="openEditHoliday"
      @add-holiday="openAddBankHoliday"
      @reorder="handleReorder"
      @change-period="followScroll"
      @rest="retryAtRest"
      @view-year="(year) => (viewYear = year)"
    />

    <div class="flex items-center justify-between flex-wrap gap-3">
      <div class="flex items-center gap-4 text-xs text-secondary flex-wrap">
        <div class="flex items-center gap-1.5">
          <span
            class="inline-flex shrink-0 items-center justify-center w-4 h-4 rounded-control bg-background ring-2 ring-inset ring-today"
          />
          <span>Today</span>
        </div>
        <div class="flex items-center gap-1.5">
          <span
            class="inline-flex shrink-0 items-center justify-center w-4 h-4 rounded-control bg-holiday border border-border-strong"
          />
          <span>Bank holiday</span>
        </div>
        <!-- PartOfDay is the one type that is part of a day, so its swatch is the only
             hatched one (docs/decisions/0033). -->
        <div v-for="type in ABSENCE_TYPES" :key="type" class="flex items-center gap-1.5">
          <span
            class="inline-flex shrink-0 w-4 h-4 rounded-control"
            :class="[ABSENCE_FILL_CLASS[type], type === 'PartOfDay' ? 'absence-hatch' : undefined]"
          />
          <span>{{ ABSENCE_TYPE_LABEL[type] }}</span>
        </div>
      </div>

      <!-- One fixed width for the pair, wide enough for either label in either face, so
           neither moves the other when the web font arrives (docs/decisions/0035). Find date
           before them, where to go rather than what to filter (docs/decisions/0042), a fixed
           width too. -->
      <div class="flex items-center gap-2">
        <FindDateField
          id="findDate"
          ref="findDateRef"
          class="w-80"
          :year-in-view="viewYear"
          @find="findDate"
          @today="findToday"
          @shortcut="closePopovers"
        />
        <!-- Wrapper carries the tooltip, as the Add buttons' do: a disabled button fires no
             pointer events. -->
        <span
          class="inline-flex"
          :data-tooltip="!personStore.person ? 'Set up your profile first!' : undefined"
        >
          <button type="button" class="btn w-30" :disabled="!personStore.person" @click="findMe">
            Find me
          </button>
        </span>
        <button type="button" class="btn w-30" @click="findToday">Find today</button>
      </div>
    </div>

    <AddAbsenceModal
      v-if="showAbsenceModal"
      :initial-date="prefillDate"
      :day-absences="dayAbsences"
      @close="showAbsenceModal = false"
      @saved="handleAbsenceSaved"
      @deleted="handleAbsenceDeleted"
    />
    <AddBankHolidayModal
      v-if="showHolidayModal"
      :holiday="editingHoliday"
      :initial-date="prefillHolidayDate"
      @close="showHolidayModal = false"
      @saved="handleHolidaySaved"
      @deleted="handleHolidayDeleted"
    />
    <WhosOffTodayModal
      v-if="showWhosOffModal"
      :people="peopleInFilters"
      :filter="filterSummary"
      @close="showWhosOffModal = false"
    />
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";

import { getAbsences } from "@/api/absences";
import { getCatalogHolidays } from "@/api/bankHolidays";
import AddAbsenceModal from "@/components/AddAbsenceModal.vue";
import AddBankHolidayModal from "@/components/AddBankHolidayModal.vue";
import CalendarGrid from "@/components/CalendarGrid.vue";
import FindDateField from "@/components/FindDateField.vue";
import PopoverButton from "@/components/PopoverButton.vue";
import RegionCheckboxList from "@/components/RegionCheckboxList.vue";
import SearchField from "@/components/SearchField.vue";
import WhosOffTodayModal from "@/components/WhosOffTodayModal.vue";
import { useStaleGuard } from "@/composables/useStaleGuard";
import { useToday } from "@/composables/useToday";
import { clearCacheGroup, readCache, writeCache } from "@/lib/browserCache";
import { today } from "@/lib/dates";
import type { FoundDate } from "@/lib/findDate";
import { fuzzyScore, normalizeForSearch } from "@/lib/fuzzy";
import {
  type Period,
  type PeriodPlace,
  type Quarter,
  periodAround,
  quartersKept,
  quartersOf,
  requestRanges,
} from "@/lib/period";
import {
  type KnownQuarters,
  type QuarterData,
  confirmQuarters,
  dropAbsence,
  dropHoliday,
  mergeQuarters,
  putAbsence,
  putHoliday,
} from "@/lib/quarterData";
import { groupRegions } from "@/lib/regionGroups";
import { useConfigStore } from "@/stores/config";
import { usePeopleStore } from "@/stores/people";
import { usePersonStore } from "@/stores/person";
import {
  ABSENCE_FILL_CLASS,
  ABSENCE_TYPES,
  ABSENCE_TYPE_LABEL,
  type AbsenceDto,
} from "@/types/absence";
import type { BankHolidayDto } from "@/types/bankHoliday";
import type { PersonDto } from "@/types/person";

type SortMode = "name" | "mine" | "absentToday" | "region" | "custom";

// A list rather than <option>s now that the sort control lives in a popover. Order here is
// the order the panel shows them in.
const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "mine", label: "Me first, then name" },
  { value: "name", label: "Name" },
  { value: "absentToday", label: "Off today first, then name" },
  { value: "region", label: "Region, then name" },
  { value: "custom", label: "Custom order" },
];

const { people, regionLabels, tags } = storeToRefs(usePeopleStore());
const personStore = usePersonStore();
const configStore = useConfigStore();

// The filter offers exactly where the team is, which the API sends alongside the people it
// is filtering. Deriving it rather than reading a configured list is what lets someone
// joining a new region show up here without a redeploy.
const regionGroups = computed(() => groupRegions(regionLabels.value));

// Today as the page shows it, moving at midnight (UI-29): what the "Off today first" sort
// ranks by. The period does not follow it: it is the one opened, around the day it was opened.
const todayIso = useToday();
// The period around today on every visit, whatever was shown last (docs/decisions/0039),
// which then follows the scroll (followScroll).
const period = ref<Period>(periodAround(todayIso.value));
// Only when it is another: a new object for the same days would reload them for nothing.
// The grid is told first where its view goes, so it renders the new period once, already
// there (docs/decisions/0040); for the same period only the view moves.
function setPeriod(next: Period, place: PeriodPlace = "keep") {
  const grid = calendarGridRef.value;
  if (next.from === period.value.from && next.to === period.value.to) {
    if (place !== "keep") grid?.scrollToDay(place);
    return;
  }
  grid?.placeNextPeriod(place);
  period.value = next;
}
// Whether the next load keeps what is known of the quarters outside its period, those within
// a year of it (lib/period.ts, quartersKept): set for a period that grew or shifted, so
// scrolling back to a quarter it dropped reads nothing new while it is known
// (docs/decisions/0045, docs/decisions/0047). A period started again, by a visit or a find,
// forgets them, as a save does, which patches only the period's quarters.
let keepOtherQuarters = false;

// The period the grid's view needs as it nears an end (UI-30), drawn with the days in view
// where they are.
function followScroll(next: Period) {
  keepOtherQuarters = true;
  setPeriod(next);
}
// The year of the day at the center of the grid's view, which the grid reports as it
// scrolls: the year of a month Find date is given without one (UI-25).
const viewYear = ref(Number(todayIso.value.slice(0, 4)));
// shallowRef: both are only ever replaced wholesale, never mutated in place, and a deep ref
// would wrap a period of absence objects in reactive proxies - memory spent on tracking
// nothing, plus proxy overhead in every computed that iterates them.
const absences = shallowRef<AbsenceDto[]>([]);
const holidays = shallowRef<BankHolidayDto[]>([]);
const loading = ref(false);
const calendarGridRef = ref<InstanceType<typeof CalendarGrid> | null>(null);
const findDateRef = ref<InstanceType<typeof FindDateField> | null>(null);
const showAbsenceModal = ref(false);
const showHolidayModal = ref(false);
const showWhosOffModal = ref(false);
const prefillDate = ref<string | null>(null);
const prefillHolidayDate = ref<string | null>(null);
const dayAbsences = ref<AbsenceDto[]>([]);
const editingHoliday = ref<BankHolidayDto | null>(null);

// Also what a shrunk Sort button marks a departure from (docs/decisions/0035).
const DEFAULT_SORT: SortMode = "mine";
const sortMode = ref<SortMode>(readCache<SortMode>("teamSortMode") ?? DEFAULT_SORT);
// Array now, not a single code: coerced defensively since an older cached value here
// (from before multi-select) was a plain string, not an array.
const cachedRegionFilter = readCache<string[]>("teamRegionFilter");
const regionFilter = ref<string[]>(Array.isArray(cachedRegionFilter) ? cachedRegionFilter : []);
const customOrder = ref<number[]>(readCache<number[]>("teamCustomOrder") ?? []);
// The chosen tag's id, not its name, so a rename keeps it (UI-31). An id no tag has any
// more, or a value of another shape, is no tag: Everyone.
const cachedTagFilter = readCache<number>("teamTagFilter");
const tagFilter = ref<number | null>(Number.isInteger(cachedTagFilter) ? cachedTagFilter : null);
// Not cached across reloads, unlike the sort mode and region filter: a half-typed name is
// about what you're doing right now, not how you like the grid set up. Read directly by
// the grid's filtering: CalendarGrid only renders the rows in view, so a keystroke's
// update is a handful of rows and lands within the same frame as the typed character.
const searchQuery = ref("");

watch(sortMode, (mode) => writeCache("teamSortMode", mode));
watch(regionFilter, (regions) => writeCache("teamRegionFilter", regions));
watch(tagFilter, (tag) => writeCache("teamTagFilter", tag));

function openAddAbsence(date: string | null = null) {
  dayAbsences.value = [];
  prefillDate.value = date;
  showAbsenceModal.value = true;
}

function openEditAbsence(absences: AbsenceDto[], date: string) {
  dayAbsences.value = absences;
  // Kept, unlike before: it's what "add another for this day" inside the
  // modal's list view falls back to when it opens a fresh add form.
  prefillDate.value = date;
  showAbsenceModal.value = true;
}

function openAddBankHoliday(date: string | null = null) {
  editingHoliday.value = null;
  prefillHolidayDate.value = date;
  showHolidayModal.value = true;
}

function openEditHoliday(holiday: BankHolidayDto) {
  editingHoliday.value = holiday;
  prefillHolidayDate.value = null;
  showHolidayModal.value = true;
}

function personLabel(person: PersonDto): string {
  return (person.displayName ?? person.username).toLowerCase();
}

// A selected code matches its own region exactly, or any subdivision under it. So if
// you pick a country like "CH", you also get people set to "CH-ZH", "CH-BE", etc. No
// codes selected means no filtering at all, and any one selected code matching is enough.
function matchesRegionFilter(homeCity: string | null): boolean {
  if (regionFilter.value.length === 0) return true;
  if (!homeCity) return false;
  return regionFilter.value.some((code) => homeCity === code || homeCity.startsWith(`${code}-`));
}

// Falls back to the bare code so someone whose region isn't in the team's current
// catalog (yet, or anymore) still sorts somewhere sensible instead of crashing the
// comparator.
function regionLabel(code: string): string {
  return regionLabels.value[code] ?? code;
}

// Every sort mode falls back to name, so they only differ in the primary rank they give
// each person. Whatever that rank needs is indexed once here rather than recomputed
// inside the comparator, which would otherwise re-scan every absence on each comparison.
function primaryRank(): (person: PersonDto) => number {
  if (sortMode.value === "custom" && customOrder.value.length > 0) {
    const order = new Map(customOrder.value.map((id, index) => [id, index]));
    return (p) => order.get(p.id) ?? Number.MAX_SAFE_INTEGER;
  }

  if (sortMode.value === "mine") {
    const myId = personStore.person?.id;
    return (p) => (p.id === myId ? 0 : 1);
  }

  if (sortMode.value === "absentToday") {
    const iso = todayIso.value;
    const absent = new Set(
      absences.value.filter((a) => a.startDate <= iso && a.endDate >= iso).map((a) => a.personId),
    );
    return (p) => (absent.has(p.id) ? 0 : 1);
  }

  if (sortMode.value === "region") {
    // Ranked by each region's own label rather than its code, so the order reads
    // alphabetically the way it's displayed, not by ISO code. Nobody's homeCity sorts
    // last, after every region that has one.
    const codes = [...new Set(people.value.map((p) => p.homeCity))].sort((a, b) => {
      if (!a) return 1;
      if (!b) return -1;
      return regionLabel(a).localeCompare(regionLabel(b));
    });
    const order = new Map(codes.map((code, index) => [code, index]));
    return (p) => order.get(p.homeCity) ?? Number.MAX_SAFE_INTEGER;
  }

  return () => 0; // by name alone
}

// Normalized once per roster rather than once per keystroke: the names don't change while
// someone is typing, and stripping diacritics off every name on every character would be
// the most expensive thing the search does.
// The tag chosen, while somebody carries it: a tag nobody carries is gone (TAG-3), and the
// filter with it, without a write, so its id simply matches no tag from then on.
const activeTag = computed(() => tags.value.find((tag) => tag.id === tagFilter.value) ?? null);
const activeTagId = computed(() => activeTag.value?.id ?? null);

const tagOptions = computed(() => [
  { id: null, name: "Everyone" },
  ...tags.value.map((tag) => ({ id: tag.id, name: tag.name })),
]);

// Who carries the chosen tag, built once per change of tag or people, so a row's test is
// a lookup rather than a scan of its tags.
const tagMembers = computed<Set<number> | null>(() => {
  const tag = activeTagId.value;
  if (tag === null) return null;
  return new Set(people.value.filter((p) => p.tagIds.includes(tag)).map((p) => p.id));
});

// The people the region and tag filters leave, the search box aside: what Off today answers
// for (UI-5), and what the search then narrows for the grid.
const peopleInFilters = computed(() => {
  const members = tagMembers.value;
  return people.value.filter(
    (p) => matchesRegionFilter(p.homeCity) && (members === null || members.has(p.id)),
  );
});

const searchKeys = computed(
  () => new Map(people.value.map((p) => [p.id, normalizeForSearch(p.displayName ?? p.username)])),
);

// null means "no query": filtering and ranking both skip out entirely rather than scoring
// everyone against an empty string.
const searchScores = computed<Map<number, number> | null>(() => {
  const needle = normalizeForSearch(searchQuery.value.trim());
  if (!needle) return null;

  const scores = new Map<number, number>();
  for (const person of people.value) {
    const score = fuzzyScore(searchKeys.value.get(person.id)!, needle);
    if (score !== null) scores.set(person.id, score);
  }
  return scores;
});

// Filtering only, no sorting: CalendarGrid keys its per-person content off this list, so
// switching sort mode - which only ever changes display order, never membership - doesn't
// invalidate it. See visibleOrder below for the cheap part that does change with sort mode.
const filteredPeople = computed(() => {
  const scores = searchScores.value;
  if (scores === null) return peopleInFilters.value;
  return peopleInFilters.value.filter((p) => scores.has(p.id));
});

// Why the grid is empty, or null when it isn't (or when there's no team loaded yet to be
// empty of). Naming the search outright is only honest when the search is what emptied it:
// a query can match someone the region filter then removes, and blaming "nobody matches
// john" when John is right there but filtered out to another region reads as a bug.
const emptyMessage = computed<string | null>(() => {
  if (people.value.length === 0 || filteredPeople.value.length > 0) return null;
  const scores = searchScores.value;
  if (scores?.size === 0) return `Nobody matches “${searchQuery.value.trim()}”.`;
  return "Nobody matches the current filters.";
});

// Just the ids, in display order. Recomputed on every sort mode change, but that's cheap:
// sorting person records, not rebuilding anyone's segments.
//
// A live search takes the sort mode's place while it's running: scoring the matches is
// only worth doing if the best one is at the top, and "region, then name" isn't what
// anyone wants back when they've typed most of a name. Clearing the box hands the order
// straight back to the chosen mode.
const visibleOrder = computed(() => {
  const scores = searchScores.value;
  const rank = scores === null ? primaryRank() : (p: PersonDto) => -(scores.get(p.id) ?? 0);

  return [...filteredPeople.value]
    .sort((a, b) => rank(a) - rank(b) || personLabel(a).localeCompare(personLabel(b)))
    .map((p) => p.id);
});

// The whole team in the order the current sort mode puts them, including everyone the
// region filter or the search box is hiding. Deliberately the same ranking visibleOrder
// uses, just without the filtering, so the rows on screen are a subsequence of this and a
// drop lands where it looks like it will.
//
// primaryRank already reads customOrder when that's the active mode, so there's no separate
// "saved order first" step here. Leading with the saved order regardless of mode was a bug:
// with a custom order left over from an earlier drag and the grid since switched back to
// sort-by-name, one drag would reshuffle every row into that stale order instead of moving
// the row you dragged.
function fullOrder(): number[] {
  const rank = primaryRank();
  return [...people.value]
    .sort((a, b) => rank(a) - rank(b) || personLabel(a).localeCompare(personLabel(b)))
    .map((p) => p.id);
}

// Reordering works on the full team, not on the rows you can currently see. Seeding this
// from the visible order instead used to write that subset back as the entire custom
// order, so one drag while filtering silently threw away the saved position of everyone
// hidden. Hidden people sit between the two rows in the full order, so dropping onto a row
// still lands exactly where it looks like it will.
function handleReorder(personId: number, targetPersonId: number) {
  const order = fullOrder();
  const fromIndex = order.indexOf(personId);
  const toIndex = order.indexOf(targetPersonId);
  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;

  order.splice(toIndex, 0, ...order.splice(fromIndex, 1));
  customOrder.value = order;
  writeCache("teamCustomOrder", order);
  sortMode.value = "custom";
}

// Picking a sort mode is a one-off choice, so the panel gets out of the way afterwards.
// The region checkboxes deliberately don't do this - those are picked several at a time.
// Both are held here regardless, so the search shortcut can dismiss whichever is up.
const sortPopover = ref<InstanceType<typeof PopoverButton> | null>(null);
const regionPopover = ref<InstanceType<typeof PopoverButton> | null>(null);

// A header popover is a menu, not a modal, so the search shortcut still goes through, but
// it takes the panel down on the way. Leaving it open would strand a floating panel over
// the header with the focus it was holding now gone, and only a click outside or Escape
// would shift it. Closing one already shut is a no-op.
function closePopovers() {
  sortPopover.value?.close();
  regionPopover.value?.close();
}

function selectSort(mode: SortMode) {
  sortMode.value = mode;
  sortPopover.value?.close();
}

// One tag at a time, so choosing one is a one-off choice too, as a sort is.
function selectTag(id: number | null) {
  tagFilter.value = id;
  regionPopover.value?.close();
}

// What the two toolbar buttons say. Their controls are out of sight while the panels are
// closed, so the button itself names the sort in force, and the tag and how many regions
// the filter holds. The year is no filter, and not named here (docs/decisions/0039).
const sortLabel = computed(
  () => SORT_OPTIONS.find((option) => option.value === sortMode.value)?.label ?? "",
);

// The tag before the regions, as "Backend · 2 regions", or null with neither set. Off today
// says it too, so a narrowed list is not read as the whole team.
const filterSummary = computed<string | null>(() => {
  const regions = regionFilter.value.length;
  const parts = [
    activeTag.value?.name,
    regions === 0 ? undefined : regions === 1 ? "1 region" : `${regions} regions`,
  ].filter((part) => part !== undefined);
  return parts.length === 0 ? null : parts.join(" · ");
});

const filterLabel = computed(() =>
  filterSummary.value === null ? "Filter" : `Filter: ${filterSummary.value}`,
);

// The toolbar's own width query, the same as its style block's below: there search, Sort and
// Filter shrink to their icons, so their tooltips have to say what the labels no longer do.
// Read here only for the tooltips; the widths are left to CSS.
const narrowToolbar = window.matchMedia("(width < 1366px)");
const toolbarNarrow = ref(narrowToolbar.matches);
function onToolbarWidth(event: MediaQueryListEvent) {
  toolbarNarrow.value = event.matches;
}
narrowToolbar.addEventListener("change", onToolbarWidth);
onUnmounted(() => narrowToolbar.removeEventListener("change", onToolbarWidth));

// Shows where today is, as Find me shows where you are: a find of today, the period around it
// with today's column in the middle, which then pulses (docs/decisions/0041,
// docs/decisions/0042). Find date is emptied, as Find me empties the search: what it held, or
// refused, is not what is shown any more (UI-21). An Enter in it with nothing typed comes here.
function findToday() {
  findDateRef.value?.clear();
  findDate({ kind: "day", first: today() });
}

// The first day of what was asked, in the period shown if it holds that day, or else in the
// period around it, started again (docs/decisions/0045): a day centered, a month or a year
// from its first day at the left edge of the day area, then the day's column, the month's
// label or the corner's year pulsed (UI-27, docs/decisions/0042).
function findDate(found: FoundDate) {
  const shown = period.value;
  const inShown = shown.from <= found.first && found.first <= shown.to;
  setPeriod(inShown ? shown : periodAround(found.first), {
    day: found.first,
    at: found.kind === "day" ? "center" : "left",
  });
  calendarGridRef.value?.pulseFind(found);
}

// Whatever hides your row is undone first, the search and the region filter, since a
// button that only works once you've found and cleared them yourself isn't much of a
// shortcut. The sort and the period stay: they decide where the row is, not whether it's
// there (docs/decisions/0034). A tag you carry stays too, since it does not hide you; one you
// do not is cleared (docs/decisions/0050).
function findMe() {
  searchQuery.value = "";
  regionFilter.value = [];
  const tag = activeTagId.value;
  const mine = people.value.find((p) => p.id === personStore.person?.id);
  if (tag !== null && !mine?.tagIds.includes(tag)) tagFilter.value = null;
  nextTick(() => calendarGridRef.value?.scrollToMine());
}

const isLatestLoad = useStaleGuard();

// Bump the version suffix whenever AbsenceDto/BankHolidayDto's shape, or what a key holds,
// changes: the key carries it, so an old browser's copy simply misses and refetches instead
// of being trusted with fields it predates (the incident stores/config.ts describes).
// Absences v2 dropped `status`; v3 renamed the type `Appointment` to `PartOfDay` (0033);
// v4, and holidays v2, hold a calendar quarter rather than a year (0039).
const ABSENCES_CACHE_GROUP = "absences:";
const HOLIDAYS_CACHE_GROUP = "holidays:";
const absencesCacheKey = (q: Quarter) => `${ABSENCES_CACHE_GROUP}${q.key}.v4`;
const holidaysCacheKey = (q: Quarter) => `${HOLIDAYS_CACHE_GROUP}${q.key}.v2`;

// What is known of each quarter of the period, and of those within a year of it that it grew
// or shifted past (keepOtherQuarters, lib/quarterData.ts), and which quarters the network has
// confirmed since the page loaded. Plain, not reactive: what the grid draws is the merged lists below.
const quarterData: KnownQuarters = new Map();
const confirmed = new Set<string>();
// The quarters of the period last loaded, to tell a quarter the period has just added.
let loadedKeys = new Set<string>();
// The read in flight for each quarter being read. A change of period while a quarter is read,
// as when a growth on the right is followed by a shift once the scroll rests, waits for that
// read rather than reading the quarter again.
const reading = new Map<string, Promise<QuarterData>>();
// Set when a read of the period loaded last failed: its quarters stay unconfirmed, and are read
// again once the scroll next comes to rest (retryAtRest), rather than left empty until the
// period changes (docs/decisions/0047).
let readFailed = false;

/** Reads `quarters` in the fewest ranges, each range's absences and holidays together, and
 * notes each range's read in flight for the quarters it covers: one that fails fails only
 * them. */
function readQuarters(quarters: readonly Quarter[]) {
  for (const { from, to } of requestRanges(quarters)) {
    const covered = quarters.filter((q) => from <= q.from && q.to <= to);
    const read = Promise.all([getAbsences(from, to), getCatalogHolidays(from, to)]).then(
      ([a, h]) => ({ absences: a.absences, holidays: h.holidays }),
    );
    for (const q of covered) reading.set(q.key, read);
    const done = () => {
      for (const q of covered) if (reading.get(q.key) === read) reading.delete(q.key);
    };
    read.then(done, done);
  }
}

function forgetQuartersOutside(keys: ReadonlySet<string>) {
  for (const key of [...quarterData.keys()]) {
    if (keys.has(key)) continue;
    quarterData.delete(key);
    confirmed.delete(key);
  }
}

// The quarters' lists as one each. A shallowRef set to the array it holds triggers nothing,
// and mergeQuarters hands back the arrays it was given when nothing changed.
function paint(quarters: readonly Quarter[]) {
  const merged = mergeQuarters(quarters, quarterData, {
    absences: absences.value,
    holidays: holidays.value,
  });
  absences.value = merged.absences;
  holidays.value = merged.holidays;
}

// The period's quarters alone stay cached: the sweep of every other key of the two groups is
// what evicts quarters the period has left and any stale schema version, since every key
// shares its group's prefix. Only the quarters that changed are written: the others hold what
// they would be written with, and a quarter of a large team takes milliseconds to stringify
// and store, on the same task as the render.
function writePeriodCache(changed: readonly Quarter[]) {
  const quarters = quartersOf(period.value);
  clearCacheGroup(ABSENCES_CACHE_GROUP, ...quarters.map(absencesCacheKey));
  clearCacheGroup(HOLIDAYS_CACHE_GROUP, ...quarters.map(holidaysCacheKey));
  for (const q of changed) {
    const data = quarterData.get(q.key);
    if (!data) continue;
    writeCache(absencesCacheKey(q), data.absences);
    writeCache(holidaysCacheKey(q), data.holidays);
  }
}

/** Loads the period's quarters, painting what is known first; `retry` when it is a read that
 * failed made again, over rows already drawn, which no skeleton should cover. */
async function loadPeriod(retry = false) {
  const isCurrent = isLatestLoad();
  readFailed = false;
  const quarters = quartersOf(period.value);
  const keys = new Set(quarters.map((q) => q.key));
  if (keepOtherQuarters) {
    keepOtherQuarters = false;
    forgetQuartersOutside(new Set(quartersKept(period.value).map((q) => q.key)));
  } else {
    forgetQuartersOutside(keys);
  }
  // A quarter dropped and added again, known still: the sweep took it out of the cache when it
  // was dropped, and nothing read will put it back.
  const remembered = quarters.filter((q) => !loadedKeys.has(q.key) && quarterData.has(q.key));
  loadedKeys = keys;

  // Paint from what is known and revalidate behind it: no skeleton unless nothing of the
  // period is known at all. A quarter only the network can give shows empty until it does.
  for (const q of quarters) {
    if (quarterData.has(q.key)) continue;
    const cachedAbsences = readCache<AbsenceDto[]>(absencesCacheKey(q));
    const cachedHolidays = readCache<BankHolidayDto[]>(holidaysCacheKey(q));
    if (cachedAbsences !== null && cachedHolidays !== null)
      quarterData.set(q.key, { absences: cachedAbsences, holidays: cachedHolidays });
  }
  if (quarters.some((q) => quarterData.has(q.key))) paint(quarters);
  else if (!retry) loading.value = true;
  if (remembered.length > 0) writePeriodCache(remembered);

  // Every quarter not confirmed since the page loaded, cached or not, is read: a visit
  // revalidates all of them (UI-7), a growth or a shift only the quarter it adds, unless it
  // knows it still.
  const stale = quarters.filter((q) => !confirmed.has(q.key));
  readQuarters(stale.filter((q) => !reading.has(q.key)));
  // Each read once, with the quarters of the period it covers.
  const reads = new Map<Promise<QuarterData>, Quarter[]>();
  for (const q of stale) {
    const read = reading.get(q.key)!;
    reads.set(read, [...(reads.get(read) ?? []), q]);
  }
  try {
    const settled = await Promise.allSettled(reads.keys());
    if (!isCurrent()) return;
    const read: Quarter[] = [];
    const fetched: QuarterData = { absences: [], holidays: [] };
    [...reads.values()].forEach((covered, i) => {
      const result = settled[i]!;
      if (result.status === "rejected") {
        console.error("ERROR => Failed to load absences/holidays for the period:", result.reason);
        readFailed = true;
        return;
      }
      read.push(...covered);
      fetched.absences.push(...result.value.absences);
      fetched.holidays.push(...result.value.holidays);
    });
    // A revalidation that confirms the cache keeps every object and array as it was, so
    // it re-renders nothing: the grid's segment cache and v-memo compare these identities.
    const changed = confirmQuarters(quarterData, read, fetched);
    for (const q of read) confirmed.add(q.key);
    paint(quarters);
    // The expected steady state is a revalidate that confirms the cache; skipping the
    // rewrite then saves the localStorage sweeps and the JSON.stringify calls that would
    // store bytes identical to what readCache just parsed.
    if (changed.length > 0) writePeriodCache(changed);
  } finally {
    if (isCurrent()) loading.value = false;
  }
}

// The scroll at rest tries a failed read again: the load reads the quarters still unconfirmed,
// keeping what is known of those around the period, as a growth does.
function retryAtRest() {
  if (!readFailed) return;
  keepOtherQuarters = true;
  loadPeriod(true);
}

watch(period, () => loadPeriod(), { immediate: true });

onMounted(() => {
  usePeopleStore()
    .loadOnce()
    .catch((error: unknown) => {
      console.error("ERROR => Failed to load people:", error);
    });
  configStore.loadOnce().catch((error: unknown) => {
    console.error("ERROR => Failed to load app config:", error);
  });
});

// Saving and deleting reload nothing: one absence edit cannot change the bank-holiday
// catalog or anyone else's row, and the mutation endpoints return the affected record, so
// the response is patched in directly. The grid's per-person cell cache then rebuilds
// exactly one row instead of the whole grid.
function resetAbsenceModal() {
  showAbsenceModal.value = false;
  dayAbsences.value = [];
  prefillDate.value = null;
}

// The merged lists and the cache, after a save or delete patched the known quarters of the
// period (lib/quarterData.ts): `changed`, the quarters it changed. Those outside the period
// were not patched, so they are forgotten, and read again if the period comes back to them.
function repaint(changed: readonly Quarter[]) {
  const quarters = quartersOf(period.value);
  forgetQuartersOutside(new Set(quarters.map((q) => q.key)));
  paint(quarters);
  writePeriodCache(changed);
}

function handleAbsenceSaved(saved: AbsenceDto) {
  resetAbsenceModal();
  repaint(putAbsence(quarterData, quartersOf(period.value), saved));
}

function handleAbsenceDeleted(id: number) {
  resetAbsenceModal();
  repaint(dropAbsence(quarterData, quartersOf(period.value), id));
}

function resetHolidayModal() {
  showHolidayModal.value = false;
  editingHoliday.value = null;
  prefillHolidayDate.value = null;
}

function handleHolidaySaved(saved: BankHolidayDto) {
  resetHolidayModal();
  // A recurring holiday can't be patched in from the response: the catalog projects its
  // stored month/day onto every year it is asked for (see BankHolidayService), and
  // replicating that projection here, leap days and all, isn't worth it for a rare admin
  // action. The reload keeps the current data on screen and the refetch reconciles the
  // projected entries in.
  if (saved.isRecurringAnnually) {
    confirmed.clear();
    loadPeriod();
    return;
  }
  repaint(putHoliday(quarterData, quartersOf(period.value), saved));
}

function handleHolidayDeleted(id: number) {
  resetHolidayModal();
  repaint(dropHoliday(quarterData, quartersOf(period.value), id));
}
</script>

<style scoped>
/* Below 1366 px the six toolbar controls no longer fit one row (docs/decisions/0031), so search,
   Sort and Filter shrink to squares as tall as a control, where each draws only its icon
   (docs/decisions/0035). One in use keeps its full width: holding the focus, its panel open,
   or, the search box, a query, since a query out of sight would be a filter out of sight.
   The width changes at once rather than easing: a panel is placed when it opens, and one
   opened while its button was still growing would open where the button had been. A button
   being pressed is wide too: Safari, and Firefox on a Mac, do not focus a button on click,
   so the press would shrink the control being left, slide this one from under the pointer,
   and lose the click. The query is narrowToolbar's in the script, which sets the tooltips
   to match. */
@media (width < 1366px) {
  .toolbar-control:not(
    :focus-within,
    :has(:active),
    :has([aria-expanded="true"]),
    :has(input:not(:placeholder-shown))
  ) {
    width: var(--control-h);
  }
}
</style>
