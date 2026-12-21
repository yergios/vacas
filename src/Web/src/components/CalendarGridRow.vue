<template>
  <div
    v-for="segment in segments"
    :key="segment.start"
    class="absolute top-0"
    :class="
      segment.painted
        ? [
            ABSENCE_FILL_CLASS[segment.type],
            segment.partDay ? 'absence-hatch' : undefined,
            segment.cutBefore ? 'cut-before' : undefined,
            segment.cutAfter ? 'cut-after' : undefined,
          ]
        : undefined
    "
    :style="{
      left: dayAreaCss(dayX(segment.start) + DIVIDER_W),
      width: `${(segment.end - segment.start + 1) * COL_W - DIVIDER_W}px`,
      height: `${ROW_H - DIVIDER_W}px`,
    }"
    role="gridcell"
    :aria-label="absenceTooltip(person, segment.absences, isMine, homeTimeZone, segment)"
  />
</template>

<script setup lang="ts">
import { type AbsenceSegment, absenceTooltip } from "@/lib/absenceSegments";
import { COL_W, DIVIDER_W, ROW_H, dayAreaCss, dayX } from "@/lib/gridGeometry";
import { ABSENCE_FILL_CLASS } from "@/types/absence";
import type { PersonDto } from "@/types/person";

// The segments of one calendar row, split out of CalendarGrid for one reason: a component
// boundary is what lets Vue skip them. The grid positions rows by transform on its own
// element; when only the order changes, every prop here is identical by identity and Vue
// doesn't re-render a single segment. Inlined in the grid's v-for, the same reorder would
// re-diff every segment of every row in view.
//
// A segment is inset by the divider width so it sits inside its column's left line and
// above the row's line. It holds no text: its color says the type and its hatch that it
// takes part of the day (docs/decisions/0023), and the accessible name is where the type
// is still said in words.
defineProps<{
  person: PersonDto;
  segments: AbsenceSegment[];
  isMine: boolean;
  homeTimeZone: string | undefined;
}>();
</script>

<style scoped>
/* A run the period's edge cuts fades toward that edge, saying the absence goes on beyond it
   (docs/decisions/0039); its accessible name and tooltip say so in words. A mask rather than
   a gradient fill, so a hatch fades as a solid fill does, and the row's stripe shows through
   the faded part as through a hatch's gaps. Over two days, and never quite to nothing, so a
   one-day run still reads as an absence. Its faded end is the one fill UI-13 lets fall under
   3:1 (docs/decisions/0040). */
.cut-before {
  mask-image: linear-gradient(to right, rgb(0 0 0 / 0.2), #000 56px);
}
.cut-after {
  mask-image: linear-gradient(to left, rgb(0 0 0 / 0.2), #000 56px);
}
.cut-before.cut-after {
  mask-image: linear-gradient(
    to right,
    rgb(0 0 0 / 0.2),
    #000 56px,
    #000 calc(100% - 56px),
    rgb(0 0 0 / 0.2)
  );
}
/* Under forced colors a fill is drawn whole in its system color, as UI-13 asks of every one:
   a fade there would take the run toward the background it must stand out from. */
@media (forced-colors: active) {
  .cut-before,
  .cut-after {
    mask-image: none;
  }
}
</style>
