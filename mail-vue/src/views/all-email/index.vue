<template>
  <div class="email-list-box">
    <emailScroll ref="sysEmailScroll"
                 :get-emailList="getEmailList"
                 :email-delete="allEmailDelete"
                 :star-add="starAdd"
                 :star-cancel="starCancel"
                 :show-star="false"
                 show-user-info
                 show-status
                 actionLeft="4px"
                 :show-account-icon="false"
                 :time-sort="params.timeSort"
                 :item-height="65"
                 @jump="jumpContent"
                 @refresh-success="onRefreshSuccess"
                 @right-search="rightSearch"
                 @selection-change="selectionChange"
                 :search-params="allEmailStore.searchParams"
                 :type="'all-email'"

    >
      <template #first>
        <MailToolbarButton v-if="hasPerm('all-email:delete')" :label="t('clearEmail')"
                           icon="fluent:broom-sparkle-16-regular" :size="22" @click="openBatchDelete"/>
      </template>
      <template #afterReload>
        <MailToolbarButton v-if="selectedEmailCount && hasPerm('user:query')" :label="t('batchShare')"
                           icon="fluent:share-24-regular" :size="21" @click="openBatchShare"/>
      </template>
    </emailScroll>
    <el-dialog v-model="showBathDelete" :title="$t('clearEmail')" width="335"
               @closed="closedClear">
      <div class="clear-email">
        <el-input v-model="clearParams.sendName" :placeholder="$t('sender')" @keyup.enter="batchDelete"/>
        <el-input v-model="clearParams.subject" :placeholder="$t('subject')" @keyup.enter="batchDelete"/>
        <el-input v-model="clearParams.sendEmail" :placeholder="$t('sendEmailAddress')" @keyup.enter="batchDelete"/>
        <el-input v-model="clearParams.toEmail" :placeholder="$t('toEmail')" @keyup.enter="batchDelete"/>
        <el-date-picker popper-class="my-date-picker"
                        v-model="clearTime"
                        type="daterange"
                        :teleported="false"
                        unlink-panels
                        :range-separator="t('to')"
                        size="default"
        />
        <div class="clear-button">
          <el-select v-model="clearParams.type" style="width: 200px">
            <el-option key="eq" :label="t('equal')" value="eq"/>
            <el-option key="left" :label="t('leading')" value="left"/>
            <el-option key="include" :label="t('include')" value="include"/>
          </el-select>
          <el-button :loading="clearLoading" type="primary" @click="batchDelete">{{ t('clear') }}</el-button>
        </div>
      </div>
    </el-dialog>
    <email-share-dialog
        v-model="shareShow"
        :batch-addresses="shareAddresses"
        admin
    />
  </div>
</template>

<script setup>
import MailToolbarButton from '@/components/mail-toolbar-button/index.vue'
import {hasPerm} from '@/perm/perm.js'
import {trimMailSearch} from '@/utils/mail-search.js'
import {starAdd, starCancel} from "@/request/star.js";
import emailScroll from "@/components/email-scroll/index.vue"
import {defineOptions, reactive, ref, watch, onActivated, onDeactivated} from "vue";
import {useAllEmailStore} from "@/store/all-email.js";
import {useEmailStore} from "@/store/email.js";
import {
  allEmailList,
  allEmailDelete,
  allEmailBatchDelete,
  allEmailLatest
} from "@/request/all-email.js";
import router from "@/router/index.js";
import {useI18n} from 'vue-i18n';
import {toUtc} from "@/utils/day.js";
import {sleep} from "@/utils/time-utils.js";
import {useSettingStore} from "@/store/setting.js";
import EmailShareDialog from "@/components/email-share-dialog/index.vue";
import {allEmailWs, isAutoRefreshEnabled} from "@/websocket/client.js";

defineOptions({
  name: 'all-email'
})

const {t} = useI18n();
const emailStore = useEmailStore();
const allEmailStore = useAllEmailStore();
const settingStore = useSettingStore();
const clearTime = ref('')
const sysEmailScroll = ref({})
const showBathDelete = ref(false)
const clearLoading = ref(false)
const shareShow = ref(false)
const shareAddresses = ref([])
const selectedEmailCount = ref(0)
let pullTimer = null
let waitingForList = false
let viewVersion = 0

onActivated(() => {
  // 全部邮件实时：连共享 hub，含无人收件；重连后补拉
  allEmailWs.start({
    isEnabled: () => isAutoRefreshEnabled(settingStore.settings.autoRefresh),
    onMessage: schedulePullLatest,
    onReconnect: schedulePullLatest,
  });
  if (sysEmailScroll.value?.latestEmail) schedulePullLatest()
})

onDeactivated(() => {
  viewVersion++
  waitingForList = false
  if (pullTimer) {
    window.clearTimeout(pullTimer)
    pullTimer = null
  }
  allEmailWs.stop()
})

watch(() => settingStore.settings.autoRefresh, () => {
  allEmailWs.sync()
})

function onRefreshSuccess() {
  allEmailWs.retryNow()
}

const params = reactive({
  timeSort: 0,
})

const clearParams = reactive({
  subject: '',
  sendEmail: '',
  sendName: '',
  startTime: '',
  toEmail: '',
  endTime: '',
  type: 'eq',
})

function resetClearParams() {
  clearParams.subject = ''
  clearParams.sendEmail = ''
  clearParams.sendName = ''
  clearParams.startTime = ''
  clearParams.toEmail = ''
  clearParams.endTime = ''
}

function closedClear() {
  resetClearParams()
  clearParams.type = 'eq'
  clearParams.endTime = ''
  clearTime.value = null
}

watch(
  () => allEmailStore.searchParams,
  () => {
    viewVersion++
    sysEmailScroll.value?.refreshList?.()
  },
  {deep: true}
)

