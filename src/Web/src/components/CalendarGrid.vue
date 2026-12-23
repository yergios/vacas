<template>
  <div class="flex gap-1.5 flex-1 min-h-0">
    <!-- The arrow that scrolls the grid, which at the period's first day becomes the button
         that moves the period a quarter earlier (docs/decisions/0039). One element for both,
         so the focus stays on it as the grid reaches the end and as the period steps
         (docs/decisions/0040); a hold to scroll never runs on into a move (sideClick). -->
    <button
      type="button"
      :class="EDGE_BUTTON_CLASS"
      :aria-label="canScrollLeft ? 'Scroll left' : 'Three months earlier'"
      :data-tooltip="canScrollLeft ? undefined : 'Three months earlier'"
      :data-perf="canScrollLeft ? undefined : 'period-earlier'"
      @click="sideClick(-1, $event)"
      @mousedown="startHold(-1)"
      @mouseup="stopHold"
      @mouseleave="stopHold"
    >
      <svg
        class="w-5 h-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path :d="canScrollLeft ? 'M15 18l-6-6 6-6' : 'M11 17l-5-5 5-5M18 17l-5-5 5-5'" />
      </svg>
    </button>

    <!-- Every pointer interaction with the grid is resolved here from coordinates: the
         geometry is fixed (see lib/gridGeometry.ts), so which day and which row the mouse
         is over is arithmetic, not a hit test over thousands of elements. See locate() for
         the math and the comment on the overlays for why. The row height also goes to the
         CSS below as a custom property, for the stripe and row-line gradients. -->
    <div
      ref="containerRef"
      class="overflow-auto flex-1 min-w-0 border border-border rounded-panel"
      :class="reorderable ? undefined : 'reorder-off'"
      :style="{ '--row-h': `${ROW_H}px`, '--name-w': `${nameW}px` }"
      role="grid"
      :aria-rowcount="rows.length"
      :aria-colcount="days.length + 1"
      @mousedown="startPan"
      @mousemove="handleMouseMove"
      @mouseleave="handleMouseLeave"
      @scroll="handleScroll"
      @click="handleClick"
    >
      <div class="relative" :style="{ width: contentWidth }">
        <!-- tabular-nums on the row, inherited by its cells: every digit of a day number
             takes the same width, so 11 and 28 sit centered alike in their columns. -->
        <div
          class="sticky top-0 z-20 bg-background tabular-nums"
          :style="{ height: `${HEADER_H}px` }"
          role="row"
        >
          <!-- The corner, split into the header's two bands (docs/decisions/0042): the year in
               view level with the month labels, and "Team" level with the day header. The
               year is outside the column header, so the column is still named "Team", and is
               read with words of its own; its digits are a fixed width, so a change of year
               while scrolling moves nothing. -->
          <div
            class="sticky left-0 z-30 h-full flex flex-col bg-sidebar border-b border-border shadow-[2px_0_0_0_var(--color-border)] text-xs font-semibold"
            style="width: var(--name-w)"
          >
            <div
              class="relative shrink-0 flex items-center justify-center border-b border-border text-ink"
              :style="{ height: `${MONTH_H}px` }"
              data-perf="view-year"
            >
              <span class="sr-only">Year in view </span>
              <span class="w-12 text-center">{{ viewYear }}</span>
              <!-- A year found's pulse, over the year it moved the view to (see findPulse). -->
              <div
                v-if="findPulse > 0 && pulsed?.kind === 'year'"
                :key="findPulse"
                class="calendar-hover calendar-find-pulse absolute inset-0 pointer-events-none"
                @animationend="findPulse = 0"
              />
            </div>
            <div
              class="relative flex-1 flex items-center justify-center text-secondary"
              role="columnheader"
              aria-colindex="1"
            >
              Team
              <!-- The grip for resizing the column. It lives in the corner because the corner
                   is sticky on both axes - always in view, whatever the scroll - so the column
                   can be resized from anywhere in the grid. Pointer-only, like the reorder
                   grip on the name cells below. -->
              <div
                class="calendar-resizer absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize"
                data-tooltip="Drag to resize"
                @pointerdown="startResize"
              />
            </div>
          </div>

          <div
            v-for="group in renderedMonths"
            :key="group.iso"
            class="absolute top-0 border-l-2 border-b border-border text-center text-xs font-semibold text-ink bg-chrome truncate"
            :style="{
              left: dayAreaCss(dayX(group.start)),
              width: `${group.span * COL_W}px`,
              height: `${MONTH_H}px`,
              lineHeight: `${MONTH_H}px`,
            }"
            :data-tooltip="group.monthYear"
          >
            {{ group.label }}
          </div>
          <!-- A month found's pulse, over its label (see findPulse). -->
          <div
            v-if="findPulse > 0 && pulseMonth"
            :key="findPulse"
            class="calendar-hover calendar-find-pulse absolute top-0 pointer-events-none"
            :style="{
              left: dayAreaCss(dayX(pulseMonth.start)),
              width: `${pulseMonth.span * COL_W}px`,
              height: `${MONTH_H}px`,
            }"
            @animationend="findPulse = 0"
          />

          <!-- Only the months in view and one either side (renderedDays), each cell memo'd on
               its day's precomputed info, like the body columns below: a cell is static
               for a given set of days and must not be re-diffed on every scroll or reorder
               render of the grid. Its column index says which day it is, the names column
               being the first, since the cells before it are not there to count. -->
          <div
            v-for="i in renderedDays"
            :key="days[i]!.iso"
            v-memo="[dayRenderInfo[i]]"
            class="absolute border-b border-border flex flex-col items-center justify-center text-xs"
            :class="dayRenderInfo[i]!.headerClass"
            :style="{
              left: dayAreaCss(dayX(i)),
              top: `${MONTH_H}px`,
              width: `${COL_W}px`,
              height: `${DAY_H}px`,
            }"
            :data-tooltip="dayRenderInfo[i]!.headerTitle"
            role="columnheader"
            :aria-colindex="i + 2"
          >
            <div class="font-semibold" :class="dayRenderInfo[i]!.dayNumClass">
              {{ days[i]!.dayNum }}
            </div>
            <div class="text-xs" :class="dayRenderInfo[i]!.weekdayClass">
              {{ days[i]!.weekdayLabel }}
            </div>
          </div>

          <!-- Today's outline, header half; the body half is the overlay further down.
               Both are drawn from the same column geometry, on top of the column's own
               left divider, so the two halves can't drift apart. -->
          <div
            v-if="todayIdx >= 0"
            class="absolute border-l-2 border-r-2 border-t-2 border-today pointer-events-none"
            :style="{
              left: dayAreaCss(dayX(todayIdx)),
              top: `${MONTH_H}px`,
              width: `${COL_W}px`,
              height: `${DAY_H}px`,
            }"
          />
          <!-- A day found's pulse, header half, keyed like Find me's (see findPulse). Find
               today's is one, of today. -->
          <div
            v-if="findPulse > 0 && pulseDay >= 0"
            :key="findPulse"
            class="calendar-hover calendar-find-pulse absolute pointer-events-none"
            :style="{
              left: dayAreaCss(dayX(pulseDay)),
              top: `${MONTH_H}px`,
              width: `${COL_W}px`,
              height: `${DAY_H}px`,
            }"
            @animationend="findPulse = 0"
          />
        </div>

        <div class="calendar-body relative" :style="{ height: `${bodyHeight}px` }">
          <!-- Day columns: the weekend/holiday tint and the day and month dividers, drawn
               once per day for the full height of the body rather than once per cell, for
               the same days as the header. Static for a given set of days and holidays. -->
          <div
            v-for="i in renderedDays"
            :key="days[i]!.iso"
            v-memo="[dayRenderInfo[i]]"
            class="absolute top-0 bottom-0"
            :class="dayRenderInfo[i]!.columnClass"
            :style="{ left: dayAreaCss(dayX(i)), width: `${COL_W}px` }"
            :data-tooltip="dayRenderInfo[i]!.holidayTitle || undefined"
          />
          <div class="calendar-lines absolute inset-0 pointer-events-none" />

          <!-- The name column. Sticky like the header's corner, and solid like it, so it
               stays opaque over the day columns scrolling underneath it; it draws the row
               lines itself, since it covers the body's. Only the rows in the window exist,
               same as the grid rows. -->
          <div
            class="calendar-names sticky left-0 z-10 h-full shadow-[2px_0_0_0_var(--color-border)]"
            style="width: var(--name-w)"
          >
            <template v-if="loading">
              <div
                v-for="n in skeletonRowCount"
                :key="`skeleton-${n}`"
                class="absolute top-0 left-0 w-full flex items-center px-2"
                :style="{ height: `${ROW_H}px`, transform: `translateY(${rowY(n - 1)}px)` }"
              >
                <AppSkeleton class="h-4 w-20" />
              </div>
            </template>
            <div
              v-for="item in visibleRows"
              v-else
              :key="item.person.id"
              class="calendar-name absolute top-0 left-0 w-full flex items-center gap-2 px-2 text-sm cursor-grab active:cursor-grabbing"
              :class="item.isMine ? 'shadow-[inset_3px_0_0_0_var(--color-ink)]' : undefined"
              :style="{ height: `${ROW_H}px`, transform: `translateY(${item.top}px)` }"
              draggable="true"
              role="rowheader"
              @dragstart="handleDragStart($event, item.person.id)"
              @dragover.prevent
              @drop="handleDrop(item.person.id)"
            >
              <!-- The tooltip sits on the grip rather than the whole cell so that
                   hiding the grip takes the promise with it: a cell that still offered
                   "drag to reorder" while a search had the drag disabled would be
                   advertising something the drop then silently ignores. -->
              <span
                class="drag-grip text-secondary select-none text-xs leading-none shrink-0"
                data-tooltip="Drag to reorder"
                >⠿</span
              >
              <span
                class="truncate min-w-0 text-ink"
                :class="item.isMine ? 'font-bold' : undefined"
                >{{ item.person.displayName ?? item.person.username }}</span
              >
              <!-- With the bar down the cell's left edge, what marks the viewer's own row
                   beyond its tint, which UI-13 holds to 4% (docs/decisions/0035). In
                   today's red, and text, so a screen reader reads it with the name. The
                   name is cut before it is. -->
              <span
                v-if="item.isMine"
                class="shrink-0 rounded-control border border-today px-1 text-xs leading-4 text-today"
                >You</span
              >
              <span
                v-if="item.regionCode"
                class="ml-auto text-xs text-secondary shrink-0"
                :data-tooltip="item.regionLabel ?? undefined"
                >{{ item.regionCode }}</span
              >
            </div>
          </div>

          <template v-if="loading">
            <div
              v-for="n in skeletonRowCount"
              :key="`skeleton-${n}`"
              class="absolute top-0 right-0 p-1.5"
              :style="{
                left: 'var(--name-w)',
                height: `${ROW_H}px`,
                transform: `translateY(${rowY(n - 1)}px)`,
              }"
            >
              <AppSkeleton class="h-full w-full" />
            </div>
          </template>

          <!-- One row per visible person, positioned by transform so that a reorder is a
               style change on the rows in view and nothing else: no DOM moves, no layout.
               The segments inside (one element per absence run, see
               lib/absenceSegments.ts, rather than one per day) live in a child component
               whose props don't change on a reorder, so Vue skips them entirely. -->
          <div
            v-for="item in visibleRows"
            v-else
            :key="item.person.id"
            v-memo="[item.person, item.segments, item.top, item.isMine, configStore.config]"
            class="calendar-row absolute top-0 left-0 right-0"
            :style="{ height: `${ROW_H}px`, transform: `translateY(${item.top}px)` }"
            role="row"
          >
            <CalendarGridRow
              :person="item.person"
              :segments="item.segments"
              :is-mine="item.isMine"
              :home-time-zone="configStore.config?.homeTimeZone"
            />
          </div>

          <!-- Overlays. Today's column, the viewer's own row and the hover highlight are
               each one element placed by a transform, so showing or moving them touches
               nothing underneath: no cell is re-rendered, re-styled or repainted.
               Stacking is DOM order, except the name column (sticky, z-10) and the two
               row-wide overlays that have to sit above it (z-11). -->
          <div
            v-if="todayIdx >= 0"
            class="absolute top-0 bottom-0 border-l-2 border-r-2 border-b-2 border-today pointer-events-none"
            :style="{ left: dayAreaCss(dayX(todayIdx)), width: `${COL_W}px` }"
          />
          <!-- A day found's pulse, body half: under the name column, as the hover's column is. -->
          <div
            v-if="findPulse > 0 && pulseDay >= 0"
            :key="findPulse"
            class="calendar-hover calendar-find-pulse absolute top-0 bottom-0 pointer-events-none"
            :style="{ left: dayAreaCss(dayX(pulseDay)), width: `${COL_W}px` }"
            @animationend="findPulse = 0"
          />
          <div
            ref="hoverColRef"
            class="calendar-hover absolute top-0 bottom-0 left-0 pointer-events-none"
            :style="{ width: `${COL_W}px` }"
            hidden
          />
          <!-- The one overlay that takes pointer events: it is what sits under the cursor,
               so it carries the tooltip (title) and cursor of whatever cell is hovered. -->
          <div
            ref="hoverCellRef"
            class="absolute top-0 left-0"
            :style="{ width: `${COL_W}px`, height: `${ROW_H}px` }"
            hidden
          />
          <div
            v-if="!loading && mineTop !== null"
            class="calendar-mine absolute left-0 right-0 top-0 z-11 pointer-events-none"
            :style="{ height: `${ROW_H}px`, transform: `translateY(${mineTop}px)` }"
          >
            <!-- Find me's pulse: the hover's tint, twice. Keyed by the press, so each press
                 starts it again. -->
            <div
              v-if="minePulse > 0"
              :key="minePulse"
              class="calendar-hover calendar-mine-pulse absolute inset-0"
              @animationend="minePulse = 0"
            />
          </div>
          <div
            ref="hoverRowRef"
            class="calendar-hover absolute left-0 right-0 top-0 z-11 pointer-events-none"
            :style="{ height: `${ROW_H}px` }"
            hidden
          />
        </div>
      </div>
    </div>

    <!-- The same at the right: the arrow, and at the period's last day the button that moves
         it a quarter later. -->
    <button
      type="button"
      :class="EDGE_BUTTON_CLASS"
      :aria-label="canScrollRight ? 'Scroll right' : 'Three months later'"
      :data-tooltip="canScrollRight ? undefined : 'Three months later'"
      :data-perf="canScrollRight ? undefined : 'period-later'"
      @click="sideClick(1, $event)"
      @mousedown="startHold(1)"
      @mouseup="stopHold"
      @mouseleave="stopHold"
    >
      <svg
        class="w-5 h-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path :d="canScrollRight ? 'M9 18l6-6-6-6' : 'M13 17l5-5-5-5M6 17l5-5-5-5'" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import AppSkeleton from "@/components/AppSkeleton.vue";
