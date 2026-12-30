<template>
  <ActionTip :label="label">
    <button v-bind="$attrs" type="button" class="toolbar-button" :aria-label="label">
      <Icon :icon="icon" :width="size" :height="size" aria-hidden="true"/>
    </button>
  </ActionTip>
</template>

<script setup>
import ActionTip from '@/components/email-scroll/action-tip.vue'
import {Icon} from '@iconify/vue'

defineOptions({inheritAttrs: false})
defineProps({
  label: {type: String, required: true},
  icon: {type: String, required: true},
  size: {type: Number, default: 20},
})
</script>

<style scoped>
.toolbar-button {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: var(--el-border-radius-base);
  color: var(--el-text-color-primary);
  cursor: pointer;
}

@media (hover: hover) {
  .toolbar-button:hover:not(:disabled, [aria-disabled='true']) {
    background: var(--el-fill-color-light);
  }
}

.toolbar-button:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.toolbar-button:disabled,
.toolbar-button[aria-disabled='true'] {
  color: var(--el-text-color-disabled);
  cursor: not-allowed;
}
</style>
