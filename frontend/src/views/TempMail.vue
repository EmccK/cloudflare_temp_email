<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import {
  DarkModeFilled, LightModeFilled, RefreshFilled, ContentCopyFilled, AutorenewFilled, TuneFilled
} from '@vicons/material'

import { useGlobalState } from '../store'
import { api } from '../api'
import { hashPassword } from '../utils'
import AddressSelect from '../components/AddressSelect.vue'
import MailList from '../components/MailList.vue'
import SendBox from '../components/SendBox.vue'
import SendMail from '../components/SendMail.vue'

const message = useMessage()
const {
  isDark, toggleDark, loading, auth, jwt, localAddressCache,
  openSettings, settings, mainTab, showAddressCredential,
  useUTCDate, preferShowTextMail, useIframeShowMail, autoRefreshInterval
} = useGlobalState()

const initializing = ref(true)
const passwordInput = ref('')
const passwordVerified = ref(false)
const addressError = ref('')
const selectedDomain = ref('')
const mailListRef = ref(null)

const needPassword = computed(() => openSettings.value.needAuth && !passwordVerified.value)

const verifyPassword = async (raw) => {
  await api.fetch('/open_api/site_login', {
    method: 'POST',
    body: JSON.stringify({ password: await hashPassword(raw) })
  })
}

const submitPassword = async () => {
  if (!passwordInput.value) {
    message.error('请输入访问密码')
    return
  }
  try {
    await verifyPassword(passwordInput.value)
    auth.value = passwordInput.value
    passwordVerified.value = true
    passwordInput.value = ''
    await setupAddress()
  } catch (error) {
    message.error('访问密码不正确')
  }
}

const createAddress = async ({ name = '', domain, enableRandomSubdomain = false } = {}) => {
  addressError.value = ''
  try {
    const res = await api.fetch('/api/new_address', {
      method: 'POST',
      body: JSON.stringify({
        name,
        domain: domain || selectedDomain.value,
        enableRandomSubdomain,
      })
    })
    jwt.value = res.jwt
    if (!localAddressCache.value.includes(res.jwt)) {
      localAddressCache.value.push(res.jwt)
    }
    await api.getSettings()
    return true
  } catch (error) {
    addressError.value = error.message || '创建地址失败'
    return false
  }
}

const setupAddress = async () => {
  if (jwt.value) {
    try {
      await api.getSettings()
    } catch (error) {
      // 凭证失效，下面重新建址
      jwt.value = ''
    }
    if (settings.value.address) return
  }
  await createAddress()
}

const changeAddress = async () => {
  if (await createAddress()) {
    message.success('已换新地址')
    mailListRef.value?.reset()
  }
}

// 自定义地址
const showCustom = ref(false)
const customName = ref('')
const customDomain = ref('')
const customRandomSubdomain = ref(false)

// 后端会用同样的正则过滤名称，这里先过滤好避免创建出与输入不一致的地址
const nameRegex = computed(() => {
  try {
    if (openSettings.value.addressRegex) {
      return new RegExp(openSettings.value.addressRegex, 'g')
    }
  } catch (error) {
    console.error(error)
  }
  return /[^a-z0-9]/g
})

const canUseRandomSubdomain = computed(() =>
  (openSettings.value.randomSubdomainDomains || []).includes(customDomain.value)
)

watch(canUseRandomSubdomain, (enabled) => {
  if (!enabled) customRandomSubdomain.value = false
})

const customPreview = computed(() => {
  const name = openSettings.value.disableCustomAddressName ? '(随机)' : (customName.value || '(随机)')
  const domain = customRandomSubdomain.value ? `(随机).${customDomain.value}` : customDomain.value
  return `${name}@${domain}`
})

const openCustom = () => {
  customName.value = ''
  customDomain.value = selectedDomain.value || openSettings.value.domains[0]?.value || ''
  customRandomSubdomain.value = false
  showCustom.value = true
}

// 返回 false 时 naive-ui 会阻止弹窗关闭，失败时留在弹窗内显示原因
const submitCustom = async () => {
  const name = openSettings.value.disableCustomAddressName
    ? ''
    : customName.value.trim().replace(nameRegex.value, '').toLowerCase()

  if (!openSettings.value.disableCustomAddressName && name && name.length < openSettings.value.minAddressLen) {
    message.error(`名称至少 ${openSettings.value.minAddressLen} 个字符`)
    return false
  }

  if (!await createAddress({
    name,
    domain: customDomain.value,
    enableRandomSubdomain: customRandomSubdomain.value,
  })) {
    message.error(addressError.value)
    return false
  }

  selectedDomain.value = customDomain.value
  message.success('地址已创建')
  mailListRef.value?.reset()
  return true
}

