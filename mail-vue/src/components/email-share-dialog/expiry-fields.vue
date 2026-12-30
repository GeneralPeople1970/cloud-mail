<template>
  <el-form label-position="top" class="expiry-form" @submit.prevent>
    <el-form-item :label="$t('shareExpireTime')">
      <el-select v-model="expireType" @change="clearPresetDate">
        <el-option v-for="preset in presetOptions" :key="preset.value" :value="preset.value" :label="$t(preset.label)"/>
      </el-select>
    </el-form-item>
    <el-form-item v-if="expireType === 'custom'" :label="$t('shareExpireCustom')">
      <el-date-picker v-model="customExpireTime" type="datetime"
                      :placeholder="$t('shareExpireCustom')"/>
    </el-form-item>
  </el-form>
</template>

<script>
import dayjs from 'dayjs'

const presets = [
  {value: 'forever', label: 'shareExpireForever'},
  {value: 'hour', label: 'shareExpireOneHour', duration: [1, 'hour']},
  {value: 'day', label: 'shareExpireOneDay', duration: [1, 'day']},
  {value: 'week', label: 'shareExpireSevenDays', duration: [7, 'day']},
  {value: 'month', label: 'shareExpireThirtyDays', duration: [30, 'day']},
  {value: 'custom', label: 'shareExpireCustom'},
]

export function hasRequiredShareExpireTime(type, date) {
  return type !== 'custom' || Boolean(date)
}

export function shareExpireTime(type, date) {
  const duration = presets.find(preset => preset.value === type)?.duration
  if (duration) return dayjs().add(...duration).toISOString()
  return type === 'custom' && date ? dayjs(date).toISOString() : null
}
</script>

<script setup>
const presetOptions = presets
const expireType = defineModel('expireType', {type: String, required: true})
const customExpireTime = defineModel('customExpireTime', {required: true})

function clearPresetDate() {
  if (expireType.value !== 'custom') customExpireTime.value = null
}
</script>

<style scoped>
.expiry-form {
  display: grid;
  gap: 12px;
}

.el-form-item {
  margin-bottom: 0;
}

.el-select,
.el-date-editor.el-input {
  width: 100%;
}
</style>
