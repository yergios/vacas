<template>
  <div class="form-grid">
    <label for="displayName"
      >Display name<span class="required-mark" data-tooltip="Required">*</span></label
    >
    <input
      id="displayName"
      v-model="displayName"
      type="text"
      maxlength="100"
      placeholder="e.g. David R."
      class="field"
    />

    <RegionPicker v-model="homeCity" />

    <TagPicker v-model="tags" :initial-tag-ids="initialTagIds" />

    <AppAlert v-if="error">{{ error }}</AppAlert>

    <div class="form-actions">
      <!-- The tooltip sits on a wrapper, not on the button: a disabled button fires no pointer
           events, so an explanation attached to it is one the user can never read - which is
           the one case where it matters most. -->
      <span class="inline-flex" :data-tooltip="canSubmit ? undefined : 'Set a display name first.'">
        <button
          type="button"
          class="btn btn-default"
          :disabled="!canSubmit || submitting"
          @click="submit"
        >
          {{ submitting ? "Saving…" : submitLabel }}
        </button>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

import { useAuthStore } from "@/auth";
import AppAlert from "@/components/AppAlert.vue";
import RegionPicker from "@/components/RegionPicker.vue";
import TagPicker from "@/components/TagPicker.vue";
import type { UpdatePersonRequest } from "@/types/person";

const props = withDefaults(
  defineProps<{
    initialDisplayName?: string | null;
    initialHomeCity?: string | null;
    initialTagIds?: number[];
    submitLabel?: string;
  }>(),
  {
    initialDisplayName: null,
    initialHomeCity: null,
    initialTagIds: () => [],
    submitLabel: "Save",
  },
);

const emit = defineEmits<{
  submit: [payload: UpdatePersonRequest, done: (error?: string | null) => void];
}>();

const authStore = useAuthStore();

const displayName = ref(props.initialDisplayName ?? authStore.getFullName() ?? "");
const error = ref<string | null>(null);
const submitting = ref(false);

const homeCity = ref<string | null>(props.initialHomeCity);
// Null until TagPicker knows every name the profile carries; sent as no tags at all then,
// which leaves them as they are.
const tags = ref<string[] | null>(null);

const canSubmit = computed(() => displayName.value.trim().length > 0);

function submit() {
  if (!canSubmit.value) return;
  error.value = null;
  submitting.value = true;
  emit(
    "submit",
    {
      displayName: displayName.value.trim() || null,
      homeCity: homeCity.value,
      ...(tags.value === null ? {} : { tags: tags.value }),
    },
    (failure?: string | null) => {
      submitting.value = false;
      error.value = failure ?? null;
    },
  );
}
</script>
