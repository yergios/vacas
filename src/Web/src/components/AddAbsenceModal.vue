<template>
  <AppModal :title="modalTitle" @close="$emit('close')">
    <div v-if="view === 'list'" class="flex flex-col gap-2">
      <p class="text-sm text-secondary mb-1">
        {{ formatLongDate(props.dayAbsences[0]!.startDate) }}
        <span v-if="configStore.config">({{ configStore.config.homeTimeZone }})</span>
      </p>

      <div
        v-for="a in props.dayAbsences"
        :key="a.id"
        role="button"
        tabindex="0"
        class="flex items-center justify-between gap-2 border border-border rounded-control px-3 py-2 hover:bg-surface transition-colors text-left cursor-pointer"
        @click="openForEdit(a)"
        @keydown.enter="openForEdit(a)"
      >
        <span class="truncate text-sm">
          {{ formatTimeRange(a.startTime, a.endTime)
          }}<span v-if="a.note" class="text-secondary"> · {{ a.note }}</span>
        </span>
        <!-- A word, not a x: the window's own x is the only one in it, and closes it. Named
             by the times it deletes, since every row's button reads "Delete" and the times
             are what tell a day's absences apart. -->
        <button
          type="button"
          :aria-label="`Delete ${formatTimeRange(a.startTime, a.endTime)}`"
          class="shrink-0 text-xs font-semibold text-error hover:underline disabled:opacity-40"
          :disabled="deletingId !== null"
          @click.stop="deleteFromList(a)"
        >
          Delete
        </button>
      </div>

      <button
        type="button"
        class="text-sm text-ink font-semibold underline text-left mt-1"
        @click="openForAdd"
      >
        + Add another for this day
      </button>

      <AppAlert v-if="error" class="mt-1">
        {{ error }}
      </AppAlert>
    </div>

    <div v-else class="form-grid">
      <label for="absenceType"
        >Type<span class="required-mark" data-tooltip="Required">*</span></label
      >
      <!-- The swatch is how this absence will be drawn on the calendar: the type's color,
           hatched for part of a day. It is where the colors are learned, so it follows the
           type as it changes. -->
      <div class="flex items-center gap-2">
        <select id="absenceType" v-model="type" class="field flex-1 min-w-0">
          <option v-for="t in ABSENCE_TYPES" :key="t" :value="t">
            {{ ABSENCE_TYPE_LABEL[t] }}
          </option>
        </select>
        <span
          class="shrink-0 w-6 h-6 rounded-control"
          :class="[ABSENCE_FILL_CLASS[type], showTimeFields ? 'absence-hatch' : undefined]"
          aria-hidden="true"
        />
      </div>

      <template v-if="!showTimeFields">
        <label for="absenceStart"
          >Start date<span class="required-mark" data-tooltip="Required">*</span></label
        >
        <input id="absenceStart" v-model="startDate" type="date" class="field justify-self-start" />

        <label for="absenceEnd"
          >End date<span class="required-mark" data-tooltip="Required">*</span></label
        >
        <input id="absenceEnd" v-model="endDate" type="date" class="field justify-self-start" />
      </template>

      <template v-else>
        <label for="apptDate"
          >When?<span class="required-mark" data-tooltip="Required">*</span></label
        >
        <div class="flex flex-col items-start gap-1">
          <input id="apptDate" v-model="apptDate" type="date" class="field" />
          <p class="text-xs text-secondary">{{ formatLongDate(apptDate) }}</p>
        </div>

        <!-- The zone after each time, not in its label, so the label column stays as narrow
             as its words (UI-6). Out of the label, it is no longer read with the field, so
             each field is described by it. -->
        <label for="apptStart"
          >Start time<span class="required-mark" data-tooltip="Required">*</span></label
        >
        <div class="flex items-center gap-2">
          <input
            id="apptStart"
            v-model="apptStartTime"
            type="time"
            aria-describedby="apptStartZone"
            class="field"
          />
          <span id="apptStartZone" class="text-xs text-secondary">{{
            configStore.config?.homeTimeZone
          }}</span>
        </div>

        <label for="apptEnd"
          >End time<span class="required-mark" data-tooltip="Required">*</span></label
        >
        <div class="flex items-center gap-2">
          <input
            id="apptEnd"
            v-model="apptEndTime"
            type="time"
            aria-describedby="apptEndZone"
            class="field"
          />
          <span id="apptEndZone" class="text-xs text-secondary">{{
            configStore.config?.homeTimeZone
          }}</span>
        </div>
      </template>

      <label for="absenceNote">Note</label>
      <textarea
        id="absenceNote"
        v-model="note"
        rows="3"
        maxlength="500"
        placeholder="e.g. Traveling to see family, back to full availability the following Monday."
        class="field resize-y w-full"
      />
    </div>

    <template v-if="view === 'form'" #footer>
      <AppAlert v-if="error" class="mb-3">
        {{ error }}
      </AppAlert>
      <div class="form-actions">
        <button
          v-if="isEditing"
          type="button"
          class="btn btn-destructive"
          :disabled="submitting || deleting"
          @click="handleDelete"
        >
          {{ deleting ? "Deleting…" : "Delete" }}
        </button>
        <button type="button" class="btn" @click="$emit('close')">Cancel</button>
        <!-- Wrapper carries the tooltip: a disabled button fires no pointer events, so the
             explanation of why it's disabled would never be readable on the button itself. -->
        <span
          class="inline-flex"
          :data-tooltip="
            canSubmit
              ? undefined
              : onWeekend
                ? 'An absence can\'t start or end on a weekend.'
                : showTimeFields
                  ? 'Set a day and a valid time range first.'
                  : 'Set a valid start and end date first.'
          "
        >
          <button
            type="button"
            class="btn btn-default"
            :disabled="!canSubmit || submitting || deleting"
            @click="submit"
          >
            {{ submitting ? "Saving…" : isEditing ? "Save changes" : "Add absence" }}
          </button>
        </span>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";

