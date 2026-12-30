<template>
  <div class="share-page">
    <header class="share-header">
      <div class="share-branding">
        <h1 class="share-title">{{ $t('sharedInbox') }}</h1>
        <div v-if="meta.accountEmail || !invalid" class="share-account">{{ meta.accountEmail || $t('loading') }}</div>
      </div>
      <div class="share-actions">
        <MailToolbarButton :label="$t('refresh')" icon="ion:reload" :size="18" :disabled="loading || loadingMore" @click="refresh"/>
        <MailToolbarButton v-if="meta.accountEmail" :label="$t('copy')" icon="fluent-color:clipboard-24" :disabled="loading" @click="copyAccount"/>
      </div>
    </header>

    <main v-if="invalid" class="invalid">
      <el-empty :description="$t('shareLinkInvalid')"/>
    </main>

    <main v-else class="share-main">
      <section class="mail-list" :aria-label="$t('sharedInbox')" :aria-busy="loading || loadingMore">
        <button
            v-for="item in emails"
            :key="item.emailId"
            type="button"
            class="mail-item"
            :class="{active: selectedEmailId === item.emailId}"
            :aria-pressed="selectedEmailId === item.emailId"
            :disabled="loading"
            @click="openDetail(item)"
        >
          <span class="mail-item-top">
            <span class="sender">{{ item.name || item.sendEmail || $t('unknown') }}</span>
            <span class="time">{{ fromNow(item.createTime) }}</span>
          </span>
          <span class="subject">{{ item.subject || $t('noSubject') }}</span>
          <span class="preview">{{ htmlToText(item) }}</span>
        </button>
        <div class="list-footer">
          <el-button v-if="!noMore && emails.length" text :disabled="loading" :loading="loadingMore" @click="loadMore">{{ $t('loadMore') }}</el-button>
          <span v-else-if="noMore && emails.length">{{ $t('noMoreData') }}</span>
          <el-empty v-else-if="!loading" :description="$t('noMessagesFound')"/>
        </div>
      </section>

      <section class="mail-detail" v-loading="loading || detailLoading" :aria-busy="loading || detailLoading">
        <el-empty v-if="!selectedEmail && !loading && !detailLoading" :description="$t('selectEmailToView')"/>
        <div v-if="selectedEmail" class="detail-content">
          <h2 class="detail-title">{{ selectedEmail.subject || $t('noSubject') }}</h2>
          <div class="detail-meta">
            <div class="detail-field"><strong>{{ $t('from') }}</strong><span>{{ selectedEmail.name || $t('unknown') }} &lt;{{ selectedEmail.sendEmail }}&gt;</span></div>
            <div class="detail-field"><strong>{{ $t('recipient') }}</strong><span>{{ formatReceive(selectedEmail.recipient) }}</span></div>
            <time class="detail-date">{{ formatDetailDate(selectedEmail.createTime) }}</time>
          </div>
          <ShadowHtml class="shadow-html" :html="formatImage(selectedEmail.content)" v-if="selectedEmail.content"/>
          <pre v-else class="email-text">{{ selectedEmail.text }}</pre>
          <section class="att" v-if="selectedEmail.attList?.length" :aria-label="$t('attachments')">
            <div class="att-title"><span>{{ $t('attachments') }}</span><span>{{ $t('attCount', {total: selectedEmail.attList.length}) }}</span></div>
            <div class="att-box">
              <div class="att-item" v-for="att in selectedEmail.attList" :key="att.attId">
                <div class="att-icon" aria-hidden="true"><Icon v-bind="getIconByName(att.filename)"/></div>
                <div class="att-name" :title="att.filename">{{ att.filename }}</div>
                <span class="att-size">{{ formatBytes(att.size) }}</span>
                <a class="download-link" :href="cvtR2Url(att.key)" :aria-label="$t('download') + ' ' + att.filename" download><Icon icon="system-uicons:push-down" width="20" height="20" aria-hidden="true"/></a>
              </div>
            </div>
          </section>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup>
import {onMounted, reactive, ref} from "vue";
import {useRoute} from "vue-router";
import {Icon} from "@iconify/vue";
import MailToolbarButton from "@/components/mail-toolbar-button/index.vue";
import {useI18n} from "vue-i18n";
import ShadowHtml from "@/components/shadow-html/index.vue";
import {publicEmailShareDetail, publicEmailShareList, publicEmailShareMeta} from "@/request/email-share.js";
import {formatDetailDate, fromNow} from "@/utils/day.js";
import {cvtR2Url, toOssDomain} from "@/utils/convert.js";
import {useSettingStore} from "@/store/setting.js";
import {formatBytes} from "@/utils/file-utils.js";
import {getIconByName} from "@/utils/icon-utils.js";
import {emailHtmlToText} from "@/utils/email-html.js";

const route = useRoute()
const {t} = useI18n()
const settingStore = useSettingStore()
const token = String(route.params.token || '')
const meta = reactive({
  accountEmail: '',
  expireTime: null
})
const emails = ref([])
const selectedEmail = ref(null)
const selectedEmailId = ref(null)
const detailLoading = ref(false)
let detailRequestId = 0
const loading = ref(false)
const loadingMore = ref(false)
const noMore = ref(false)
const invalid = ref(false)
const pageSize = 30

onMounted(refresh)

