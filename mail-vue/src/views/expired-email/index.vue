<template>
  <div class="email-list-box">
    <emailScroll
        ref="expiredEmailScroll"
        :get-email-list="getEmailList"
        :show-star="false"
        show-user-info
        show-status
        :allow-delete="false"
        :show-checkbox="canDelete"
        action-left="4px"
        :show-account-icon="false"
        :time-sort="params.timeSort"
        :search-params="searchParams"
        type="all-email"
        @jump="jumpContent"
        @refresh-before="refreshBefore"
        @right-search="rightSearch"
        @selection-change="selectionChange"
    >
      <template #first>
        <div class="filter-toolbar">
          <el-select v-model="searchType" class="search-type" size="small" :aria-label="$t('searchType')">
            <el-option :label="$t('sender')" value="sender"/>
            <el-option :label="$t('subject')" value="subject"/>
            <el-option :label="$t('user')" value="user"/>
            <el-option :label="$t('selectEmail')" value="account"/>
          </el-select>
          <el-input
              v-model="searchValue"
              :placeholder="$t('searchByContent')"
              :aria-label="$t('searchMail')"
              class="search-input"
              size="small"
              clearable
              @keyup.enter="search"
              @clear="search"
          />
          <el-select v-model="params.type" class="status-select" size="small" :aria-label="$t('mailStatus')" @change="search">
            <el-option :label="$t('all')" value="all"/>
            <el-option :label="$t('received')" value="receive"/>
            <el-option :label="$t('sent')" value="send"/>
            <el-option :label="$t('selectDeleted')" value="delete"/>
            <el-option :label="$t('noRecipientTitle')" value="noone"/>
          </el-select>
          <el-select v-model="dayType" class="days-select" size="small" :aria-label="$t('expiredEmail')" @change="daysChange">
            <el-option :label="$t('expiredEmailSevenDays')" value="7"/>
            <el-option :label="$t('expiredEmailFourteenDays')" value="14"/>
            <el-option :label="$t('expiredEmailThirtyDays')" value="30"/>
            <el-option :label="$t('custom')" value="custom"/>
          </el-select>
          <el-input-number
              v-if="dayType === 'custom'"
              v-model="customDays"
              class="custom-days"
              :aria-label="$t('custom')"
              :min="1"
              :max="3650"
              :step="1"
              size="small"
              @change="daysChange"
          />
          <div class="filter-actions">
            <MailToolbarButton :label="$t('search')" icon="iconoir:search" @click="search"/>
            <MailToolbarButton :label="$t('sortByTime')" :aria-pressed="Boolean(params.timeSort)"
                               :icon="params.timeSort ? 'material-symbols-light:timer-arrow-up-outline' : 'material-symbols-light:timer-arrow-down-outline'"
                               :size="26" @click="changeTimeSort"/>
          </div>
        </div>
      </template>
      <template #afterReload>
        <div v-if="canDelete" class="filter-actions">
          <MailToolbarButton v-if="selectedEmailCount" :label="$t('deletePermanently')" icon="uiw:delete"
                             :size="16" :disabled="deleting" @click="deleteSelected"/>
          <MailToolbarButton :label="$t('clearEmail')" icon="fluent:broom-sparkle-16-regular"
                             :size="22" :disabled="deleting" @click="deleteCurrentExpired"/>
        </div>
      </template>
    </emailScroll>
  </div>
</template>

<script setup>
import {computed, reactive, ref} from "vue";
import MailToolbarButton from "@/components/mail-toolbar-button/index.vue";
import router from "@/router/index.js";
import emailScroll from "@/components/email-scroll/index.vue";
import {useEmailStore} from "@/store/email.js";
import {useI18n} from "vue-i18n";
import {trimMailSearch} from "@/utils/mail-search.js";
import {hasPerm} from "@/perm/perm.js";
import {useMailActions} from "@/composables/useMailActions.js";
import {expiredEmailBatchDelete, expiredEmailDelete, expiredEmailList} from "@/request/expired-email.js";

defineOptions({
  name: 'expired-email'
})