import { createAbsence, deleteAbsence, updateAbsence } from "@/api/absences";
import AppAlert from "@/components/AppAlert.vue";
import AppModal from "@/components/AppModal.vue";
import {
  formatLongDate,
  formatTimeRange,
  isWeekend,
  nextWorkingDay,
  toApiTime,
  toDisplayTime,
  today,
} from "@/lib/dates";
import { useConfigStore } from "@/stores/config";
import {
  ABSENCE_FILL_CLASS,
  ABSENCE_TYPES,
  ABSENCE_TYPE_LABEL,
  type AbsenceDto,
  type AbsenceType,
} from "@/types/absence";

const props = withDefaults(
  defineProps<{
    initialDate?: string | null;
    /** The viewer's own absences already on the clicked day, in list order. Decides which
     * sub-view the modal opens into: none -> straight to the add form; one -> straight to
     * the edit form for it, whatever its type; two or more (only possible when several
     * time-based absences share a day, see CalendarGrid.vue's mutual-exclusivity note) ->
     * the list below. */
    dayAbsences?: AbsenceDto[];
  }>(),
  {
    initialDate: null,
    dayAbsences: () => [],
  },
);

const emit = defineEmits<{
  close: [];
  saved: [absence: AbsenceDto];
  deleted: [id: number];
}>();

const configStore = useConfigStore();

// Callers already tend to load this on mount too, but nothing guarantees this modal isn't
// the first thing on screen to need it, so it fetches its own copy. loadOnce() dedupes
// against any already-in-flight or cached request, so this never costs a second round trip.
onMounted(() => {
  configStore.loadOnce().catch((error: unknown) => {
    console.error("ERROR => Failed to load app config:", error);
  });
});

type ModalView = "list" | "form";

// Starts in "list" only when there's genuinely a choice to make; none or exactly one
// absence skips straight to the one meaningful view.
const view = ref<ModalView>(props.dayAbsences.length >= 2 ? "list" : "form");

// The absence currently being edited by the form, or null while adding. Can change during
// the modal's lifetime (a list row click, or "add another"), unlike the old singular
// `absence` prop this replaces.
const editingAbsence = ref<AbsenceDto | null>(
  props.dayAbsences.length === 1 ? props.dayAbsences[0]! : null,
);
const isEditing = computed(() => editingAbsence.value !== null);

const modalTitle = computed(() => {
  if (view.value === "list") return "Choose an absence";
  return isEditing.value ? "Edit absence" : "Add absence";
});

const startDate = ref("");
const endDate = ref("");
const type = ref<AbsenceType>("Vacation");
const note = ref("");
const apptDate = ref("");
const apptStartTime = ref("");
const apptEndTime = ref("");
const error = ref<string | null>(null);
const submitting = ref(false);
const deleting = ref(false);
// The list view's own delete, distinct from `deleting` above: an id rather than a bool
// since it must identify which row is disabled, and null rather than a set since only one
// row can ever be in flight (every button but the one clicked is already disabled by it).
const deletingId = ref<number | null>(null);

// Whether the day/time fields (rather than the start/end date fields) are the ones in
// play right now: PartOfDay is the one time-based type (docs/decisions/0033).
const showTimeFields = computed(() => type.value === "PartOfDay");

