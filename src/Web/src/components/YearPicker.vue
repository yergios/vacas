<template>
  <div class="flex items-center gap-1.5">
    <button
      type="button"
      class="btn w-(--control-h) px-0"
      aria-label="Previous year"
      data-perf="year-previous"
      @click="$emit('update:modelValue', modelValue - 1)"
    >
      &larr;
    </button>
    <slot>{{ modelValue }}</slot>
    <button
      type="button"
      class="btn w-(--control-h) px-0"
      aria-label="Next year"
      data-perf="year-next"
      @click="$emit('update:modelValue', modelValue + 1)"
    >
      &rarr;
    </button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ modelValue: number }>();
defineEmits<{ "update:modelValue": [year: number] }>();
</script>