import CalendarGridRow from "@/components/CalendarGridRow.vue";
import {
  type AbsenceSegment,
  absenceTooltip,
  dayIndexOf,
  segmentAt,
  segmentsForPerson,
} from "@/lib/absenceSegments";
import { daysBetween, parse, toIso, today } from "@/lib/dates";
import type { FoundDate } from "@/lib/findDate";
import {
  COL_W,
  DAY_H,
  HEADER_H,
  MONTH_H,
  NAME_W_DEFAULT,
  NAME_W_MAX,
  NAME_W_MIN,
  ROW_H,
  dayAreaCss,
  dayX,
  rowY,
} from "@/lib/gridGeometry";
import type { DayPlace, Period, PeriodPlace } from "@/lib/period";
import { sameList } from "@/lib/reconcile";
import { hideTooltipOf, showTooltip } from "@/lib/tooltip";
import { useConfigStore } from "@/stores/config";
import { usePeopleStore } from "@/stores/people";
import { usePersonStore } from "@/stores/person";
import type { AbsenceDto } from "@/types/absence";
import type { BankHolidayDto } from "@/types/bankHoliday";
import type { PersonDto } from "@/types/person";

const props = defineProps<{
  /** Filtered but not sorted - see `order` below for display sequence. */
  people: PersonDto[];
  /** Person ids in the order rows should render. Kept separate from `people` so that a
   * sort-mode change (reordering only) doesn't invalidate the per-person segment
   * computation below, which only cares about *which* people are visible, not what order
   * they're in. */
  order: number[];
  absences: AbsenceDto[];
  holidays: BankHolidayDto[];
  /** The days the grid shows (lib/period.ts). */
  period: Period;
  loading: boolean;
  /** Whether rows can be dragged into a new order. False while something other than the
   * sort mode decides the order - a live search ranks by match score, so a drop would
   * write a custom order the grid then refuses to show. */
  reorderable: boolean;
}>();