const copyAddress = async () => {
  try {
    await navigator.clipboard.writeText(settings.value.address)
    message.success('地址已复制')
  } catch (error) {
    message.error('复制失败，请手动选中复制')
  }
}

const clearInbox = async () => {
  try {
    await api.fetch('/api/clear_inbox', { method: 'DELETE' })
    message.success('收件箱已清空')
    mailListRef.value?.reset()
  } catch (error) {
    message.error(error.message || 'error')
  }
}

const deleteAddress = async () => {
  try {
    await api.fetch('/api/delete_address', { method: 'DELETE' })
    localAddressCache.value = localAddressCache.value.filter((item) => item !== jwt.value)
    jwt.value = ''
    location.reload()
  } catch (error) {
    message.error(error.message || 'error')
  }
}

onMounted(async () => {
  try {
    await api.getOpenSettings()
    selectedDomain.value = openSettings.value.domains[0]?.value || ''
    if (openSettings.value.title) {
      document.title = openSettings.value.title
    }

    if (!openSettings.value.needAuth) {
      passwordVerified.value = true
    } else if (auth.value) {
      // 本地存的密码可能已经改了，用同一个校验接口幂等地重验一次
      try {
        await verifyPassword(auth.value)
        passwordVerified.value = true
      } catch (error) {
        auth.value = ''
      }
    }

    if (!needPassword.value) {
      await setupAddress()
    }
  } catch (error) {
    message.error(error.message || '加载配置失败')
  } finally {
    initializing.value = false
  }
})
</script>

