<template>
  <el-dialog
      v-model="visible"
      :title="$t('shareEmailLink')"
      width="min(520px, calc(100% - 32px))"
      @closed="resetDialog"
  >
    <div class="share-dialog">
      <div class="share-account">{{ displayTitle }}</div>
      <el-alert
          v-if="status.enabled && !shareUrl && !batchMode"
          :closable="false"
          type="info"
          show-icon
          :title="$t('shareLinkOnlyShownAfterGenerate')"
      />
      <el-alert
          v-if="status.expired"
          :closable="false"
          type="warning"
          show-icon
          :title="$t('shareLinkExpired')"
      />
      <ExpiryFields v-model:expire-type="expireType" v-model:custom-expire-time="customExpireTime"/>
      <div class="status-line" v-if="!batchMode">
        <span class="status-label">{{ $t('status') }}</span>
        <el-tag v-if="status.enabled" type="success">{{ $t('shareEnabled') }}</el-tag>
        <el-tag v-else type="info">{{ $t('shareDisabled') }}</el-tag>
        <el-tag v-if="status.openCount" type="primary">{{ $t('shareOpenCount') }} {{ status.openCount }}</el-tag>
      </div>
      <div class="status-line" v-if="status.enabled && status.expireTime">
        <span class="status-label">{{ $t('validUntil') }}</span>
        <span>{{ formatExpire(status.expireTime) }}</span>
      </div>
      <el-input v-if="shareUrl" v-model="shareUrl" readonly :aria-label="$t('shareEmailLink')">
        <template #append>
          <el-button @click="copyText(shareUrl)">{{ $t('copy') }}</el-button>
        </template>
      </el-input>
      <div class="batch-result" v-if="batchResults.length" :aria-label="$t('batchShare')" role="status">
        <div class="batch-item" v-for="item in batchResults" :key="item.address">
          <div>
            <span class="batch-address">{{ item.address }}</span>
            <el-tag size="small" :type="item.ok ? 'success' : 'danger'">
              {{ item.ok ? $t('shareEnabled') : $t('error') }}
            </el-tag>
          </div>
          <el-button v-if="item.url" size="small" @click="copyText(item.url)">{{ $t('copy') }}</el-button>
          <span v-else class="batch-message">{{ item.message }}</span>
        </div>
      </div>
    </div>
    <template #footer>
      <div class="actions">
        <el-button
            v-if="status.enabled && !batchMode"
            :disabled="saving || updating"
            :loading="cancelling"
            @click="cancelShare"
        >
          {{ $t('cancelShareLink') }}
        </el-button>
        <el-button
            v-if="canUpdateDate"
            :disabled="saving || cancelling"
            :loading="updating"
            @click="updateShareDate"
        >
          {{ $t('updateShareExpire') }}
        </el-button>
        <el-button
            type="primary"
            :disabled="updating || cancelling"
            :loading="saving"
            @click="saveShare"
        >
          {{ primaryText }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import {computed, reactive, ref, watch} from "vue";
import dayjs from "dayjs";
import {useI18n} from "vue-i18n";
import {
  adminEmailShareAddressStatus,
  adminEmailShareBatchSave,
  adminEmailShareCancel,
  adminEmailShareReset,
  adminEmailShareSave,
  adminEmailShareStatus,
  adminEmailShareUpdate,
  emailShareAddressStatus,
  emailShareCancel,
  emailShareReset,
  emailShareSave,
  emailShareStatus,
  emailShareUpdate
} from "@/request/email-share.js";
import {formatDetailDate} from "@/utils/day.js";
import ExpiryFields, {hasRequiredShareExpireTime, shareExpireTime} from "@/components/email-share-dialog/expiry-fields.vue";

const props = defineProps({
  modelValue: Boolean,
  account: Object,
  address: String,
  share: Object,
  batchAddresses: Array,
  admin: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue', 'changed'])
const {t} = useI18n()
const saving = ref(false)
const updating = ref(false)
const cancelling = ref(false)
const expireType = ref('forever')
const customExpireTime = ref(null)
const shareUrl = ref('')
const batchResults = ref([])
const status = reactive({
  enabled: false,
  expired: false,
  accountId: null,
  shareLinkId: null,
  accountEmail: '',
  address: '',
  expireTime: null,
  openCount: 0
})

const visible = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value)
})

const batchMode = computed(() => (props.batchAddresses || []).length > 0)
const canUpdateDate = computed(() => status.enabled && status.shareLinkId && !batchMode.value)
const displayTitle = computed(() => {
  if (batchMode.value) return t('batchShareCount', {total: props.batchAddresses.length})
  return props.share?.address || props.address || props.account?.email || status.address || status.accountEmail || ''
})
const primaryText = computed(() => {
  if (batchMode.value) return t('batchShare')
  return status.enabled ? t('resetShareLink') : t('generateShareLink')
})

watch(() => props.modelValue, value => {
  if (value) {
    initDialog()
  }
})

function initDialog() {
  batchResults.value = []
  if (props.share) {
    applyStatus(props.share)
    shareUrl.value = loadCachedUrl(props.share.shareLinkId)
    initExpireFromStatus()
    return
  }
  if (batchMode.value) {
    return
  }
  fetchStatus()
}

function fetchStatus() {
  const accountId = props.account?.accountId
  const address = props.address
  if (!accountId && !address) {
    return
  }

  const request = props.admin
      ? (accountId ? adminEmailShareStatus : adminEmailShareAddressStatus)
      : (accountId ? emailShareStatus : emailShareAddressStatus)

  request(accountId || address).then(data => {
    applyStatus(data)
    shareUrl.value = loadCachedUrl(data.shareLinkId)
    initExpireFromStatus()
  })
}