const emit = defineEmits<{
  "add-absence": [date: string];
  "edit-absence": [absences: AbsenceDto[], date: string];
  "edit-holiday": [holiday: BankHolidayDto];
  "add-holiday": [date: string];
  reorder: [personId: number, targetPersonId: number];
  /** Move the period by this many quarters, later when positive (lib/period.ts). */
  "move-period": [quarters: 1 | -1];
  /** The year of the day at the center of the day area in view, when it changes. */
  "view-year": [year: number];
}>();

// The two buttons beside the grid, arrows that become the period's buttons at its ends.
const EDGE_BUTTON_CLASS =
  "shrink-0 w-9 flex items-center justify-center rounded-control border border-border-strong bg-background text-ink hover:bg-surface transition-colors";

// Rows rendered beyond the visible ones on each side, so a scroll of a few rows lands on
// rows that already exist and the window only has to catch up, not race the frame.
const OVERSCAN = 5;

const configStore = useConfigStore();
const personStore = usePersonStore();
const { regionLabels: peopleRegionLabels } = storeToRefs(usePeopleStore());
const containerRef = ref<HTMLDivElement | null>(null);
const hoverColRef = ref<HTMLDivElement | null>(null);
const hoverRowRef = ref<HTMLDivElement | null>(null);
const hoverCellRef = ref<HTMLDivElement | null>(null);

// Native HTML5 drag-and-drop rather than a library: reordering a handful of rows
// doesn't need anything fancier, and it keeps this already-heavy component lean.
//
// Both handlers read props.reorderable at call time rather than the template gating the
// `draggable` attribute on it, so a search starting or ending doesn't re-render every
// name cell just to flip an attribute. The affordances (cursor and grip) are turned off in
// CSS instead, see .reorder-off at the bottom of this file.
let draggedPersonId: number | null = null;

function handleDragStart(event: DragEvent, personId: number) {
  if (!props.reorderable) {
    event.preventDefault();
    return;
  }
  draggedPersonId = personId;
}

function handleDrop(targetPersonId: number) {
  if (!props.reorderable) return;
  if (draggedPersonId !== null && draggedPersonId !== targetPersonId) {
    emit("reorder", draggedPersonId, targetPersonId);
  }
  draggedPersonId = null;
}

// ---- Pointer geometry ------------------------------------------------------------------

interface GridPoint {
  /** Index into `days`, or -1 when the pointer is over the name column or past the period. */
  dayIdx: number;
  /** Index into `rows`, or -1 when the pointer is over the header or below the last row. */
  rowIdx: number;
  /** True over the day-header band only (month labels above it carry no click/hover of
   * their own, same as before this rewrite). */
  inDayHeader: boolean;
}

// Where a viewport point falls in the grid. The header and the name column are sticky,
// so the visible box is split first: anything within HEADER_H of the top is the header
// whatever the scroll position, anything within the name column's width of the left is a
// name.
function locate(clientX: number, clientY: number): GridPoint | null {
  // Rows and their segments aren't rendered while loading (see the template), and the
  // skeleton beneath is a placeholder, not clickable content - hover and click both no-op.
  if (props.loading) return null;
  const container = containerRef.value;
  if (!container) return null;
  const rect = container.getBoundingClientRect();
  const x = clientX - rect.left - container.clientLeft;
  const y = clientY - rect.top - container.clientTop;
  if (x < 0 || y < 0 || x >= container.clientWidth || y >= container.clientHeight) return null;

  const inDayHeader = y >= MONTH_H && y < HEADER_H;
  let dayIdx = x < nameW ? -1 : Math.floor((x + container.scrollLeft - nameW) / COL_W);
  if (dayIdx >= days.value.length) dayIdx = -1;
  let rowIdx = y < HEADER_H ? -1 : Math.floor((y + container.scrollTop - HEADER_H) / ROW_H);
  if (rowIdx >= rows.value.length) rowIdx = -1;
  return { dayIdx, rowIdx, inDayHeader };
}

// The name column's width. A plain variable, not a ref, for the same reason as the hover
// state below: the day columns, rows and segments are all positioned with
// calc(var(--name-w) + ...), so a drag only has to write that one custom property on the
// scroller. Through a ref it would instead re-run this component's render on every
// pointermove - and the memoized columns and rows would have to list it as a dependency
// to move at all, which is exactly the per-frame re-diff of hundreds of elements the memos
// exist to prevent. The template reads it for the property's initial value, and re-reads
// the current one if some other state happens to re-render the grid mid-drag.
let nameW = NAME_W_DEFAULT;
let resizeStartX = 0;
let resizeStartW = 0;
// Set once a drag has actually moved the edge, and consumed by handleClick below. Ending a
// drag also fires a click on the grid: cancelling pointerdown suppresses the compatibility
// mouse events but, per the Pointer Events spec, not click. While the edge is still
// following the cursor that click lands inside the name column and locate() discards it,
// but once the width clamps the cursor runs on over the day columns - and the click would
// then open the add-holiday or add-absence dialog for whatever cell it was released over.
let resizeMoved = false;

function startResize(event: PointerEvent) {
  // Primary button only: a right-click would otherwise arm a drag that the context menu
  // can then swallow the pointerup for, leaving the column stuck to the cursor.
  if (event.button !== 0) return;
  // Stops the drag from turning into a text selection of the header.
  event.preventDefault();
  resizeStartX = event.clientX;
  resizeStartW = nameW;
  resizeMoved = false;
  (event.target as HTMLElement).setPointerCapture(event.pointerId);
  window.addEventListener("pointermove", handleResizeMove);
  window.addEventListener("pointerup", endResize);
  // A touch that the browser decides was a scroll of the grid after all ends in
  // pointercancel rather than pointerup. Without this the move listener would outlive the
  // gesture and every later pointermove - a scroll, a mouse crossing the page - would go
  // on resizing the column against a start position from minutes ago.
  window.addEventListener("pointercancel", endResize);
}

function handleResizeMove(event: PointerEvent) {
  const next = Math.min(
    NAME_W_MAX,
    Math.max(NAME_W_MIN, resizeStartW + event.clientX - resizeStartX),
  );
  if (next === nameW) return;
  nameW = next;
  resizeMoved = true;
  containerRef.value?.style.setProperty("--name-w", `${next}px`);
}

function endResize() {
  window.removeEventListener("pointermove", handleResizeMove);
  window.removeEventListener("pointerup", endResize);
  window.removeEventListener("pointercancel", endResize);
  // The content box grew or shrank with the column, so how far the grid can scroll - and
  // whether the arrow buttons are live - changed with it, and so did which days are in view.
  updateScrollButtons();
  updateDayWindow();
  updateViewYear();
}

// Holding the middle button drags the grid around, both ways at once. Mouse events rather
// than pointer events like the resize above: the gesture is mouse-only by nature, and
// cancelling the mousedown is what reliably keeps the browser from starting its own
// middle-click autoscroll in its place. The release fires auxclick, not click, so it never
// reaches handleClick as a click on a cell.
let panStartX = 0;
let panStartY = 0;
let panStartLeft = 0;
let panStartTop = 0;

function startPan(event: MouseEvent) {
  if (event.button !== 1) return;
  const container = containerRef.value;
  if (!container) return;
  event.preventDefault();
  panStartX = event.clientX;
  panStartY = event.clientY;
  panStartLeft = container.scrollLeft;
  panStartTop = container.scrollTop;
  container.classList.add("calendar-panning");
  // On window, so the drag keeps following a cursor that leaves the grid while held.
  window.addEventListener("mousemove", handlePanMove);
  window.addEventListener("mouseup", endPan);
}

function handlePanMove(event: MouseEvent) {
  const container = containerRef.value;
  if (!container) return;
  // Writing the scroll position fires the grid's own scroll event, which updates the
  // arrow buttons, the rendered row window and the hover exactly as a wheel scroll does.
  container.scrollLeft = panStartLeft - (event.clientX - panStartX);
  container.scrollTop = panStartTop - (event.clientY - panStartY);
}

function endPan() {
  window.removeEventListener("mousemove", handlePanMove);
  window.removeEventListener("mouseup", endPan);
  containerRef.value?.classList.remove("calendar-panning");
}

