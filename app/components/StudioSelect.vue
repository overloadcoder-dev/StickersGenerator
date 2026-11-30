<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'

defineOptions({ inheritAttrs: false })
defineProps<{ label: string; compact?: boolean }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <label class="studio-select" :class="{ 'studio-select-compact': compact }">
    <span :class="{ 'sr-only': compact }">{{ label }}</span>
    <span class="studio-select-control">
      <select v-model="model" v-bind="$attrs"><slot /></select>
      <ChevronDown :size="15" aria-hidden="true" />
    </span>
  </label>
</template>
