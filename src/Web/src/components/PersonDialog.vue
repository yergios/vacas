<template>
  <AppModal :title="isEditing ? 'Edit person' : 'Add person'" @close="close">
    <div class="form-grid">
      <!-- Only on create: an update takes the display name, the region and the tags alone. -->
      <template v-if="!isEditing">
        <label for="adminUsername"
          >Username<span class="required-mark" data-tooltip="Required">*</span></label
        >
        <input
          id="adminUsername"
          v-model="form.username"
          type="text"
          maxlength="100"
          placeholder="e.g. jdoe"
          class="field"
        />
        <label for="adminFirstName">First name</label>
        <input
          id="adminFirstName"
          v-model="form.firstName"
          type="text"
          maxlength="100"
          placeholder="e.g. Jane"
          class="field"
        />
        <label for="adminLastName">Last name</label>
        <input
          id="adminLastName"
          v-model="form.lastName"
          type="text"
          maxlength="100"
          placeholder="e.g. Doe"
          class="field"
        />
      </template>
      <label for="adminDisplayName"
        >Display name<span class="required-mark" data-tooltip="Required">*</span></label
      >
      <input
        id="adminDisplayName"
        v-model="form.displayName"
        type="text"
        maxlength="100"
        placeholder="e.g. Jane D."
        class="field"
      />
      <RegionPicker v-model="form.homeCity" id-prefix="admin" />
      <TagPicker v-model="tags" :initial-tag-ids="initialTagIds" id-prefix="admin" />
    </div>

    <template #footer>
      <AppAlert v-if="error" class="mb-3">
        {{ error }}
      </AppAlert>
      <div class="form-actions">
        <button type="button" class="btn" :disabled="submitting" @click="close">Cancel</button>
        <!-- Wrapper carries the tooltip: a disabled button fires no pointer events, so the
             explanation of why it's disabled would never be readable on the button itself. -->
        <span
          class="inline-flex"
          :data-tooltip="
            canSubmit
              ? undefined
              : isEditing
                ? 'Enter a display name first.'
                : 'Enter a username and display name first.'
          "
        >
          <button
            type="button"
            class="btn btn-default"
            :disabled="!canSubmit || submitting"
            @click="submit"
          >
            {{ submitting ? "Saving…" : isEditing ? "Save changes" : "Add person" }}
          </button>
        </span>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";

import { createPerson, updatePerson } from "@/api/admin";
import AppAlert from "@/components/AppAlert.vue";
import AppModal from "@/components/AppModal.vue";
import RegionPicker from "@/components/RegionPicker.vue";
import TagPicker from "@/components/TagPicker.vue";
import { usePeopleStore } from "@/stores/people";
import type { PersonDto } from "@/types/person";

/** Adding a person, or editing one when `person` is given (PPL-5). The dialog is mounted per
 * open, so its fields start from that person, or blank, every time. */
const props = withDefaults(defineProps<{ person?: PersonDto | null }>(), { person: null });

const emit = defineEmits<{
  close: [];
  saved: [];
}>();

const isEditing = computed(() => props.person !== null);

const form = reactive({
  username: "",
  firstName: "",
  lastName: "",
  displayName: props.person?.displayName ?? "",
  homeCity: props.person?.homeCity ?? null,
});
// Null until TagPicker knows every name the person carries, as on the profile form. The
// initial ids are one list for the dialog's life: the picker reads them once.
const initialTagIds = props.person?.tagIds ?? [];
const tags = ref<string[] | null>(null);
const error = ref<string | null>(null);
const submitting = ref(false);
const peopleStore = usePeopleStore();

const canSubmit = computed(() => {
  if (!form.displayName.trim()) return false;
  return isEditing.value || form.username.trim().length > 0;
});

// Not while a save is in flight: the dialog would unmount, and Vue drops an event emitted
// from an unmounted component, so the page would never hear of the save and never reload
// the person it added or changed.
function close() {
  if (!submitting.value) emit("close");
}

async function submit() {
  if (!canSubmit.value) return;

  error.value = null;
  submitting.value = true;
  try {
    if (props.person) {
      await updatePerson(props.person.id, {
        displayName: form.displayName.trim(),
        homeCity: form.homeCity,
        ...(tags.value === null ? {} : { tags: tags.value }),
      });
    } else {
      await createPerson({
        username: form.username.trim(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        displayName: form.displayName.trim(),
        homeCity: form.homeCity,
        tags: tags.value ?? [],
      });
    }
    // The calendar's copy of the tags and the people, which a person's tags change.
    peopleStore.refresh().catch((err: unknown) => {
      console.error("ERROR => Failed to refresh the people:", err);
    });
    emit("saved");
  } catch (err: unknown) {
    console.error("ERROR => Failed to save person:", err);
    error.value = err instanceof Error ? err.message : "Failed to save person.";
  } finally {
    submitting.value = false;
  }
}
</script>