const {t} = useI18n()
const emailStore = useEmailStore()
const {changeMail} = useMailActions()
const expiredEmailScroll = ref(null)
const searchValue = ref('')
const searchType = ref('sender')
const searchParams = ref({type: '', text: ''})
const selectedEmailCount = ref(0)
const customDays = ref(30)
const dayType = ref('30')
const deleting = ref(false)
const canDelete = computed(() => hasPerm('all-email:delete'))

const params = reactive({timeSort: 0, type: 'all'})
const searchFields = {sender: 'name', subject: 'subject', user: 'userEmail', account: 'accountEmail'}
const currentDays = computed(() => dayType.value === 'custom' ? normalizeDays(customDays.value) : Number(dayType.value))
const filters = computed(() => {
  const {type, text} = searchParams.value
  const query = {days: currentDays.value, ...params}
  if (text) query[searchFields[type]] = text
  return query
})

function normalizeDays(value) {
  const days = Number(value)
  if (!days || Number.isNaN(days) || days < 1) return 30
  return Math.min(3650, Math.floor(days))
}

function daysChange() {
  if (dayType.value === 'custom') {
    customDays.value = normalizeDays(customDays.value)
  }
  search()
}

function getEmailList(emailId, size) {
  return expiredEmailList({emailId, size, ...filters.value})
}

function selectionChange(rows) {
  selectedEmailCount.value = rows.length
}

function refreshBefore() {
  searchValue.value = ''
  searchType.value = 'sender'
  searchParams.value = {type: '', text: ''}
  params.timeSort = 0
  params.type = 'all'
}

function rightSearch(type, value) {
  const field = type === 'name' ? 'sender' : type
  if (!Object.hasOwn(searchFields, field)) return
  searchType.value = field
  searchValue.value = value || ''
  search()
}

function search() {
  searchParams.value = {type: searchType.value, text: trimMailSearch(searchValue.value)}
  expiredEmailScroll.value?.refreshList()
}

function changeTimeSort() {
  params.timeSort = params.timeSort ? 0 : 1
  search()
}

function jumpContent(email) {
  emailStore.contentData.email = email
  emailStore.contentData.delType = 'physics'
  emailStore.contentData.showDelete = canDelete.value
  emailStore.contentData.showStar = false
  emailStore.contentData.showReply = false
  emailStore.contentData.showUnread = false
  router.push({name: 'content', params: {mailbox: 'expired-email'}})
}

async function deleteSelected() {
  if (!canDelete.value || deleting.value) return
  const emailIds = expiredEmailScroll.value?.getSelectedMails().map(item => item.emailId) || []
  if (!emailIds.length) return

  deleting.value = true
  try {
    if (await changeMail('physics', emailIds, expiredEmailDelete, 'delEmailsConfirm')) {
      expiredEmailScroll.value?.refreshList()
    }
  } finally {
    deleting.value = false
  }
}

async function deleteCurrentExpired() {
  if (!canDelete.value || deleting.value) return
  const query = filters.value

  deleting.value = true
  try {
    const confirmed = await ElMessageBox.confirm(t('expiredEmailClearConfirm'), {
      confirmButtonText: t('confirm'),
      cancelButtonText: t('cancel'),
      type: 'warning'
    }).catch(() => false)
    if (!confirmed) return

    const data = await expiredEmailBatchDelete(query)
    ElMessage({
      message: t('expiredEmailClearSuccess', {total: data?.total || 0}),
      type: 'success',
      plain: true
    })
    expiredEmailScroll.value?.refreshList()
  } finally {
    deleting.value = false
  }
}
</script>

<style scoped lang="scss">
.email-list-box {
  height: 100%;
  width: 100%;
  overflow: hidden;
}

.filter-toolbar,
.filter-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.filter-toolbar {
  --el-component-size-small: 28px;
  padding-block: 4px;
}

.search-input {
  width: min(185px, 100%);
}

.search-type,
.status-select,
.days-select {
  width: 110px;
  max-width: 100%;
}

.custom-days {
  width: 106px;
}
</style>
