<template>
  <AppModal title="Tags" size="md" @close="close">
    <ul class="text-sm divide-y divide-border">
      <li
        v-for="tag in tags"
        :key="tag.id"
        :data-tag-row="tag.id"
        class="flex items-center gap-3 py-2 min-h-(--control-h)"
      >
        <template v-if="renaming === tag.id">
          <input
            id="tagRename"
            ref="renameField"
            v-model="newName"
            type="text"
            :maxlength="TAG_MAX_LENGTH"
            :aria-label="`New name for ${tag.name}`"
            class="field flex-1 min-w-0"
            :readonly="saving"
            @keydown.enter.prevent="save(tag.id)"
          />
          <span data-tag-count class="text-secondary whitespace-nowrap">{{
            carriers(tag.id)
          }}</span>
          <button
            type="button"
            class="btn btn-default"
            :disabled="saving || !newName.trim()"
            @click="save(tag.id)"
          >
            {{ saving ? "Saving…" : "Save" }}
          </button>
          <button type="button" class="btn" :disabled="saving" @click="cancelRename">Cancel</button>
        </template>
        <template v-else>
          <span data-tag-name class="flex-1 min-w-0 truncate text-ink">{{ tag.name }}</span>
          <span data-tag-count class="text-secondary whitespace-nowrap">{{
            carriers(tag.id)
          }}</span>
          <button
            type="button"
            class="text-xs font-semibold text-ink underline"
            :disabled="saving"
            @click="startRename(tag)"
          >
            Rename
          </button>
        </template>
      </li>
    </ul>
    <AppAlert v-if="error" class="mt-3">{{ error }}</AppAlert>
  </AppModal>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, nextTick, ref, useTemplateRef } from "vue";

import { renameTag } from "@/api/admin";
import AppAlert from "@/components/AppAlert.vue";
import AppModal from "@/components/AppModal.vue";
import { TAG_MAX_LENGTH } from "@/lib/tagNames";
import { usePeopleStore } from "@/stores/people";
import type { TagDto } from "@/types/person";

/** Every tag, how many people carry it, and a rename (TAG-5), for a holder of PeopleManage.
 * There is no add or delete: a tag is made by the first profile to carry it and goes with
 * the last (TAG-3, docs/decisions/0050). */
const emit = defineEmits<{
  close: [];
  renamed: [];
}>();

// The whole roster, which the calendar holds anyway: the counts come from it rather than
// from an endpoint of their own, for a list of a few tags.
const peopleStore = usePeopleStore();
const { people, tags } = storeToRefs(peopleStore);

const carrierCounts = computed(() => {
  const counts = new Map<number, number>();
  for (const person of people.value) {
    for (const id of person.tagIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
});

function carriers(id: number): string {
  const count = carrierCounts.value.get(id) ?? 0;
  return count === 1 ? "1 person" : `${count} people`;
}

// The field is read-only while a rename saves, not disabled: a disabled field loses the
// focus, and a refused name could then not be corrected and sent again with Return.
const renaming = ref<number | null>(null);
const newName = ref("");
const saving = ref(false);
const error = ref<string | null>(null);
const renameField = useTemplateRef<HTMLInputElement[]>("renameField");

function startRename(tag: TagDto) {
  renaming.value = tag.id;
  newName.value = tag.name;
  error.value = null;
  nextTick(() => {
    const field = renameField.value?.[0];
    field?.focus();
    field?.select();
  });
}

function cancelRename() {
  renaming.value = null;
  error.value = null;
}

// The API cleans and checks the name (TAG-1, TAG-5), and its refusal is shown as it says it:
// one set of rules, not a copy here that could drift from them.
async function save(id: number) {
  if (saving.value || !newName.value.trim()) return;
  error.value = null;
  saving.value = true;
  try {
    await renameTag(id, newName.value);
    // The list and the counts come from the store, so the row shows its new name once the
    // store has it, and not before.
    await peopleStore.refresh();
    renaming.value = null;
    emit("renamed");
  } catch (err: unknown) {
    console.error("ERROR => Failed to rename tag:", err);
    error.value = err instanceof Error ? err.message : "Failed to rename the tag.";
  } finally {
    saving.value = false;
  }
}

// Not while a rename is in flight, as the person dialog: the page would not hear of it.
function close() {
  if (!saving.value) emit("close");
}
</script>