<template>
  <div class="page">
    <div class="topbar">
      <h2 class="title">{{ openSettings.title || '临时邮箱' }}</h2>
      <n-button text @click="toggleDark()">
        <template #icon>
          <n-icon :component="isDark ? LightModeFilled : DarkModeFilled" />
        </template>
      </n-button>
    </div>

    <n-spin v-if="initializing" style="margin-top: 80px;" />

    <n-card v-else-if="needPassword" :bordered="false" embedded class="password-card">
      <p>请输入访问密码</p>
      <n-input v-model:value="passwordInput" type="password" show-password-on="click" placeholder="访问密码"
        @keyup.enter="submitPassword" />
      <n-button type="primary" block strong secondary style="margin-top: 12px;" :loading="loading"
        @click="submitPassword">
        进入
      </n-button>
    </n-card>

    <template v-else>
      <n-card :bordered="false" embedded>
        <n-alert v-if="addressError" type="error" :show-icon="false" :bordered="false" style="margin-bottom: 12px;">
          {{ addressError }}
        </n-alert>

        <div class="address-box">
          <span class="address-text">{{ settings.address || '暂无地址' }}</span>
          <n-button v-if="settings.address" text @click="copyAddress">
            <template #icon>
              <n-icon :component="ContentCopyFilled" />
            </template>
          </n-button>
        </div>

        <n-flex justify="center" align="center" style="margin-top: 12px;" :wrap="true">
          <n-popconfirm @positive-click="changeAddress">
            <template #trigger>
              <n-button tertiary size="small" :disabled="!openSettings.enableUserCreateEmail">
                <template #icon>
                  <n-icon :component="AutorenewFilled" />
                </template>
                换一个
              </n-button>
            </template>
            换新地址后，当前地址仍可在「切换地址」里找回。
          </n-popconfirm>
          <n-button tertiary size="small" :disabled="!openSettings.enableUserCreateEmail" @click="openCustom">
            <template #icon>
              <n-icon :component="TuneFilled" />
            </template>
            自定义
          </n-button>
          <n-button tertiary size="small" :loading="loading" @click="mailListRef?.refresh()">
            <template #icon>
              <n-icon :component="RefreshFilled" />
            </template>
            刷新
          </n-button>
          <AddressSelect v-if="localAddressCache.length > 1" size="small" />
        </n-flex>
      </n-card>

      <n-card :bordered="false" embedded v-if="settings.address">
        <n-tabs v-model:value="mainTab" type="line" justify-content="center">
          <n-tab-pane name="mailbox" tab="收件箱">
            <MailList ref="mailListRef" />
          </n-tab-pane>
          <n-tab-pane v-if="openSettings.enableSendMail" name="sendmail" tab="发信">
            <SendMail />
          </n-tab-pane>
          <n-tab-pane v-if="openSettings.enableSendMail" name="sendbox" tab="发件箱">
            <SendBox />
          </n-tab-pane>
          <n-tab-pane name="settings" tab="设置">
            <div class="settings">
              <n-flex justify="space-between" align="center">
                <span>深色模式</span>
                <n-switch :value="isDark" @update:value="toggleDark()" />
              </n-flex>
              <n-flex justify="space-between" align="center">
                <span>使用 UTC 时间</span>
                <n-switch v-model:value="useUTCDate" />
              </n-flex>
              <n-flex justify="space-between" align="center">
                <span>优先显示纯文本</span>
                <n-switch v-model:value="preferShowTextMail" />
              </n-flex>
              <n-flex justify="space-between" align="center">
                <span>用 iframe 渲染邮件</span>
                <n-switch v-model:value="useIframeShowMail" />
              </n-flex>
              <n-flex justify="space-between" align="center">
                <span>自动刷新间隔（秒）</span>
                <n-input-number v-model:value="autoRefreshInterval" :min="10" :max="600" size="small"
                  style="width: 140px;" />
              </n-flex>

              <n-divider />

              <n-button secondary block strong @click="showAddressCredential = true">
                查看地址凭证
              </n-button>
              <n-popconfirm v-if="openSettings.enableUserDeleteEmail" @positive-click="clearInbox">
                <template #trigger>
                  <n-button type="warning" secondary block strong>清空收件箱</n-button>
                </template>
                确认清空收件箱?此操作不可恢复。
              </n-popconfirm>
              <n-popconfirm v-if="openSettings.enableUserDeleteEmail" @positive-click="deleteAddress">
                <template #trigger>
                  <n-button type="error" secondary block strong>删除当前地址</n-button>
                </template>
                确认删除当前地址?该地址下的邮件会一并删除。
              </n-popconfirm>
            </div>
          </n-tab-pane>
        </n-tabs>
      </n-card>
    </template>

    <n-modal v-model:show="showCustom" preset="dialog" title="新建自定义地址" positive-text="创建" negative-text="取消"
      @positive-click="submitCustom" @negative-click="showCustom = false">
      <n-form :show-feedback="false">
        <n-form-item label="名称" label-placement="top">
          <n-input-group>
            <n-input v-if="!openSettings.disableCustomAddressName" v-model:value="customName" placeholder="留空则随机生成"
              :maxlength="openSettings.maxAddressLen" show-count @keyup.enter="submitCustom" />
            <n-input v-else value="由服务端随机生成" disabled />
            <n-input-group-label>@</n-input-group-label>
            <n-select v-model:value="customDomain" :options="openSettings.domains" :consistent-menu-width="false"
              style="min-width: 140px;" />
          </n-input-group>
        </n-form-item>

        <n-form-item v-if="canUseRandomSubdomain" label-placement="top" style="margin-top: 12px;">
          <div>
            <n-checkbox v-model:checked="customRandomSubdomain">使用随机二级域名</n-checkbox>
            <p class="custom-tip">
              地址形如 name@随机串.{{ customDomain }}，需要该域名已配置通配 MX 记录才能收信。
            </p>
          </div>
        </n-form-item>

        <n-alert type="info" :show-icon="false" :bordered="false" style="margin-top: 12px;">
          将创建：{{ customPreview }}
        </n-alert>
      </n-form>
    </n-modal>

    <n-modal v-model:show="showAddressCredential" preset="dialog" title="地址凭证">
      <p>凭证等同于该地址的密码，用于在其他设备上恢复此邮箱，请妥善保存。</p>
      <n-card embedded>
        <b class="credential">{{ jwt }}</b>
      </n-card>
    </n-modal>
  </div>
</template>

<style scoped>
.page {
  max-width: 900px;
  margin: 0 auto;
  padding: 0 12px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 4px;
}

.title {
  margin: 0;
  font-size: 18px;
}

.password-card {
  max-width: 360px;
  margin: 60px auto 0;
  text-align: left;
}

.n-card {
  margin-top: 12px;
}

.address-box {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px;
  border-radius: 6px;
  background-color: rgba(128, 128, 128, 0.1);
}

.address-text {
  font-size: 17px;
  font-weight: 500;
  word-break: break-all;
}

.settings {
  max-width: 480px;
  margin: 0 auto;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.credential {
  word-break: break-all;
  font-size: 12px;
}

.custom-tip {
  margin: 6px 0 0;
  font-size: 12px;
  opacity: 0.7;
}
</style>
