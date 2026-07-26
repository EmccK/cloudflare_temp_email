<script setup>
import { computed, onMounted, ref } from 'vue'
import {
  DarkModeFilled, LightModeFilled, RefreshFilled, ContentCopyFilled, AutorenewFilled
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

const createAddress = async () => {
  addressError.value = ''
  try {
    const res = await api.fetch('/api/new_address', {
      method: 'POST',
      body: JSON.stringify({ name: '', domain: selectedDomain.value })
    })
    jwt.value = res.jwt
    if (!localAddressCache.value.includes(res.jwt)) {
      localAddressCache.value.push(res.jwt)
    }
    await api.getSettings()
  } catch (error) {
    addressError.value = error.message || '创建地址失败'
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
  await createAddress()
  if (!addressError.value) {
    message.success('已换新地址')
    mailListRef.value?.reset()
  }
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
          <n-select v-if="openSettings.domains.length > 1" v-model:value="selectedDomain"
            :options="openSettings.domains" size="small" style="width: 180px;" />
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
</style>
