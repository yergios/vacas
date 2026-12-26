<template>
  <!-- No element of its own around its row, as RegionPicker: the label and the field are a row
       of the form grid this is placed in (.form-grid), so its label lines up with the form's
       own. -->
  <label :for="`${idPrefix}NewTag`">Tags</label>
  <div class="flex flex-col gap-2">
    <div v-if="choices.length > 0" class="flex flex-wrap gap-x-4 gap-y-1.5 pt-1">
      <label
        v-for="choice in choices"
        :key="choice.key"
        class="inline-flex items-center gap-1.5 text-sm text-ink cursor-pointer"
        :data-tag-choice="choice.name"
        :data-tooltip="
          !choice.ticked && full ? `A profile carries at most ${TAGS_PER_PERSON} tags.` : undefined
        "
      >
        <input
          type="checkbox"
          class="shrink-0"
          :checked="choice.ticked"
          :disabled="!choice.ticked && full"
          @change="toggle(choice.key)"
        />
        {{ choice.name }}
        <span v-if="choice.isNew" class="text-xs text-secondary">new</span>
      </label>
    </div>
    <div class="flex gap-2">
      <input
        :id="`${idPrefix}NewTag`"
        v-model="draft"
        type="text"
        maxlength="200"
        :placeholder="choices.length > 0 ? 'Add another tag' : 'Add a tag, e.g. Backend'"
        :aria-invalid="refusal ? 'true' : undefined"
        autocomplete="off"
        class="field flex-1 min-w-0"
        @input="refusal = null"
        @keydown.enter.prevent="add"
      />
      <button type="button" class="btn" :disabled="cleanTagName(draft).length === 0" @click="add">
        Add
      </button>
    </div>
    <p v-if="refusal" :id="`${idPrefix}NewTagRefusal`" class="text-xs text-error">{{ refusal }}</p>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, onMounted, reactive, ref, watch } from "vue";

import { TAGS_PER_PERSON, cleanTagName, normalizeTagName, tagNameRefusal } from "@/lib/tagNames";
import { usePeopleStore } from "@/stores/people";

/**
 * A profile's tags (UI-32): every tag somebody carries, each ticked or not, and a field to add
 * one by name. A name equal to an existing tag's, ignoring case, ticks that tag; any other is
 * a new tag, which exists once the profile is saved.
 *
 * The model is the ticked names, for the request, or null while it cannot be known: until
 * the tags have loaded, a tag the profile already carries has no name to send, and sending
 * the rest would remove it. A request without tags leaves them as they are (TAG-4).
 */
const props = withDefaults(defineProps<{ initialTagIds?: number[]; idPrefix?: string }>(), {
  initialTagIds: () => [],
  idPrefix: "home",
});

const emit = defineEmits<{ "update:modelValue": [value: string[] | null] }>();

const peopleStore = usePeopleStore();
const { tags } = storeToRefs(peopleStore);

onMounted(() => {
  peopleStore.loadOnce().catch((error: unknown) => {
    console.error("ERROR => Failed to load the tags:", error);
  });
});

// Existing tags by id; new ones, added here, by their normalized name.
const tickedIds = reactive(new Set(props.initialTagIds));
const added = ref<{ name: string; ticked: boolean }[]>([]);
const draft = ref("");
const refusal = ref<string | null>(null);

const choices = computed(() => [
  ...tags.value.map((tag) => ({
    key: `id:${tag.id}`,
    name: tag.name,
    ticked: tickedIds.has(tag.id),
    isNew: false,
  })),
  ...added.value.map((tag) => ({
    key: `new:${normalizeTagName(tag.name)}`,
    name: tag.name,
    ticked: tag.ticked,
    isNew: true,
  })),
]);

const tickedCount = computed(() => choices.value.filter((c) => c.ticked).length);
const full = computed(() => tickedCount.value >= TAGS_PER_PERSON);

// Read from the ticked ids rather than the initial ones: a tag this form unticked and a save
// then pruned is rightly unknown afterwards, and must not hold the model at null, or the next
// save would send no tags. Nor does it read the prop at all, so a parent passing a new but
// equal list on each render cannot make it emit again.
const names = computed<string[] | null>(() => {
  const known = new Set(tags.value.map((tag) => tag.id));
  if ([...tickedIds].some((id) => !known.has(id))) return null;
  return choices.value.filter((c) => c.ticked).map((c) => c.name);
});

watch(names, (value) => emit("update:modelValue", value), { immediate: true });

// A name added here becomes a tag once saved, and the refetch after the save then lists it:
// it is that tag from then on, ticked as it was, rather than a second choice of one name.
watch(tags, (list) => {
  const byName = new Map(list.map((tag) => [normalizeTagName(tag.name), tag.id]));
  added.value = added.value.filter((tag) => {
    const id = byName.get(normalizeTagName(tag.name));
    if (id === undefined) return true;
    if (tag.ticked) tickedIds.add(id);
    return false;
  });
});

function toggle(key: string) {
  const choice = choices.value.find((c) => c.key === key);
  if (!choice) return;
  setTicked(key, !choice.ticked);
}

function setTicked(key: string, ticked: boolean) {
  if (key.startsWith("id:")) {
    const id = Number(key.slice(3));
    if (ticked) tickedIds.add(id);
    else tickedIds.delete(id);
    return;
  }
  const tag = added.value.find((t) => `new:${normalizeTagName(t.name)}` === key);
  if (tag) tag.ticked = ticked;
}

function add() {
  const name = cleanTagName(draft.value);
  if (name.length === 0) return;

  const why = tagNameRefusal(name);
  if (why) {
    refusal.value = why;
    return;
  }

  const normalized = normalizeTagName(name);
  const existing = choices.value.find((c) => normalizeTagName(c.name) === normalized);
  if (!existing?.ticked && full.value) {
    refusal.value = `A profile carries at most ${TAGS_PER_PERSON} tags.`;
    return;
  }

  if (existing) setTicked(existing.key, true);
  else added.value.push({ name, ticked: true });
  draft.value = "";
  refusal.value = null;
}
</script>