// The hover highlight is applied by moving three overlay elements, not by touching any
// cell: nothing under them is re-rendered, re-styled or repainted. State lives in plain
// variables rather than refs for the same reason - routing it through Vue would schedule
// a render for something the DOM is already showing.
let hoverDay = -1;
let hoverRow = -1;
let hoverPointer = false;
// The last pointer position, replayed after a scroll so the highlight follows the content
// moving under a still cursor.
let lastClientX = Number.NaN;
let lastClientY = Number.NaN;

function setHover(point: GridPoint | null) {
  const dayIdx = point?.dayIdx ?? -1;
  const rowIdx = point?.rowIdx ?? -1;
  const col = hoverColRef.value;
  const row = hoverRowRef.value;
  const cell = hoverCellRef.value;
  if (!col || !row || !cell) return;

  if (dayIdx !== hoverDay) {
    col.hidden = dayIdx < 0;
    if (dayIdx >= 0) col.style.transform = `translateX(${dayAreaCss(dayX(dayIdx))})`;
  }
  if (rowIdx !== hoverRow) {
    row.hidden = rowIdx < 0;
    if (rowIdx >= 0) row.style.transform = `translateY(${rowY(rowIdx)}px)`;
  }
  if (dayIdx !== hoverDay || rowIdx !== hoverRow) {
    const over = dayIdx >= 0 && rowIdx >= 0;
    cell.hidden = !over;
    if (over) {
      cell.style.transform = `translate(${dayAreaCss(dayX(dayIdx))}, ${rowY(rowIdx)}px)`;
      const item = rows.value[rowIdx]!;
      const segment = segmentAt(segmentsFor(item.person.id, item.person.homeCity), dayIdx);
      const clickable = isClickable(item.isMine, !!segment, dayIdx);
      const title = segment
        ? absenceTooltip(
            item.person,
            segment.absences,
            item.isMine,
            configStore.config?.homeTimeZone,
            segment,
          )
        : emptyCellTitle(clickable, dayRenderInfo.value[dayIdx]!.holidayTitle);
      // Driven directly rather than through a data-tooltip attribute: this is one overlay
      // element that moves from cell to cell under a still cursor, so it never re-enters
      // anything and no delegated pointerover would ever fire for the new text. Called on
      // every change, not only when the words differ - the same text one column over still
      // has to move with the cell.
      showTooltip(cell, title);
      if (clickable !== hoverPointer) {
        hoverPointer = clickable;
        cell.classList.toggle("cursor-pointer", clickable);
      }
    } else {
      // Only the cell's own: over the header the tooltip may be a month label's or a day
      // header's, which AppTooltip showed on entering it, just before this move.
      hideTooltipOf(cell);
    }
    hoverDay = dayIdx;
    hoverRow = rowIdx;
  }
}

function handleMouseMove(event: MouseEvent) {
  lastClientX = event.clientX;
  lastClientY = event.clientY;
  setHover(locate(event.clientX, event.clientY));
}

function handleMouseLeave() {
  lastClientX = Number.NaN;
  lastClientY = Number.NaN;
  setHover(null);
}

// One handler for the whole grid, resolved from coordinates. A day stacking several
// time-based absences needs one unambiguous click target rather than "click the one
// letter currently shown", so the whole cell is clickable for the viewer's own row
// whatever it holds, but for an empty weekend day (isClickable). Non-owned rows stay
// non-clickable (tooltip only).
function handleClick(event: MouseEvent) {
  // The click that ends a resize drag isn't a click on a cell - see resizeMoved above.
  if (resizeMoved) {
    resizeMoved = false;
    return;
  }
  const point = locate(event.clientX, event.clientY);
  if (!point || point.dayIdx < 0) return;
  const day = days.value[point.dayIdx]!;
  if (point.inDayHeader) {
    handleHeaderClick(day);
    return;
  }
  if (point.rowIdx < 0) return;
  const item = rows.value[point.rowIdx]!;
  const segment = segmentAt(segmentsFor(item.person.id, item.person.homeCity), point.dayIdx);
  if (!isClickable(item.isMine, !!segment, point.dayIdx)) return;
  if (segment) emit("edit-absence", segment.absences, day.iso);
  else emit("add-absence", day.iso);
}

// A cell of the viewer's own row opens what is on it, or adds an absence on an empty day,
// but not on an empty weekend day: no absence starts or ends on one (ABS-13,
// docs/decisions/0037). A weekend inside an absence still opens it.
function isClickable(isMine: boolean, hasAbsence: boolean, dayIdx: number): boolean {
  return isMine && (hasAbsence || !days.value[dayIdx]!.isWeekend);
}

function handleScroll() {
  updateScrollButtons();
  updateWindow();
  updateDayWindow();
  updateViewYear();
  if (!Number.isNaN(lastClientX)) setHover(locate(lastClientX, lastClientY));
}