// Re-seeds every form field from scratch, since editingAbsence can now change mid-lifecycle
// (openForEdit/openForAdd below) instead of being fixed for the modal's whole lifetime.
function seedFormFrom(absence: AbsenceDto | null) {
  // A new one opened on a weekend, from the toolbar, starts on the next weekday rather than
  // on a day the form would refuse (docs/decisions/0037).
  const fresh = props.initialDate ?? today();
  const day = absence?.startDate ?? (isWeekend(fresh) ? nextWorkingDay(fresh) : fresh);
  startDate.value = absence?.startDate ?? day;
  endDate.value = absence?.endDate ?? day;
  type.value = absence?.type ?? "Vacation";
  note.value = absence?.note ?? "";
  apptDate.value = absence?.startDate ?? day;
  apptStartTime.value = toDisplayTime(absence?.startTime);
  apptEndTime.value = toDisplayTime(absence?.endTime);
  error.value = null;
}

seedFormFrom(editingAbsence.value);

function openForEdit(absence: AbsenceDto) {
  editingAbsence.value = absence;
  seedFormFrom(absence);
  view.value = "form";
}

function openForAdd() {
  editingAbsence.value = null;
  seedFormFrom(null);
  view.value = "form";
}

// Pushing start past the current end date drags end along with it. Otherwise you'd
// end up with an invalid (end < start) range you'd have to notice and fix yourself.
watch(startDate, (newStart) => {
  if (endDate.value < newStart) endDate.value = newStart;
});

// The whole-day and time-based fields are separate refs (see seedFormFrom), so switching
// Type would otherwise strand whatever day the user already entered in the fields that
// just went hidden. Carrying it across keeps the day the user picked instead of silently
// reverting to whatever seedFormFrom started with.
watch(showTimeFields, (nowTimeBased) => {
  if (nowTimeBased) {
    apptDate.value = startDate.value;
  } else {
    startDate.value = apptDate.value;
    endDate.value = apptDate.value;
  }
});

// The calendar never paints a weekend, so no absence starts or ends on one, and the API
// refuses it (ABS-13, docs/decisions/0037). Refused here first, saying why, as an incomplete
// form is. One may still span a weekend.
const onWeekend = computed(() => {
  if (showTimeFields.value) return !!apptDate.value && isWeekend(apptDate.value);
  return (
    (!!startDate.value && isWeekend(startDate.value)) ||
    (!!endDate.value && isWeekend(endDate.value))
  );
});

const canSubmit = computed(() => {
  if (onWeekend.value) return false;
  if (showTimeFields.value) {
    return (
      !!apptDate.value &&
      !!apptStartTime.value &&
      !!apptEndTime.value &&
      apptEndTime.value > apptStartTime.value
    );
  }
  return !!startDate.value && !!endDate.value && endDate.value >= startDate.value;
});

async function submit() {
  if (!canSubmit.value) return;

  error.value = null;
  submitting.value = true;
  try {
    const payload = showTimeFields.value
      ? {
          startDate: apptDate.value,
          endDate: apptDate.value,
          type: type.value,
          note: note.value.trim() || null,
          startTime: toApiTime(apptStartTime.value),
          endTime: toApiTime(apptEndTime.value),
        }
      : {
          startDate: startDate.value,
          endDate: endDate.value,
          type: type.value,
          note: note.value.trim() || null,
          startTime: null,
          endTime: null,
        };
    const saved = isEditing.value
      ? await updateAbsence(editingAbsence.value!.id, payload)
      : await createAbsence(payload);
    emit("saved", saved);
  } catch (err: unknown) {
    console.error("ERROR => Failed to save absence:", err);
    error.value = err instanceof Error ? err.message : "Failed to save absence. Please try again.";
  } finally {
    submitting.value = false;
  }
}

// No confirm() here: opening the edit modal for a specific absence is already a
// deliberate act, so a second "are you sure" would just be extra friction.
async function handleDelete() {
  if (!editingAbsence.value) return;

  error.value = null;
  deleting.value = true;
  try {
    await deleteAbsence(editingAbsence.value.id);
    emit("deleted", editingAbsence.value.id);
  } catch (err: unknown) {
    console.error("ERROR => Failed to delete absence:", err);
    error.value =
      err instanceof Error ? err.message : "Failed to delete absence. Please try again.";
  } finally {
    deleting.value = false;
  }
}

// Closes the whole modal on success, same as the form's own delete above, rather than
// staying open with just that row removed: simpler, and still one click to "quickly
// delete" any one of a day's time-based absences.
async function deleteFromList(absence: AbsenceDto) {
  if (deletingId.value !== null) return;

  error.value = null;
  deletingId.value = absence.id;
  try {
    await deleteAbsence(absence.id);
    emit("deleted", absence.id);
  } catch (err: unknown) {
    console.error("ERROR => Failed to delete absence:", err);
    error.value =
      err instanceof Error ? err.message : "Failed to delete absence. Please try again.";
  } finally {
    deletingId.value = null;
  }
}
</script>
