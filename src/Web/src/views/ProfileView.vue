<template>
  <section class="min-h-0 overflow-y-auto px-6">
    <div class="max-w-xl">
      <h4>Your profile</h4>

      <!-- One column for every state of the page, so that Appearance, which is about this
           screen and not about a profile, is written once and shown in all three: after
           the skeleton, after the totals, or after "Set up profile". -->
      <div class="flex flex-col gap-8 mt-6">
        <template v-if="initialLoading">
          <div class="form-grid items-center">
            <template v-for="row in 3" :key="row">
              <AppSkeleton class="col-start-1 h-4 w-24" />
              <AppSkeleton class="h-(--control-h) w-full" />
            </template>
            <AppSkeleton class="h-(--control-h) w-28 justify-self-end" />
          </div>
          <div class="flex flex-col gap-3">
            <AppSkeleton class="h-6 w-48" />
            <AppSkeleton class="h-5 w-40" />
            <AppSkeleton class="h-5 w-40" />
          </div>
        </template>

        <template v-else-if="person">
          <div>
            <ProfileForm
              :initial-display-name="person.displayName"
              :initial-home-city="person.homeCity"
              :initial-tag-ids="person.tagIds"
              submit-label="Save changes"
              @submit="handleSave"
            />
            <AppAlert v-if="saved" variant="success" class="justify-end text-sm mt-2">
              Profile saved.
            </AppAlert>
          </div>

          <section>
            <YearPicker v-model="statsYear">
              <h5 class="text-base">Absences in {{ statsYear }}</h5>
            </YearPicker>
            <div v-if="statsLoading" class="flex flex-col gap-1.5 mt-3">
              <AppSkeleton class="h-5 w-40" />
              <AppSkeleton class="h-5 w-40" />
            </div>
            <dl
              v-else-if="stats"
              class="grid grid-cols-[max-content_max-content] gap-x-8 gap-y-1.5 mt-3 text-sm text-ink"
            >
              <dt>Vacation</dt>
              <dd class="text-right tabular-nums">{{ dayCount(stats.vacationDays) }}</dd>
              <dt>Other</dt>
              <dd class="text-right tabular-nums">{{ dayCount(stats.otherDays) }}</dd>
            </dl>
          </section>
        </template>

        <div v-else class="flex flex-col items-start gap-3">
          <p class="text-sm text-secondary">You don't have a profile yet.</p>
          <button type="button" class="btn" @click="personStore.ensurePerson()">
            Set up profile
          </button>
        </div>

        <!-- Takes effect on the click, with no Save, and is kept in this browser only
             (docs/decisions/0024, 0029). -->
        <section>
          <h5 id="appearance-heading" class="text-base">Appearance</h5>
          <p class="text-sm text-secondary mt-1">Kept in this browser only.</p>
          <ThemePicker aria-labelledby="appearance-heading" class="mt-3" />
        </section>

        <!-- Apart from the form and below a rule, so deleting is never next to saving. -->
        <section v-if="!initialLoading && person" class="border-t border-border pt-6">
          <h5 class="text-base">Delete profile</h5>
          <p class="text-sm text-secondary mt-1">
            This removes your profile and your absences from the calendar, and cannot be undone.
          </p>
          <button
            type="button"
            class="btn btn-destructive mt-3"
            :disabled="deleting"
            @click="confirmingDelete = true"
          >
            {{ deleting ? "Deleting…" : "Delete profile" }}
          </button>
          <AppAlert v-if="deleteError" class="mt-2">{{ deleteError }}</AppAlert>
        </section>
      </div>
    </div>

    <ConfirmDialog
      v-if="confirmingDelete"
      title="Delete profile"
      message="Delete your profile? This cannot be undone."
      confirm-label="Delete"
      busy-label="Deleting…"
      destructive
      :busy="deleting"
      @confirm="confirmDelete"
      @cancel="confirmingDelete = false"
    />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { onMounted, ref, watch } from "vue";

import { deleteMe, getMyStats, updateMe } from "@/api/people";
import AppAlert from "@/components/AppAlert.vue";
import AppSkeleton from "@/components/AppSkeleton.vue";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import ProfileForm from "@/components/ProfileForm.vue";
import ThemePicker from "@/components/ThemePicker.vue";
import YearPicker from "@/components/YearPicker.vue";
import { useStaleGuard } from "@/composables/useStaleGuard";
import { usePersonStore } from "@/stores/person";
import type { AbsenceStatsResponse, UpdatePersonRequest } from "@/types/person";

const personStore = usePersonStore();
const { person } = storeToRefs(personStore);

// Skip the loading skeleton if a previous session already cached a person. checkOnce()
// below trusts that cache outright, so there's nothing to wait for in that case.
const initialLoading = ref(!personStore.hydrated);
const saved = ref(false);
let savedTimeout: ReturnType<typeof setTimeout> | undefined;
const deleting = ref(false);
const deleteError = ref<string | null>(null);
const stats = ref<AbsenceStatsResponse | null>(null);
const statsLoading = ref(false);
const statsYear = ref(new Date().getFullYear());

// Fires alongside checkOnce() below rather than waiting on it: the backend resolves
// "me" from the auth token independently, so there's no need for the frontend to
// already know who the person is before asking for their stats.
const isLatestStatsLoad = useStaleGuard();

watch(
  statsYear,
  async (year) => {
    const isCurrent = isLatestStatsLoad();
    statsLoading.value = true;
    try {
      const result = await getMyStats(year);
      if (!isCurrent()) return;
      stats.value = result;
    } catch (error: unknown) {
      console.error("ERROR => Failed to load absence stats:", error);
    } finally {
      if (isCurrent()) statsLoading.value = false;
    }
  },
  { immediate: true },
);

onMounted(async () => {
  try {
    await personStore.checkOnce();
  } catch (error: unknown) {
    console.error("ERROR => Failed to check for an existing profile:", error);
  } finally {
    initialLoading.value = false;
  }
});

async function handleSave(payload: UpdatePersonRequest, done: (error?: string | null) => void) {
  try {
    const updated = await updateMe(payload);
    personStore.setPerson(updated);

    clearTimeout(savedTimeout);
    saved.value = true;
    savedTimeout = setTimeout(() => {
      saved.value = false;
    }, 2500);
    done();
  } catch (error: unknown) {
    console.error("ERROR => Failed to save profile changes:", error);
    done(
      error instanceof Error ? error.message : "Failed to save profile changes. Please try again.",
    );
  }
}

function dayCount(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

// Two steps now that the confirmation is a dialog rather than a blocking confirm().
const confirmingDelete = ref(false);

async function confirmDelete() {
  confirmingDelete.value = false;
  deleteError.value = null;
  deleting.value = true;
  try {
    await deleteMe();
    personStore.clearPerson();
  } catch (error: unknown) {
    console.error("ERROR => Failed to delete profile:", error);
    deleteError.value = "Failed to delete profile. Please try again.";
  } finally {
    deleting.value = false;
  }
}
</script>
