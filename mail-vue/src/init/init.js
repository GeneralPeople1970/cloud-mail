import {useUserStore} from "@/store/user.js";
import {useSettingStore} from "@/store/setting.js";
import {useAccountStore} from "@/store/account.js";
import {useEmailStore} from '@/store/email.js'
import {loginUserInfo} from "@/request/my.js";
import {permsToRouter} from "@/perm/perm.js";
import router from "@/router";
import {websiteConfig} from "@/request/setting.js";
import i18n from "@/i18n/index.js";
import {setDebugEnabled} from "@/utils/debug-capture.js";

export async function init() {
    document.title = '\u200B'

    const settingStore = useSettingStore();

    const token = localStorage.getItem('token');
    if (!settingStore.lang) {
        let lang = navigator.language.split('-')[0]
        lang = lang === 'zh' ? lang : 'en'
        settingStore.lang = lang
    }

    i18n.global.locale.value = settingStore.lang

    const [setting] = await Promise.all([
        loadWebsiteConfig(),
        token ? initUser().catch(error => console.error(error)) : null
    ])
    applyWebsiteConfig(setting)
}

export async function initUser() {
    const emailStore = useEmailStore()
    const accountStore = useAccountStore()
    emailStore.folders = []
    emailStore.foldersLoaded = false
    const [user] = await Promise.all([
        loginUserInfo(),
        emailStore.loadFolders().catch(error => console.error(error))
    ])
    accountStore.currentAccountId = user.account.accountId
    accountStore.currentAccount = user.account
    useUserStore().user = user
    for (const route of permsToRouter(user.permKeys)) {
        router.addRoute('layout', route)
    }
}

export function applyWebsiteConfig(config) {
    const setting = normalizeWebsiteConfig(config)
    const settingStore = useSettingStore()
    settingStore.settings = setting
    settingStore.domainList = setting.domainList
    document.title = setting.title
    setDebugEnabled(setting.debug === 1)
    return setting
}

async function loadWebsiteConfig() {
    try {
        return await websiteConfig();
    } catch (error) {
        console.error('websiteConfig failed', error);
        return {};
    }
}

function normalizeWebsiteConfig(setting = {}) {
    return {
        ...setting,
        title: setting.title || 'Cloud Mail',
        domainList: Array.isArray(setting.domainList) ? setting.domainList : [],
        background: setting.background || '',
        r2Domain: setting.r2Domain || '',
        loginOpacity: setting.loginOpacity ?? 1,
        loginDarkenFactor: setting.loginDarkenFactor ?? 0,
        manyEmail: setting.manyEmail ?? 0,
        addEmail: setting.addEmail ?? 0,
        register: setting.register ?? 1,
        loginDomain: setting.loginDomain ?? 1,
        linuxdoSwitch: Number(setting.linuxdoSwitch) === 0 ? 0 : 1,
        githubSwitch: Number(setting.githubSwitch) === 0 ? 0 : 1,
        googleSwitch: Number(setting.googleSwitch) === 0 ? 0 : 1,
        minEmailPrefix: setting.minEmailPrefix ?? 1,
        randomEmailSubdomains: setting.randomEmailSubdomains ?? '',
        randomEmailLength: setting.randomEmailLength ?? 10,
        randomEmailMode: setting.randomEmailMode || 'letters,numbers',
        randomEmailDomainSource: setting.randomEmailDomainSource === 'custom' ? 'custom' : 'cloudflare',
        randomEmailDomainList: setting.randomEmailDomainList || '',
        randomEmailAvailableDomainList: Array.isArray(setting.randomEmailAvailableDomainList)
            ? setting.randomEmailAvailableDomainList
            : (Array.isArray(setting.domainList) ? setting.domainList : []),
        debug: Number(setting.debug) === 1 ? 1 : 0,
        sidebarMenuConfig: setting.sidebarMenuConfig || '',
        authDomainSource: setting.authDomainSource === 'custom' ? 'custom' : 'cloudflare',
        authDomainList: setting.authDomainList || '',
        loginRegisterDomainList: Array.isArray(setting.loginRegisterDomainList)
            ? setting.loginRegisterDomainList
            : (Array.isArray(setting.domainList) ? setting.domainList : [])
    };
}