onMounted(() => {
  configStore.loadOnce().catch((error: unknown) => {
    console.error("ERROR => Failed to load region catalog:", error);
  });
  const container = containerRef.value;
  if (container) placeView(todayLeft(container.clientWidth), container.clientWidth);

  updateRowCapacity();
  updateWindow();
  updateScrollButtons();
  if (containerRef.value) {
    resizeObserver = new ResizeObserver(scheduleRowCapacityUpdate);
    resizeObserver.observe(containerRef.value);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  stopHold();
  endResize();
  endPan();
});

// The scroll position that centers today's column in a scroller `width` wide, or the one it
// has now when today is not in the period.
function todayLeft(width: number): number {
  const container = containerRef.value;
  if (todayIdx.value < 0) return container?.scrollLeft ?? 0;
  return dayLeft(todayIdx.value, "center", width);
}

// The scroll position that puts the column of the day `index` of the period `at` the middle
// of a scroller `width` wide or at the left edge of its day area.
function dayLeft(index: number, at: DayPlace["at"], width: number): number {
  // dayX() is the scroll position that leaves the day flush against the name column's right
  // edge.
  if (at === "left") return dayX(index);
  // Centered on the middle of the scroller, not the middle of the day area: the name
  // column sits over the left of the scroller rather than beside it, so centering the day
  // in the space left over parks it half a name column right of where the eye expects.
  const centered = nameW + dayX(index) + COL_W / 2 - width / 2;
  // ...except that a name column wider than half the scroller would put the middle of the
  // screen underneath it, and flush against the column is as far as centering can go before
  // it hides the day.
  return Math.min(centered, dayX(index));
}

/** Scrolls the grid to a day of the period shown, where `place` says. */
async function scrollToDay(place: DayPlace) {
  await nextTick();
  const container = containerRef.value;
  if (!container) return;
  const index = daysBetween(props.period.from, place.day);
  if (index < 0 || index >= days.value.length) return;
  container.scrollLeft = dayLeft(index, place.at, container.clientWidth);
}

// A Find me pressed while a period loads, waiting for its rows (see scrollToMine).
let mineScrollPending = false;
// The key of Find me's pulse, raised by each press that scrolls, and 0 once the pulse has run
// or its row has gone: the pulse lives inside the own row's overlay, which is built again
// whenever the row comes back (a period loaded, a search cleared), and a key still raised then
// would pulse with no press at all.
const minePulse = ref(0);
// Not asked of CSS alone: under reduced motion a pulse that never runs would never end, and
// would play on the next rebuild once the setting changed (docs/decisions/0036).
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/** Scrolls the grid so the viewer's own row is centered in the rows on screen, or as near as
 * the grid's ends allow, and says whether it did. No-op if the row isn't in the grid. The
 * horizontal position is left alone: which day is in view is a find's business
 * (docs/decisions/0034). */
async function scrollToMine(): Promise<boolean> {
  await nextTick();
  // While a period loads the body is only the skeleton's rows tall, too short to scroll to a
  // row far down, so the scroll waits for the rows instead of being clamped near the top.
  if (props.loading) {
    mineScrollPending = true;
    return false;
  }
  const container = containerRef.value;
  if (!container || mineTop.value === null) return false;
  // mineTop is measured from under the sticky day header, which covers the top HEADER_H of
  // the scroller, so the rows on screen are the scroller's height less the header's.
  container.scrollTop = mineTop.value - (container.clientHeight - HEADER_H - ROW_H) / 2;
  if (!reducedMotion.matches) minePulse.value++;
  return true;
}

// What a find asked for, and the key of its pulse, raised by each find and 0 once the pulse
// has run or a change of period has cut it short (placeNextPeriod), as Find me's is
// (minePulse): each find starts it again, and nothing else does. Find today is a find of
// today (docs/decisions/0042).
const pulsed = ref<FoundDate | null>(null);
const findPulse = ref(0);
// A find made while the period it asked for loads, waiting for the period's rows.
let pulsePending: FoundDate | null = null;

// Where the pulse goes: a day's column, a month's label or the corner's year.
const pulseDay = computed(() => {
  if (pulsed.value?.kind !== "day") return -1;
  const index = daysBetween(props.period.from, pulsed.value.first);
  return index < days.value.length ? index : -1;
});
const pulseMonth = computed(() => {
  const found = pulsed.value;
  if (found?.kind !== "month") return null;
  return monthGroups.value.find((group) => group.iso === found.first) ?? null;
});

/** Pulses what a find asked for, the day's column, header and body, the month's label or the
 * corner's year, once its period is drawn with it in view (docs/decisions/0041,
 * docs/decisions/0042). Called by HomeView just after it asks for that period, so the render
 * and the scroll come first. Not under reduced motion, as Find me's pulse
 * (docs/decisions/0036). */
async function pulseFind(found: FoundDate) {
  await nextTick();
  // Pulsed behind the skeleton it would be over no rows at all, and done before they are.
  if (props.loading) {
    pulsePending = found;
    return;
  }
  if (reducedMotion.matches) return;
  pulsed.value = found;
  findPulse.value++;
}

// The vertical position from before a period's load. The skeleton is a screen of rows tall,
// which clamps the scroll to the top, so without this a find from another period, Find today's
// included, or an edge step would show the top of the team rather than the rows that were on
// screen (docs/decisions/0036, docs/decisions/0039). Put back with a plain write, which in
// Chrome stops a smooth scroll running, so no find scrolls smoothly: its scroll is written
// with the render of its period, before any load can end (docs/decisions/0043).
let topBeforeLoad: number | null = null;

// Watched before the DOM updates, so the start of a load reads the position the rows had,
// and its end puts it back once they are rendered again. A load that starts before the last
// one's position is back keeps that position, since the scroll it would read is the
// skeleton's.
watch(
  () => props.loading,
  async (loading) => {
    if (loading) {
      if (topBeforeLoad === null) topBeforeLoad = containerRef.value?.scrollTop ?? null;
      return;
    }
    // A find made during the load pulses once the rows are there.
    if (pulsePending) {
      const found = pulsePending;
      pulsePending = null;
      pulseFind(found);
    }
    // A Find me pressed during the load asked for a row of its own, unless the row is not
    // there to scroll to, when the position is put back as for any other load.
    if (mineScrollPending) {
      mineScrollPending = false;
      if (await scrollToMine()) {
        topBeforeLoad = null;
        return;
      }
    } else {
      await nextTick();
    }
    if (props.loading) return;
    const top = topBeforeLoad;
    topBeforeLoad = null;
    if (top !== null && containerRef.value) containerRef.value.scrollTop = top;
  },
);

defineExpose({ scrollToDay, scrollToMine, placeNextPeriod, pulseFind });

// Lets the arrow buttons stand in for the horizontal scrollbar, which a period's worth of
// day columns pushes to the very bottom of the page - out of the way of the grid itself,
// and easy to miss. Scrolls by nearly a full viewport width rather than a fixed number of
// days, so a click always advances a useful amount regardless of window size; the 10%
// overlap leaves a sliver of the previous view in frame as an anchor.
const canScrollLeft = ref(false);
const canScrollRight = ref(false);

function updateScrollButtons() {
  const container = containerRef.value;
  if (!container) return;
  canScrollLeft.value = container.scrollLeft > 0;
  // A pixel of slack: without it, subpixel scroll positions can leave this true forever,
  // a hair short of the max scrollLeft a browser actually reports at full scroll.
  canScrollRight.value = container.scrollLeft < container.scrollWidth - container.clientWidth - 1;
}

function scrollByPage(direction: 1 | -1) {
  const container = containerRef.value;
  if (!container) return;
  container.scrollBy({ left: direction * container.clientWidth * 0.9, behavior: "smooth" });
}

// Smoothly, as a page is, so the view is seen going that way rather than jumping
// (docs/decisions/0041).
function scrollToEnd(direction: 1 | -1) {
  const container = containerRef.value;
  if (!container) return;
  const left = direction === 1 ? container.scrollWidth - container.clientWidth : 0;
  container.scrollTo({ left, behavior: "smooth" });
}

// A plain click still does the one-page jump above (bound via @click, so it also covers
// keyboard activation); holding the button down instead ramps into a continuous scroll,
// like an OS scrollbar's own arrow buttons. The delay before it kicks in is what stops an
// ordinary click's mousedown from also starting one - mouseup cancels the waiting timeout
// well before it'd fire.
const HOLD_DELAY_MS = 350;
const HOLD_SPEED_PX_PER_FRAME = 14;
let holdTimeout: ReturnType<typeof setTimeout> | null = null;
let holdFrame: number | null = null;
// Set once a hold actually starts scrolling, so the click that follows releasing the
// button - mouseup fires stopHold first, then the browser dispatches its own click event
// after - can tell it's just the tail end of that hold, not a fresh press, and skip
// paging a second time.
let holdEngaged = false;
// Set by that click, and cleared by the next one, which the browser may count as the second
// of a double click: it pages, since only two clicks with no hold before them go to the end
// (docs/decisions/0043).
let clickEndedHold = false;

function startHold(direction: 1 | -1) {
  stopHold();
  holdEngaged = false;
  // At the period's end the button moves the period, on its click alone.
  if (direction === 1 ? !canScrollRight.value : !canScrollLeft.value) return;
  holdTimeout = setTimeout(() => {
    holdEngaged = true;
    const step = () => {
      const container = containerRef.value;
      // Stops itself at either end rather than spinning uselessly against the clamped
      // scroll position until the button is finally released.
      if (!container || (direction === 1 ? !canScrollRight.value : !canScrollLeft.value)) return;
      container.scrollLeft += direction * HOLD_SPEED_PX_PER_FRAME;
      holdFrame = requestAnimationFrame(step);
    };
    holdFrame = requestAnimationFrame(step);
  }, HOLD_DELAY_MS);
}

function stopHold() {
  if (holdTimeout !== null) {
    clearTimeout(holdTimeout);
    holdTimeout = null;
  }
  if (holdFrame !== null) {
    cancelAnimationFrame(holdFrame);
    holdFrame = null;
  }
}

// A click on either side's button: a page that way while the grid can scroll there, and at
// the period's end a move of the period a quarter that way. The second click of a double
// click goes on to that end of the period instead (UI-26): its first click has already
// paged, or at the end moved the period, so a double click never moves the period on its own
// and never moves it twice (docs/decisions/0041). A click from the keyboard counts no clicks
// and pages. The click that ends a hold is none of these, though the hold may have scrolled
// to the end and the arrow become the period's button under the pointer: releasing it moves
// nothing, and the click after it is a single one (clickEndedHold).
function sideClick(direction: 1 | -1, event: MouseEvent) {
  if (holdEngaged) {
    holdEngaged = false;
    clickEndedHold = true;
    return;
  }
  const afterHold = clickEndedHold;
  clickEndedHold = false;
  if (event.detail >= 2 && !afterHold) scrollToEnd(direction);
  else if (direction === 1 ? canScrollRight.value : canScrollLeft.value) scrollByPage(direction);
  else stepPeriod(direction);
}

// At the period's end: the period moves a quarter that way and renders with the days in view
// where they were (docs/decisions/0040), then the grid scrolls on a page into the days it
// added, as a click of the arrow does anywhere else, rather than a click that loads three
// months and shows nothing new (docs/decisions/0041). The page is the arrow's own, so the two
// never drift apart. nextTick waits for the new period's render and the scroll written after
// it (the period watchers below).
async function stepPeriod(direction: 1 | -1) {
  emit("move-period", direction);
  await nextTick();
  scrollByPage(direction);
}

// Where the view goes when the period changes, said by HomeView just before it changes it:
// "keep" the days in view where they were on screen, the scroll moving by the days the
// period's start moved (an edge step, UI-23, which then scrolls on: stepPeriod); or a day,
// centered or at the left edge of the day area (a find, UI-27, Find today's included).
let nextPlace: PeriodPlace = "keep";
// The scroll position the new period is rendered for, between the two watchers below.
let periodLeft: number | null = null;

/** Where the view goes for the next change of period (see nextPlace). */
function placeNextPeriod(place: PeriodPlace) {
  nextPlace = place;
  // A change of period leaves the last find's pulse unasked for: one waiting on a load is
  // dropped, and one running is over, since a period without what it pulses would remove it
  // before its end lowered the key, and the key would play it again once that was back
  // (docs/decisions/0043). A find pulses again just after (pulseFind).
  pulsePending = null;
  findPulse.value = 0;
}

// A change of period renders once (docs/decisions/0040): the scroll position it goes to is
// worked out before the render, from the scroll and width read while the layout is still
// clean, and the month window set for it, so the render draws the months that will be in
// view. Written after, once the content box has its new width to scroll in.
watch(
  () => props.period,
  (next, prev) => {
    const place = nextPlace;
    nextPlace = "keep";
    const container = containerRef.value;
    if (!container) return;
    const width = container.clientWidth;
    let left = container.scrollLeft - daysBetween(prev.from, next.from) * COL_W;
    if (place !== "keep") left = dayLeft(daysBetween(next.from, place.day), place.at, width);
    periodLeft = Math.max(0, Math.min(left, nameW + days.value.length * COL_W - width));
    updateDayWindow(periodLeft, width);
  },
);
watch(
  () => props.period,
  () => {
    const container = containerRef.value;
    if (!container || periodLeft === null) return;
    container.scrollLeft = periodLeft;
    updateViewYear(periodLeft, container.clientWidth);
    periodLeft = null;
    // The content box changed width with the period, whether or not the scroll moved, and a
    // scroll that did not move fires no event to say so.
    updateScrollButtons();
  },
  { flush: "post" },
);

// Puts the view at `left` in a scroller `width` wide: the month window first, then the scroll.
function placeView(left: number, width: number) {
  updateDayWindow(left, width);
  updateViewYear(left, width);
  const container = containerRef.value;
  if (container) container.scrollLeft = left;
}

// ---- Days and columns ------------------------------------------------------------------

// region/country code -> display name, e.g. "CH-ZH" -> "Zürich", "CH" -> "Switzerland".
// Comes from the people payload rather than config: it covers wherever the team is now,
// which is also the only place holidays are stored for. The people store's
// reconcilePeople keeps the labels object's identity across a refetch that changed
// nothing, so this only ever recomputes when the labels genuinely changed.
const regionLabels = computed(() => new Map(Object.entries(peopleRegionLabels.value)));

const days = computed(() => {
  const weekdayFmt = new Intl.DateTimeFormat(navigator.language, { weekday: "short" });
  // Only 7 distinct labels exist, so format each weekday once and index by getDay()
  // instead of paying an Intl format call per day. January 2023 starts on a Sunday,
  // matching getDay()'s Sunday-is-0 indexing.
  const weekdayLabels = Array.from({ length: 7 }, (_, weekday) =>
    weekdayFmt.format(new Date(2023, 0, 1 + weekday)),
  );
  // Midday, not midnight: where a DST jump lands on 00:00 (America/Santiago, Asia/Beirut)
  // that midnight doesn't exist, so `d` gets pushed to 01:00 and setDate keeps it there for
  // the rest of the period. Against a midnight `end` that silently drops its last day.
  const start = parse(props.period.from);
  start.setHours(12);
  const end = parse(props.period.to);
  end.setHours(12);
  const todayIso = today();

  const result = [];
  for (const d = start; d <= end; d.setDate(d.getDate() + 1)) {
    const iso = toIso(d);
    result.push({
      iso,
      year: d.getFullYear(),
      month: d.getMonth(),
      dayNum: d.getDate(),
      isWeekend: d.getDay() === 0 || d.getDay() === 6,
      isToday: iso === todayIso,
      weekdayLabel: weekdayLabels[d.getDay()],
    });
  }
  return result;
});

const dayIndex = computed(() => dayIndexOf(days.value));
const todayIdx = computed(() => days.value.findIndex((day) => day.isToday));
const contentWidth = computed(() => dayAreaCss(days.value.length * COL_W));

// A month names its year on each January and on the period's first month, which is where
// the year changes or is not yet said (docs/decisions/0039): a third header row for years
// would change the geometry everywhere. Every month names it in its tooltip, so which year a
// month is in never needs a scroll back to its January (docs/decisions/0042).
const monthGroups = computed(() => {
  const fmt = new Intl.DateTimeFormat(navigator.language, { month: "long" });
  const fmtWithYear = new Intl.DateTimeFormat(navigator.language, {
    month: "long",
    year: "numeric",
  });
  const groups: {
    month: number;
    iso: string;
    label: string;
    monthYear: string;
    start: number;
    span: number;
  }[] = [];

  days.value.forEach((day, index) => {
    const current = groups[groups.length - 1];
    if (current?.month === day.month) {
      current.span++;
    } else {
      const first = new Date(day.year, day.month, 1);
      const monthYear = fmtWithYear.format(first);
      groups.push({
        month: day.month,
        iso: day.iso,
        label: index === 0 || day.month === 0 ? monthYear : fmt.format(first),
        monthYear,
        start: index,
        span: 1,
      });
    }
  });

  return groups;
});

// Each day's month, as an index into monthGroups: what the day window below works in.
const monthOfDay = computed(() =>
  monthGroups.value.flatMap((group, month) => Array<number>(group.span).fill(month)),
);

// The months whose labels, day headers and day columns exist in the DOM: those in view and
// one either side, so that the number of days shown costs the DOM nothing
// (docs/decisions/0039). Months rather than days, like the row window's overscan: a scroll
// re-renders nothing until a month boundary crosses the edge of the view, and then the
// window moves a month. The rows' segments are not windowed by day: a run is one element
// however long, where a day is a header cell and a column.
const firstMonth = ref(0);
const lastMonth = ref(0);

// For the view at `left` in a scroller `width` wide, the grid's own by default.
function updateDayWindow(left?: number, width?: number) {
  const container = containerRef.value;
  const months = monthOfDay.value;
  if (!container || months.length === 0) return;
  left ??= container.scrollLeft;
  width ??= container.clientWidth;
  const clamp = (dayIdx: number) => Math.min(months.length - 1, Math.max(0, dayIdx));
  const first = clamp(Math.floor(left / COL_W));
  const last = clamp(Math.floor((left + width - nameW) / COL_W));
  // A ref set to the value it holds triggers nothing, so most scroll events end here.
  firstMonth.value = Math.max(0, months[first]! - 1);
  lastMonth.value = Math.min(monthGroups.value.length - 1, months[last]! + 1);
}

const renderedMonths = computed(() =>
  monthGroups.value.slice(firstMonth.value, lastMonth.value + 1),
);

const renderedDays = computed(() => {
  const months = renderedMonths.value;
  if (months.length === 0) return [];
  const last = months.at(-1)!;
  const result: number[] = [];
  for (let i = months[0]!.start; i < last.start + last.span; i++) result.push(i);
  return result;
});

// The year in view, shown in the grid's corner (UI-28) and told to HomeView, where a month
// Find date is given without a year is in it (UI-25): that of the day at the center of the day
// area in view. Set and emitted only when it changes, which a scroll seldom does, so the grid
// renders again only then. Not the year last found: a period spans two years, and after Find
// today or an edge step the find no longer describes the view (docs/decisions/0039).
const viewYear = ref(Number(today().slice(0, 4)));

// For the view at `left` in a scroller `width` wide, the grid's own by default.
function updateViewYear(left?: number, width?: number) {
  const container = containerRef.value;
  if (!container || days.value.length === 0) return;
  left ??= container.scrollLeft;
  width ??= container.clientWidth;
  const center = Math.floor((left + (width - nameW) / 2) / COL_W);
  const year = days.value[Math.min(days.value.length - 1, Math.max(0, center))]!.year;
  if (year === viewYear.value) return;
  viewYear.value = year;
  emit("view-year", year);
}

const holidayMap = computed(() => {
  const map = new Map<string, BankHolidayDto[]>();
  for (const h of props.holidays) {
    const entries = map.get(h.date) ?? [];
    entries.push(h);
    map.set(h.date, entries);
  }
  return map;
});

// Everything a day contributes to the rendering - the weekend/holiday background, the
// month-boundary side border, the header's tooltip and click affordance - resolved once
// per day here rather than per row or per render. Recomputed only when the period, the
// holidays or the region labels change; the header cells and body columns memo on each
// day's object, so a render of the grid for any other reason never revisits the period's
// days.
const dayRenderInfo = computed(() =>
  days.value.map((day) => {
    const clickable = editableHoliday(day.iso) || canAddHoliday(day.iso);
    // Text in a holiday's header is ink, today's date included: on the holiday's tint the
    // secondary gray and today's red fall short of 4.5:1 (UI-13, docs/decisions/0025).
    // Today is still told by its outline there, and by the weight of its weekday.
    const holiday = holidayMap.value.has(day.iso);
    let weekdayClass = day.isToday ? "text-today font-semibold" : "text-secondary";
    if (holiday) weekdayClass = day.isToday ? "text-ink font-semibold" : "text-ink";
    return {
      dayNumClass: day.isToday && !holiday ? "text-today" : "text-ink",
      weekdayClass,
      headerClass:
        `${dayHeaderClass(day, "bg-background")} ${columnSideBorderClass(day)}` +
        (clickable ? " cursor-pointer hover:underline" : ""),
      headerTitle: headerTitle(day),
      columnClass: `${dayHeaderClass(day)} ${columnSideBorderClass(day)}`,
      holidayTitle: holidayName(day.iso),
    };
  }),
);

// ---- Rows and segments -----------------------------------------------------------------

// personId -> that person's absences, flat and in props order. Each person's array keeps
// its previous identity while its contents are element-identical. That works because
// HomeView never mutates DTOs in place: a save patches in one replaced object, and a
// background refetch reconciles unchanged DTOs back to their previous objects (see
// lib/reconcile.ts). Identity per person's array is what the segment cache below
// compares, so this is what makes one changed absence rebuild one row.
let prevAbsencesByPerson = new Map<number, AbsenceDto[]>();

const absencesByPerson = computed(() => {
  const grouped = new Map<number, AbsenceDto[]>();
  for (const a of props.absences) {
    const list = grouped.get(a.personId);
    if (list) list.push(a);
    else grouped.set(a.personId, [a]);
  }
  for (const [personId, list] of grouped) {
    const prev = prevAbsencesByPerson.get(personId);
    if (prev && sameList(prev, list)) grouped.set(personId, prev);
  }
  prevAbsencesByPerson = grouped;
  return grouped;
});

const NO_SEGMENTS: AbsenceSegment[] = [];

// Segments are cached per person and computed on demand, so only the people in the
// window ever pay for theirs, and a person keeps the same segments array - which the row
// v-memo compares - while the absences it was built from match by identity (see
// absencesByPerson) and their home region hasn't moved. A changed name can't stale an
// entry, but a changed region can: it decides which bank holidays paint as the person's
// own (see absenceSegments.ts's `painted`), so it's part of what makes an entry valid.
// Entries for people currently filtered out or scrolled away are kept; the ceiling is the
// whole roster, which is what's in memory anyway. A period change swaps the days every
// entry was built against, so it drops the whole cache - which also stops it pinning the
// previous period's absences. Holidays loading or changing does the same: which days count
// as someone's own holiday is baked into every cached entry, and there are few enough
// people that clearing everyone's beats tracking per-entry whether their own region was
// touched.
interface SegmentCacheEntry {
  segments: AbsenceSegment[];
  /** undefined when the person had no absences at all - still a valid, comparable input. */
  sourceAbsences: AbsenceDto[] | undefined;
  homeCity: string | null;
}
const segmentCache = new Map<number, SegmentCacheEntry>();
watch(days, () => segmentCache.clear(), { flush: "sync" });
watch(holidayMap, () => segmentCache.clear(), { flush: "sync" });

function segmentsFor(personId: number, homeCity: string | null): AbsenceSegment[] {
  const source = absencesByPerson.value.get(personId);
  const entry = segmentCache.get(personId);
  if (entry && entry.sourceAbsences === source && entry.homeCity === homeCity)
    return entry.segments;
  const segments = source
    ? segmentsForPerson(source, days.value, dayIndex.value, homeCity, holidayMap.value)
    : NO_SEGMENTS;
  segmentCache.set(personId, { segments, sourceAbsences: source, homeCity });
  return segments;
}

const personById = computed(() => new Map(props.people.map((person) => [person.id, person])));

// Every row in display order, without their segments: index math and two map lookups per
// person, so a sort-mode change stays cheap no matter how big the team is. Which of these
// are actually rendered is decided by the window below.
const rows = computed(() => {
  const myId = personStore.person?.id;
  return props.order.map((personId) => {
    const person = personById.value.get(personId)!;
    return {
      person,
      isMine: person.id === myId,
      // Code shown on the row itself (compact enough for the widened name column); the
      // full label is only surfaced on hover, via the title.
      regionCode: person.homeCity,
      regionLabel: person.homeCity
        ? (regionLabels.value.get(person.homeCity) ?? person.homeCity)
        : null,
    };
  });
});

// The rows that exist in the DOM: those within the scrolled-to part of the body, plus
// OVERSCAN either side. Everything that scales with the team - style, layout, paint, hit
// testing - scales with this instead, which is bounded by the viewport.
const windowStart = ref(0);
const windowEnd = ref(0);

function updateWindow() {
  const container = containerRef.value;
  if (!container) return;
  const first = Math.floor(container.scrollTop / ROW_H);
  const last = Math.ceil((container.scrollTop + container.clientHeight - HEADER_H) / ROW_H);
  // The overscan is slack, not a margin to maintain: as long as every visible row is
  // already rendered the window stays put, so a scroll re-renders nothing until it has
  // eaten through the overscan on one side. Then the window jumps to re-centre.
  if (first >= windowStart.value && last <= windowEnd.value) return;
  windowStart.value = first - OVERSCAN;
  windowEnd.value = last + OVERSCAN;
}

// Handed to the template in person-id order, not display order: a row's place on screen
// is its transform, so DOM order is free to stay put, and a fixed order is what keeps the
// keyed v-for from moving row elements around to mirror a sort. With it, a reorder
// changes 27 transforms; without it, Vue would also re-insert 27 rows of segments.
const visibleRows = computed(() => {
  const all = rows.value;
  const start = Math.max(0, windowStart.value);
  const end = Math.min(all.length - 1, windowEnd.value);
  const result = [];
  for (let i = start; i <= end; i++) {
    const row = all[i]!;
    result.push({
      ...row,
      segments: segmentsFor(row.person.id, row.person.homeCity),
      top: rowY(i),
    });
  }
  return result.sort((a, b) => a.person.id - b.person.id);
});

const mineTop = computed(() => {
  const index = rows.value.findIndex((row) => row.isMine);
  return index === -1 ? null : rowY(index);
});

// Find me's pulse cut short by its row going, before its animation could end and lower the
// key (minePulse, docs/decisions/0043): the own row's overlay is drawn on this condition.
watch(
  () => !props.loading && mineTop.value !== null,
  (shown) => {
    if (!shown) minePulse.value = 0;
  },
);

// The hover overlays and tooltip are set imperatively from mouse/scroll events (see
// setHover), so they don't react on their own when the data under a stationary pointer
// changes: a search narrowing `rows`, or a save/delete changing which absences a hovered
// cell holds. This replays the last pointer position whenever either can have changed,
// forcing setHover past its "nothing moved" short-circuit so the title and highlight
// catch up. Doesn't fire on every keystroke's grid update alone - only when the set of
// rows or their absences actually changes.
watch([rows, () => props.absences], () => {
  if (Number.isNaN(lastClientX)) return;
  hoverDay = Number.NaN;
  hoverRow = Number.NaN;
  setHover(locate(lastClientX, lastClientY));
});

// How many rows fit in the visible container. Backs the loading skeleton's row count
// (filling the same space, since a team's size isn't known yet while it loads) and the
// body's minimum height, so a small team's stripes and day columns still run to the
// bottom of the container instead of stopping at the last person.
const rowCapacity = ref(0);
let resizeObserver: ResizeObserver | null = null;
let measureScheduled = false;

function updateRowCapacity() {
  const container = containerRef.value;
  if (!container) return;
  rowCapacity.value = Math.max(0, Math.floor((container.clientHeight - HEADER_H) / ROW_H));
}

// Coalesces bursts of resize callbacks (a window drag-resize fires many a second) down to
// one measurement per animation frame, run after the current task rather than inline so
// the read doesn't force a layout in the middle of whatever triggered it.
function scheduleRowCapacityUpdate() {
  if (measureScheduled) return;
  measureScheduled = true;
  requestAnimationFrame(() => {
    measureScheduled = false;
    updateRowCapacity();
    updateWindow();
    updateDayWindow();
    updateViewYear();
    // Piggybacks on the same pass: a resize changes how far the grid can scroll without
    // necessarily moving scrollLeft, which the scroll listener alone wouldn't catch.
    updateScrollButtons();
  });
}

// At least one row even before the first measurement lands, so the skeleton never
// flashes empty.
const skeletonRowCount = computed(() => Math.max(1, rowCapacity.value));

const bodyHeight = computed(
  () =>
    Math.max(props.loading ? skeletonRowCount.value : rows.value.length, rowCapacity.value) * ROW_H,
);

// ---- Styling helpers -------------------------------------------------------------------

// Weekends and holidays keep their own opaque tint regardless of row, since those already
// mark the column and shouldn't be muddied by the row's own background. Everywhere else
// this returns nothing (plainBackground's default): the column stays transparent and lets
// the body's zebra stripes (see the CSS at the bottom of this file) show through.
//
// The day header is the one caller that wants an explicit opaque background of its own
// (plainBackground passed as 'bg-background'): it's sticky and has content scrolling
// underneath it.
function dayHeaderClass(day: { iso: string; isWeekend: boolean }, plainBackground = "") {
  if (holidayMap.value.has(day.iso)) return "bg-holiday";
  if (day.isWeekend) return "bg-surface";
  return plainBackground;
}

// Every day gets a real left border: the column-axis equivalent of the row lines, and
// using left rather than right avoids doubling up with the month-boundary border (each
// divider has exactly one owner, the column to its right). Month starts get a thicker,
// stronger-colored version so the grouping still stands out from the day-to-day lines.
// Today's outline (see the template) is drawn over its column's divider, so today needs
// no special case here.
function columnSideBorderClass(day: { dayNum: number }): string {
  return day.dayNum === 1 ? "border-l-2 border-l-border" : "border-l border-border";
}

function holidayName(iso: string): string {
  const entries = holidayMap.value.get(iso);
  if (!entries) return "";
  return entries
    .map((e) => `${e.name} (${regionLabels.value.get(e.region) ?? e.region})`)
    .join(", ");
}

// Only offered when there's exactly one manually-added holiday on that day, so a click
// never has to guess which of several overlapping holidays you meant to edit.
function editableHoliday(iso: string): BankHolidayDto | undefined {
  const entries = holidayMap.value.get(iso);
  if (!entries || entries.length !== 1) return undefined;
  return entries[0]!.source === "Manual" ? entries[0] : undefined;
}

// A day with no holiday at all can be clicked to add one. A day already carrying a
// Nager-sourced or multiple holidays is left alone, same as editableHoliday above.
function canAddHoliday(iso: string): boolean {
  return !holidayMap.value.has(iso);
}

function headerTitle(day: { iso: string }): string {
  const holiday = holidayName(day.iso);
  if (editableHoliday(day.iso)) return `${holiday} (click to edit)`;
  if (canAddHoliday(day.iso)) return "Click to add bank holiday";
  return holiday;
}

function handleHeaderClick(day: { iso: string }) {
  const holiday = editableHoliday(day.iso);
  if (holiday) {
    emit("edit-holiday", holiday);
    return;
  }
  if (canAddHoliday(day.iso)) {
    emit("add-holiday", day.iso);
  }
}

function emptyCellTitle(canAdd: boolean, holidayTitle: string): string {
  if (!canAdd) return holidayTitle;
  return holidayTitle ? `${holidayTitle} (click to add absence)` : "Click to add absence";
}
</script>

<style scoped>
/* Zebra striping is a repeating gradient rather than a background per row: rows are
   positioned by transform at multiples of the row height (--row-h, set on the scroller
   from lib/gridGeometry.ts), so the stripe under row n is the band at n * --row-h
   whatever order the rows are in. */
.calendar-body {
  background: repeating-linear-gradient(
    to bottom,
    var(--color-background) 0 var(--row-h),
    var(--color-row-alt) var(--row-h) calc(var(--row-h) * 2)
  );
}

/* Row dividers, same trick: one gradient over the whole body instead of a border on every
   cell. Sits above the day columns so a weekend's tint doesn't hide the line. */
.calendar-lines {
  background: repeating-linear-gradient(
    to bottom,
    transparent 0 calc(var(--row-h) - 1px),
    var(--color-border) calc(var(--row-h) - 1px) var(--row-h)
  );
}

/* The names column is one solid color, not striped, so it reads as a list beside the grid
   and not as its first column. Being opaque it hides the dividers above, so it carries
   the same gradient over its own fill and the lines run on across it. */
.calendar-names {
  background:
    repeating-linear-gradient(
      to bottom,
      transparent 0 calc(var(--row-h) - 1px),
      var(--color-border) calc(var(--row-h) - 1px) var(--row-h)
    ),
    var(--color-sidebar);
}

/* Size, layout and paint containment: a row's box is known (full width, fixed height), so
   the browser never has to look inside one row to lay out or paint another. */
.calendar-row {
  contain: strict;
}

.calendar-hover {
  background: color-mix(in srgb, var(--color-ink) 8%, transparent);
}

/* styles/theme.spec.ts reads the percentage here, to hold the text and the fills under this
   tint to UI-13 as they are drawn: keep it in this form, or that test fails. 4%, not more:
   where a run of the viewer's own crosses another region's holiday the tint darkens both,
   and at 6% Vacation and Other fell under 3:1 there in dark mode (docs/decisions/0026). */
.calendar-mine {
  background: color-mix(in srgb, var(--color-ink) 4%, transparent);
}

/* Find me's pulse (docs/decisions/0036), and a find's (docs/decisions/0041,
   docs/decisions/0042): the hover's tint fading in and out twice in one second, under the
   three flashes a second WCAG 2.3.1 allows, and on a row, a column, a label or the corner's
   year, too small a share of the screen to count as a flash at all. Removed when it ends;
   never started under reduced motion (scrollToMine, pulseFind). */
.calendar-mine-pulse,
.calendar-find-pulse {
  opacity: 0;
  animation: calendar-mine-pulse 1s ease-in-out;
}
@keyframes calendar-mine-pulse {
  0%,
  50%,
  100% {
    opacity: 0;
  }
  25%,
  75% {
    opacity: 1;
  }
}

/* Under forced colors the tint is dropped with every other author background, so the row
   is outlined in a system color instead (UI-13, docs/decisions/0025). Inset, so the line
   stays on the row and does not cover its neighbours' fills. */
@media (forced-colors: active) {
  .calendar-mine {
    outline: 2px solid Highlight;
    outline-offset: -2px;
  }
}

/* The resize grip is a wide-ish hit target with a hairline of feedback: the line marks the
   edge being dragged without the grip itself having to be that visible at rest. Drawn on
   top of the column's own right-hand divider (the corner cell's shadow) rather than beside
   it, so the column doesn't shift by a pixel when the line appears. */
/* The grid itself scrolls, so without this a touch drag on the grip would be claimed as a
   pan of the scroller and cancel the resize before it starts. */
.calendar-resizer {
  touch-action: none;
}

.calendar-resizer::after {
  content: "";
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 2px;
  background: var(--color-ink);
  opacity: 0;
  transition: opacity var(--default-transition-duration) var(--default-transition-timing-function);
}

.calendar-resizer:hover::after,
.calendar-resizer:active::after {
  opacity: 1;
}

/* Name cells keep their `draggable` attribute and their grab cursor when reordering is
   off (see handleDragStart's comment). Both affordances are withdrawn here instead, where
   the browser applies them to the existing DOM without Vue patching anything. visibility
   rather than display for the grip, so the name column doesn't reflow as you start and
   stop typing - and, unlike opacity, it also takes the grip out of hit-testing, so its
   "Drag to reorder" tooltip goes quiet with it. */
.reorder-off .calendar-name {
  cursor: default;
}

/* Set by startPan for the length of a middle-button drag. On every descendant too, or the
   cell under the cursor would show its own pointer or grab cursor instead. */
.calendar-panning,
.calendar-panning :deep(*) {
  cursor: grabbing;
}

.reorder-off .drag-grip {
  visibility: hidden;
}
</style>