function applyStatus(data = {}) {
  status.enabled = Boolean(data.enabled)
  status.expired = Boolean(data.expired)
  status.accountId = data.accountId
  status.shareLinkId = data.shareLinkId
  status.accountEmail = data.accountEmail
  status.address = data.address || data.accountEmail
  status.expireTime = data.expireTime
  status.openCount = data.openCount || 0
}

function initExpireFromStatus() {
  if (status.expireTime) {
    expireType.value = 'custom'
    customExpireTime.value = dayjs(status.expireTime).toDate()
  }
}

function ensureCustomTime() {
  if (!hasRequiredShareExpireTime(expireType.value, customExpireTime.value)) {
    ElMessage({
      message: t('shareExpireRequired'),
      type: 'warning',
      plain: true
    })
    return false
  }
  return true
}

function saveShare() {
  if (saving.value || !ensureCustomTime()) return
  if (batchMode.value) {
    batchShare()
    return
  }
  if (status.enabled && status.shareLinkId) {
    resetShare()
    return
  }

  saving.value = true
  const request = props.admin ? adminEmailShareSave : emailShareSave
  request(props.account?.accountId, shareExpireTime(expireType.value, customExpireTime.value), props.address).then(data => {
    handleGenerated(data)
  }).finally(() => {
    saving.value = false
  })
}

function resetShare() {
  if (saving.value) return
  saving.value = true
  const request = props.admin ? adminEmailShareReset : emailShareReset
  request(status.shareLinkId, shareExpireTime(expireType.value, customExpireTime.value)).then(data => {
    handleGenerated(data)
  }).finally(() => {
    saving.value = false
  })
}

function batchShare() {
  if (saving.value) return
  saving.value = true
  adminEmailShareBatchSave(props.batchAddresses, shareExpireTime(expireType.value, customExpireTime.value)).then(list => {
    batchResults.value = list.map(item => {
      const url = item.ok && item.token ? buildShareUrl(item.token) : ''
      if (item.shareLinkId && url) {
        cacheUrl(item.shareLinkId, url)
      }
      return {...item, url}
    })
    emit('changed')
  }).finally(() => {
    saving.value = false
  })
}

function updateShareDate() {
  if (updating.value || !ensureCustomTime()) return
  updating.value = true
  const request = props.admin ? adminEmailShareUpdate : emailShareUpdate
  request(status.shareLinkId, shareExpireTime(expireType.value, customExpireTime.value)).then(data => {
    applyStatus(data)
    emit('changed')
    ElMessage({
      message: t('saveSuccessMsg'),
      type: 'success',
      plain: true
    })
  }).finally(() => {
    updating.value = false
  })
}

function handleGenerated(data) {
  applyStatus(data)
  shareUrl.value = buildShareUrl(data.token)
  cacheUrl(data.shareLinkId, shareUrl.value)
  emit('changed')
  ElMessage({
    message: t('shareLinkGenerated'),
    type: 'success',
    plain: true
  })
}

function cancelShare() {
  if (cancelling.value) return
  cancelling.value = true
  const request = props.admin ? adminEmailShareCancel : emailShareCancel
  request(status.accountId, status.shareLinkId).then(() => {
    status.enabled = false
    status.expired = false
    status.expireTime = null
    shareUrl.value = ''
    emit('changed')
    ElMessage({
      message: t('shareLinkCancelled'),
      type: 'success',
      plain: true
    })
  }).finally(() => {
    cancelling.value = false
  })
}

async function copyText(text) {
  if (!text) {
    ElMessage({
      message: t('shareLinkOnlyShownAfterGenerate'),
      type: 'warning',
      plain: true
    })
    return
  }
  await navigator.clipboard.writeText(text)
  ElMessage({
    message: t('copySuccessMsg'),
    type: 'success',
    plain: true
  })
}

function buildShareUrl(token) {
  return `${window.location.origin}/share/${token}`
}

function cacheUrl(shareLinkId, url) {
  if (!shareLinkId || !url) return
  localStorage.setItem(`email-share-url-${shareLinkId}`, url)
}

function loadCachedUrl(shareLinkId) {
  return shareLinkId ? localStorage.getItem(`email-share-url-${shareLinkId}`) || '' : ''
}

function formatExpire(time) {
  return formatDetailDate(time)
}

function resetDialog() {
  shareUrl.value = ''
  batchResults.value = []
  expireType.value = 'forever'
  customExpireTime.value = null
  applyStatus({})
}
</script>

<style scoped lang="scss">
.share-dialog {
  display: grid;
  gap: 14px;
}

.share-account {
  overflow-wrap: anywhere;
  font-weight: 600;
}

.status-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.status-label {
  color: var(--el-text-color-regular);
}

.batch-result {
  display: grid;
  gap: 8px;
  max-height: 220px;
  overflow-y: auto;
}

.batch-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--el-border-radius-base);
}

.batch-address {
  margin-right: 8px;
  overflow-wrap: anywhere;
}

.batch-message {
  color: var(--el-color-danger);
  font-size: 12px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}

.actions :deep(.el-button) {
  margin: 0;
}

@media (max-width: 480px) {
  .actions :deep(.el-button) {
    flex: 1 1 auto;
    min-width: min(104px, 100%);
  }
}
</style>