watch(() => Boolean(sysEmailScroll.value?.latestEmail), ready => {
  if (ready && waitingForList) schedulePullLatest()
})

function openBatchDelete() {
  showBathDelete.value = true
}

function openBatchShare() {
  const selected = sysEmailScroll.value.getSelectedMails?.() || []
  const addresses = Array.from(new Set(selected
      .map(email => email.type === 1 ? email.sendEmail : email.toEmail)
      .map(address => String(address || '').trim().toLowerCase())
      .filter(Boolean)))

  if (!addresses.length) {
    ElMessage({
      message: t('selectEmailToShare'),
      type: 'warning',
      plain: true
    })
    return
  }

  shareAddresses.value = addresses
  shareShow.value = true
}

function selectionChange(rows) {
  selectedEmailCount.value = rows.length
}

function batchDelete() {

  if (clearLoading.value) return

  if (clearTime.value) {
    clearParams.startTime = toUtc(clearTime.value[0]).format("YYYY-MM-DD HH:mm:ss")
    clearParams.endTime = toUtc(clearTime.value[1]).add(1, 'day').format("YYYY-MM-DD HH:mm:ss")
  }

  if (!clearParams.sendEmail && !clearParams.sendName && !clearParams.subject && !clearParams.toEmail && !clearTime.value) {
    showBathDelete.value = false
    return
  }

  ElMessageBox.confirm(
      t('delAllConfirm'),
      {
        confirmButtonText: t('confirm'),
        cancelButtonText: t('cancel'),
        type: 'warning',
      }
  ).then(() => {
    clearLoading.value = true

    allEmailBatchDelete(clearParams).then(() => {
      ElMessage({
        message: t('clearSuccess'),
        type: "success",
        plain: true
      })
      resetClearParams()
      sysEmailScroll.value.refreshList();
    }).finally(() => {
      clearLoading.value = false
    })
  })
}

function rightSearch(type, value) {
  const typeMap = {name: 'sender', user: 'user', account: 'account', subject: 'subject'}
  allEmailStore.setSearchParams({
    text: trimMailSearch(value),
    type: typeMap[type] || 'subject',
    startDate: '',
    endDate: '',
  })
}

function jumpContent(email) {
  emailStore.contentData.email = { ...email }
  emailStore.contentData.delType = 'physics'
  emailStore.contentData.showDelete = true
  emailStore.contentData.showUnread = false
  emailStore.contentData.showStar = false
  emailStore.contentData.showReply = false
  router.push({name: 'content', params: {mailbox: 'all-mail'}})
}


function getEmailList(emailId, size) {
  const search = allEmailStore.searchParams
  return allEmailList({
    emailId,
    size,
    timeSort: params.timeSort,
    type: search.status || 'all',
    text: search.text,
    searchType: search.type,
    startDate: search.startDate,
    endDate: search.endDate,
  })
}

// 短时间多条推送合并成一次补拉。
function schedulePullLatest() {
  if (router.currentRoute.value.name !== 'all-email' || !isAutoRefreshEnabled(settingStore.settings.autoRefresh)) return
  if (pullTimer) {
    window.clearTimeout(pullTimer)
  }
  pullTimer = window.setTimeout(() => {
    pullTimer = null
    void pullLatest()
  }, 150)
}

// 按当前列表最新 id 拉取之后的新邮件并插入。
async function pullLatest() {
  const search = allEmailStore.searchParams
  if (router.currentRoute.value.name !== 'all-email' || !isAutoRefreshEnabled(settingStore.settings.autoRefresh)
      || search.text || search.startDate || search.endDate || (search.status && search.status !== 'all' && search.status !== 'receive')) {
    return
  }

  const latestId = sysEmailScroll.value?.latestEmail?.emailId
  if (latestId == null) {
    waitingForList = true
    return
  }
  waitingForList = false
  const version = viewVersion
  const curTimeSort = params.timeSort
  const isCurrent = () => viewVersion === version && router.currentRoute.value.name === 'all-email'
      && search === allEmailStore.searchParams && curTimeSort === params.timeSort && sysEmailScroll.value?.latestEmail != null
      && isAutoRefreshEnabled(settingStore.settings.autoRefresh)

  try {
    const list = await allEmailLatest(latestId)
    if (!isCurrent()) return
    if (list.length >= 50) {
      await sysEmailScroll.value.refreshList()
      return
    }

    for (const email of list.reverse()) {
      if (!isCurrent()) return
      if (sysEmailScroll.value.addItem(email)) await sleep(50)
    }
  } catch (e) {
    if (isCurrent() && (e.code === 401 || e.code === 403)) {
      settingStore.settings.autoRefresh = 1;
      allEmailWs.sync();
    }
    console.error(e)
  }
}

</script>
<style>

@media (max-width: 767px) {
  .el-date-range-picker .el-picker-panel__body {
    min-width: auto;

  }

  .my-date-picker::after {
    content: "";
    position: absolute; /* 脱离文档流，不会撑开 */
    left: 0;
    right: 0;
    height: 20px;
    background: transparent; /* 方便看效果 */
  }

  .el-date-range-picker__content {
    width: 100%;
  }

  .el-date-range-picker {
    width: 300px;
  }

  .el-tooltip .el-picker_popper {
    padding-bottom: 200px;
  }

  .el-date-range-picker__content.is-left {
    border-right: 0;
  }
}

</style>
<style scoped lang="scss">
.email-list-box {
  height: 100%;
  width: 100%;
  overflow: hidden;
}


.clear-email {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.clear-button {
  display: flex;
  align-items: center;
  gap: 15px;

  .el-button {
    width: 100%;
  }
}

:deep(.el-date-editor.el-input__wrapper) {
  width: 303px;
}

</style>