async function refresh() {
  if (loading.value || loadingMore.value) return
  ++detailRequestId
  selectedEmailId.value = null
  selectedEmail.value = null
  detailLoading.value = false
  loading.value = true
  try {
    if (!meta.accountEmail) {
      const data = await publicEmailShareMeta(token)
      meta.accountEmail = data.accountEmail
      meta.expireTime = data.expireTime
    }
    const data = await publicEmailShareList({token, emailId: 0, size: pageSize, timeSort: 0})
    emails.value = data.list || []
    noMore.value = emails.value.length < pageSize
    invalid.value = false
    if (emails.value.length) await openDetail(emails.value[0])
  } catch {
    invalid.value = true
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (loading.value || loadingMore.value || noMore.value) return
  loadingMore.value = true
  try {
    const lastId = emails.value.length ? emails.value.at(-1).emailId : 0
    const data = await publicEmailShareList({token, emailId: lastId, size: pageSize, timeSort: 0})
    emails.value.push(...(data.list || []))
    noMore.value = (data.list || []).length < pageSize
  } finally {
    loadingMore.value = false
  }
}

async function openDetail(email) {
  const requestId = ++detailRequestId
  selectedEmailId.value = email.emailId
  selectedEmail.value = null
  detailLoading.value = true
  try {
    const data = await publicEmailShareDetail(token, email.emailId)
    if (requestId === detailRequestId) selectedEmail.value = data.email
  } catch {
    if (requestId === detailRequestId) invalid.value = true
  } finally {
    if (requestId === detailRequestId) detailLoading.value = false
  }
}

async function copyAccount() {
  try {
    await navigator.clipboard.writeText(meta.accountEmail)
    ElMessage({message: t('copySuccessMsg'), type: 'success', plain: true})
  } catch {
    ElMessage({message: t('copyFailMsg'), type: 'error', plain: true})
  }
}

function htmlToText(email) {
  return cleanText(email.summary || email.text || emailHtmlToText(email.content))
}

function cleanText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim()
}

function formatImage(content) {
  const domain = settingStore.settings.r2Domain
  return String(content || '').replace(/{{domain}}/g, toOssDomain(domain) + '/')
}

function formatReceive(recipient) {
  try {
    return JSON.parse(recipient || '[]').map(item => item.address).join(', ')
  } catch (e) {
    return ''
  }
}
</script>

<style scoped lang="scss">
.share-page {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
}

.share-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
  min-height: 58px;
  padding: 9px 15px;
  box-shadow: var(--header-actions-border);
}

.share-branding {
  min-width: 0;
}

.share-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.5;
}

.share-account {
  margin-top: 3px;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}

.share-actions {
  display: flex;
  flex: none;
  gap: 4px;
}

.share-main {
  display: grid;
  grid-template-columns: minmax(280px, 390px) minmax(0, 1fr);
  min-width: 0;
  min-height: 0;
}

.mail-list {
  overflow-y: auto;
  overscroll-behavior: contain;
  border-right: 1px solid var(--el-border-color-lighter);
}

.mail-item {
  display: block;
  width: 100%;
  padding: 12px 15px;
  border: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  border-radius: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease;
}

.mail-item:hover,
.mail-item.active {
  background: var(--email-hover-background);
}

.mail-item:focus-visible,
.download-link:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.mail-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sender,
.subject,
.preview {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.sender {
  font-weight: 600;
}

.time,
.preview {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.subject {
  display: block;
  margin-top: 6px;
}

.preview {
  display: block;
  margin-top: 4px;
}

.list-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 52px;
  color: var(--el-text-color-secondary);
}

.mail-detail {
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.detail-content {
  padding: 12px 20px 32px;
}

.detail-title {
  margin: 0 0 10px;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.detail-meta {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 10px;
  row-gap: 6px;
  align-items: baseline;
  color: var(--el-text-color-regular);
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding-bottom: 10px;
  margin-bottom: 16px;
}

.detail-field {
  display: contents;
}

.detail-field strong {
  white-space: nowrap;
}

.detail-field > span {
  min-width: 0;
  overflow-wrap: anywhere;
}

.detail-date {
  grid-column: 1 / -1;
}

.email-text {
  font: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.att {
  width: fit-content;
  max-width: 100%;
  margin-top: 24px;
  padding: 14px;
  border: 1px solid var(--light-border-color);
  border-radius: var(--el-border-radius-base);
}

.att-title {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  font-weight: 700;
}

.att-box {
  display: grid;
  gap: 8px;
  width: clamp(180px, 42vw, 600px);
  max-width: 100%;
}

.att-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 6px 8px;
  border-radius: var(--el-border-radius-small);
  background: var(--light-ill);
}

.att-icon {
  display: grid;
  align-items: center;
  color: var(--el-text-color-secondary);
}

.att-name {
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  text-overflow: ellipsis;
}

.att-size {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.download-link {
  display: grid;
  place-items: center;
  padding: 3px;
  color: var(--el-text-color-secondary);
  border-radius: var(--el-border-radius-base);
}

.invalid {
  display: flex;
  align-items: center;
  justify-content: center;
}

@media (max-width: 900px) {
  .share-main {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(220px, 42dvh) minmax(0, 1fr);
  }

  .mail-list {
    border-right: 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
}
</style>
