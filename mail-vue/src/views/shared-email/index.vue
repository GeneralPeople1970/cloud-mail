<template>
  <div class="shared-email-page">
    <div class="header-actions">
      <div class="header-left">
        <h1 class="page-title">{{ $t('sharedEmail') }}</h1>
        <el-radio-group v-if="isAdmin" v-model="scope" size="small" :aria-label="$t('sharedEmail')"
                        :disabled="batchLoading" @change="changeScope">
          <el-radio-button value="mine">{{ $t('mySharedEmail') }}</el-radio-button>
          <el-radio-button value="all">{{ $t('allSharedEmail') }}</el-radio-button>
        </el-radio-group>
      </div>
      <div class="header-tools">
        <template v-if="selectedRows.length">
          <span class="selected-count">{{ $t('selectedCount', {total: selectedRows.length}) }}</span>
          <MailToolbarButton :label="$t('copy')" icon="iconoir:copy" :disabled="actionsDisabled" @click="copySelected"/>
          <MailToolbarButton :label="$t('updateShareExpire')" icon="mdi:calendar-edit-outline"
                             :disabled="actionsDisabled" @click="openBatchExpire"/>
          <MailToolbarButton :label="$t('resetShareLink')" icon="material-symbols:restart-alt"
                             :size="21" :disabled="actionsDisabled" @click="resetSelected"/>
          <MailToolbarButton :label="$t('cancelShareLink')" icon="material-symbols:link-off"
                             :size="21" :disabled="actionsDisabled" @click="cancelSelected"/>
          <MailToolbarButton :label="$t('delete')" icon="uiw:delete"
                             :size="16" :disabled="actionsDisabled" @click="deleteSelected"/>
        </template>
        <MailToolbarButton :label="$t('refresh')" icon="ion:reload" :size="18" :disabled="actionsDisabled" @click="loadList"/>
      </div>
    </div>
    <el-table
        :data="list"
        row-key="shareLinkId"
        height="100%"
        v-loading="loading"
        element-loading-background="transparent"
        @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" width="46"/>
      <el-table-column show-overflow-tooltip prop="address" :label="$t('emailAccount')" min-width="210"/>
      <el-table-column :label="$t('shareMailCount')" prop="emailCount" width="105"/>
      <el-table-column :label="$t('shareSource')" width="110">
        <template #default="{row}">
          <el-tag :type="row.sourceType === 'account' ? 'primary' : 'warning'">
            {{ row.sourceType === 'account' ? $t('account') : $t('randomEmail') }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column :label="$t('status')" width="110">
        <template #default="{row}">
          <el-tag v-if="row.enabled" type="success">{{ $t('shareEnabled') }}</el-tag>
          <el-tag v-else-if="row.expired" type="warning">{{ $t('shareLinkExpired') }}</el-tag>
          <el-tag v-else type="info">{{ $t('shareDisabled') }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column :label="$t('shareOpenCount')" prop="openCount" width="105"/>
      <el-table-column :label="$t('validUntil')" min-width="165">
        <template #default="{row}">
          {{ row.expireTime ? formatDetailDate(row.expireTime) : $t('shareExpireForever') }}
        </template>
      </el-table-column>
      <el-table-column :label="$t('date')" min-width="165">
        <template #default="{row}">
          {{ formatDetailDate(row.createTime) }}
        </template>
      </el-table-column>
    </el-table>
    <el-dialog v-model="expireDialogShow" :title="$t('updateShareExpire')" width="min(340px, calc(100% - 32px))">
      <ExpiryFields v-model:expire-type="expireType" v-model:custom-expire-time="customExpireTime"/>
      <template #footer>
        <el-button :disabled="batchLoading" @click="expireDialogShow = false">{{ $t('cancel') }}</el-button>
        <el-button type="primary" :disabled="batchLoading" :loading="batchLoading" @click="updateSelectedExpire">{{ $t('save') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import {computed, ref} from "vue";
import MailToolbarButton from "@/components/mail-toolbar-button/index.vue";
import ExpiryFields, {hasRequiredShareExpireTime, shareExpireTime} from "@/components/email-share-dialog/expiry-fields.vue";
import {useI18n} from "vue-i18n";
import {useUserStore} from "@/store/user.js";
import {
  adminEmailShareCancel,
  adminEmailShareDelete,
  adminEmailShareList,
  adminEmailShareReset,
  adminEmailShareUpdate,
  emailShareCancel,
  emailShareDelete,
  emailShareList,
  emailShareReset,
  emailShareUpdate
} from "@/request/email-share.js";
import {formatDetailDate} from "@/utils/day.js";

defineOptions({
  name: 'shared-email'
})

const {t} = useI18n()
const userStore = useUserStore()
const loading = ref(false)
const batchLoading = ref(false)
const list = ref([])
const scope = ref('mine')
const selectedRows = ref([])
const expireDialogShow = ref(false)
const expireType = ref('forever')
const customExpireTime = ref(null)

const isAdmin = computed(() => userStore.user?.permKeys?.includes('*'))
const actionsDisabled = computed(() => loading.value || batchLoading.value)
let listRequestId = 0

loadList()

function changeScope() {
  list.value = []
  loadList()
}

function loadList() {
  const id = ++listRequestId
  loading.value = true
  selectedRows.value = []
  const request = scope.value === 'all' ? adminEmailShareList : emailShareList
  request().then(data => {
    if (id === listRequestId) list.value = data || []
  }).finally(() => {
    if (id === listRequestId) loading.value = false
  })
}

function handleSelectionChange(rows) {
  selectedRows.value = rows || []
}

function copySelected() {
  const urls = selectedRows.value
      .map(row => localStorage.getItem(`email-share-url-${row.shareLinkId}`))
      .filter(Boolean)
  if (!urls.length) {
    ElMessage({
      message: t('shareLinkOnlyShownAfterGenerate'),
      type: 'warning',
      plain: true
    })
    return
  }
  navigator.clipboard.writeText(urls.join('\n')).then(() => {
    ElMessage({
      message: urls.length === selectedRows.value.length ? t('copySuccessMsg') : t('shareLinkOnlyShownAfterGenerate'),
      type: urls.length === selectedRows.value.length ? 'success' : 'warning',
      plain: true
    })
  })
}

function openBatchExpire() {
  expireType.value = 'forever'
  customExpireTime.value = null
  expireDialogShow.value = true
}

function buildShareUrl(token) {
  return `${window.location.origin}/share/${token}`
}

function cacheUrl(shareLinkId, token) {
  if (shareLinkId && token) {
    localStorage.setItem(`email-share-url-${shareLinkId}`, buildShareUrl(token))
  }
}

async function updateSelectedExpire() {
  if (actionsDisabled.value) return
  if (!hasRequiredShareExpireTime(expireType.value, customExpireTime.value)) {
    ElMessage({message: t('shareExpireRequired'), type: 'warning', plain: true})
    return
  }
  batchLoading.value = true
  const request = scope.value === 'all' ? adminEmailShareUpdate : emailShareUpdate
  try {
    const expireTime = shareExpireTime(expireType.value, customExpireTime.value)
    await Promise.all(selectedRows.value.map(row => request(row.shareLinkId, expireTime)))
    expireDialogShow.value = false
    ElMessage({message: t('saveSuccessMsg'), type: 'success', plain: true})
    loadList()
  } finally {
    batchLoading.value = false
  }
}

async function resetSelected() {
  if (actionsDisabled.value) return
  const request = scope.value === 'all' ? adminEmailShareReset : emailShareReset
  batchLoading.value = true
  try {
    const results = await Promise.all(selectedRows.value.map(row => request(row.shareLinkId, row.expireTime)))
    results.forEach(item => cacheUrl(item.shareLinkId, item.token))
    ElMessage({
      message: t('shareLinkGenerated'),
      type: 'success',
      plain: true
    })
    loadList()
  } finally {
    batchLoading.value = false
  }
}

async function cancelSelected() {
  if (actionsDisabled.value || !selectedRows.value.length) return
  const rows = [...selectedRows.value]
  batchLoading.value = true
  const request = scope.value === 'all' ? adminEmailShareCancel : emailShareCancel
  try {
    await Promise.all(rows.map(row => request(row.accountId, row.shareLinkId)))
    ElMessage({message: t('shareLinkCancelled'), type: 'success', plain: true})
    loadList()
  } finally {
    batchLoading.value = false
  }
}

async function deleteSelected() {
  if (actionsDisabled.value || !selectedRows.value.length) return

  batchLoading.value = true
  try {
    const confirmed = await ElMessageBox.confirm(t('delShareConfirm'), {
      confirmButtonText: t('confirm'),
      cancelButtonText: t('cancel'),
      type: 'warning'
    }).catch(() => false)
    if (!confirmed) return

    const rows = [...selectedRows.value]
    const request = scope.value === 'all' ? adminEmailShareDelete : emailShareDelete
    await Promise.all(rows.map(row => request(row.shareLinkId)))
    rows.forEach(row => localStorage.removeItem(`email-share-url-${row.shareLinkId}`))
    ElMessage({message: t('shareLinkDeleted'), type: 'success', plain: true})
    loadList()
  } finally {
    batchLoading.value = false
  }
}
</script>

<style scoped lang="scss">
.shared-email-page {
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-rows: auto 1fr;
  overflow: hidden;
}

.header-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px 15px;
  align-items: center;
  padding: 8px 15px;
  box-shadow: var(--header-actions-border);
}

.header-left,
.header-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  min-width: 0;
}

.header-left {
  gap: 10px 12px;
}

.page-title {
  flex: none;
  margin: 0;
  color: inherit;
  font-size: inherit;
  font-weight: 700;
  line-height: 1.5;
  white-space: nowrap;
}

.header-tools {
  justify-content: flex-end;
  gap: 4px;
}

.selected-count {
  margin-right: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  white-space: nowrap;
}

.el-table {
  width: 100%;
  min-height: 0;
}

@media (max-width: 700px) {
  .header-actions {
    grid-template-columns: 1fr;
  }

  .header-tools {
    justify-content: flex-start;
  }

  .el-table {
    min-width: 0;
  }
}
</style>
