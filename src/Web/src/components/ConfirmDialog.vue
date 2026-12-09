<template>
  <AppModal
    :title="title"
    size="md"
    role="alertdialog"
    :described-by="messageId"
    @close="$emit('cancel')"
  >
    <p :id="messageId" class="text-sm text-ink">{{ message }}</p>

    <template #footer>
      <div class="form-actions">
        <!-- Cancel, then the confirming action, rightmost, as on a Mac. Cancel takes the
             focus on open. A destructive confirmation is outlined, never filled, so it
             draws the eye no more than Cancel does; what keeps it from happening by reflex
             is where the focus starts and the fact that Escape cancels, not colour. -->
        <button ref="cancelRef" type="button" class="btn" :disabled="busy" @click="$emit('cancel')">
          Cancel
        </button>
        <button
          type="button"
          class="btn"
          :class="destructive ? 'btn-destructive' : 'btn-default'"
          :disabled="busy"
          @click="$emit('confirm')"
        >
          {{ busy ? busyLabel : confirmLabel }}
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from "vue";

import AppModal from "@/components/AppModal.vue";

/**
 * The app's confirmation step for anything that can't be undone. Wraps AppModal rather than
 * reimplementing a dialog, so the backdrop, the escape key and the close button all behave
 * the way every other modal does.
 */
withDefaults(
  defineProps<{
    title: string;
    message: string;
    confirmLabel?: string;
    busyLabel?: string;
    destructive?: boolean;
    busy?: boolean;
  }>(),
  { confirmLabel: "Confirm", busyLabel: "Working…", destructive: false, busy: false },
);

defineEmits<{ confirm: []; cancel: [] }>();

// The question is read with the title, so a screen reader announces what is being
// confirmed as the dialog opens, not only once the focus wanders onto it.
const messageId = useId();

const cancelRef = useTemplateRef<HTMLButtonElement>("cancelRef");

// The safe option is where the keyboard already is, so Enter on a dialog you didn't read
// backs out rather than going through with it.
onMounted(() => cancelRef.value?.focus());
</script>
