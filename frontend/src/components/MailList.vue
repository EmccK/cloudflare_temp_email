<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'

import { useGlobalState } from '../store'
import { api } from '../api'
import { processItem } from '../utils/email-parser'
import { buildReplyModel, buildForwardModel } from '../utils/mail-actions'
import { utcToLocalDate } from '../utils'
import MailContentRenderer from './MailContentRenderer.vue'

const message = useMessage()
const {
  openSettings, useUTCDate, sendMailModel, mainTab, autoRefreshInterval
} = useGlobalState()

const data = ref([])
const count = ref(0)
const page = ref(1)
const pageSize = 20
const expandedNames = ref([])
const countdown = ref(autoRefreshInterval.value)
const timer = ref(null)

const refresh = async () => {
  try {
    const { results, count: total } = await api.fetch(
      `/api/mails?limit=${pageSize}&offset=${(page.value - 1) * pageSize}`
    );
    // 列表标题需要解析 raw 才有 subject
    data.value = await Promise.all((results || []).map(processItem));
    // 后端仅在 offset=0 时返回真实 count，其余页固定返回 0，翻页时沿用首页的值
    if (page.value === 1) {
      count.value = total || 0;
    }
  } catch (error) {
    message.error(error.message || "error");
  } finally {
    countdown.value = autoRefreshInterval.value;
  }
};

const deleteMail = async (id) => {
  try {
    await api.fetch(`/api/mails/${id}`, { method: 'DELETE' });
    message.success('已删除');
    await refresh();
  } catch (error) {
    message.error(error.message || "error");
  }
};

const reply = (mail) => {
  Object.assign(sendMailModel.value, buildReplyModel(mail, '回复'));
  mainTab.value = 'sendmail';
};

const forward = (mail) => {
  Object.assign(sendMailModel.value, buildForwardModel(mail, '转发'));
  mainTab.value = 'sendmail';
};

// 换地址、清空收件箱后回到首页重新加载
const reset = async () => {
  expandedNames.value = [];
  if (page.value === 1) {
    await refresh();
  } else {
    page.value = 1;
  }
};

watch(page, refresh)

onMounted(async () => {
  await refresh();
  // 展开阅读中或翻页后暂停自动刷新，避免列表在眼前跳动
  timer.value = setInterval(() => {
    if (page.value !== 1 || expandedNames.value.length > 0) {
      countdown.value = autoRefreshInterval.value;
      return;
    }
    if (--countdown.value <= 0) {
      refresh();
    }
  }, 1000);
});

onBeforeUnmount(() => {
  clearInterval(timer.value);
});

defineExpose({ refresh, reset })
</script>

<template>
  <div>
    <n-flex justify="space-between" align="center" style="margin-bottom: 10px;">
      <n-text depth="3" style="font-size: 12px;">
        共 {{ count }} 封 · {{ countdown }} 秒后自动刷新
      </n-text>
      <n-pagination v-model:page="page" :page-size="pageSize" :item-count="count" simple size="small" />
    </n-flex>

    <n-empty v-if="data.length === 0" description="还没有收到邮件" style="margin: 40px 0;" />

    <n-collapse v-else v-model:expanded-names="expandedNames" accordion>
      <n-collapse-item v-for="mail in data" :key="mail.id" :name="mail.id">
        <template #header>
          <div class="mail-header">
            <div class="mail-subject">{{ mail.subject || '(无主题)' }}</div>
            <div class="mail-from">{{ mail.source }}</div>
          </div>
        </template>
        <template #header-extra>
          <n-text depth="3" style="font-size: 12px; white-space: nowrap;">
            {{ utcToLocalDate(mail.created_at, useUTCDate) }}
          </n-text>
        </template>

        <MailContentRenderer :mail="mail" :enableUserDeleteEmail="openSettings.enableUserDeleteEmail"
          :showReply="openSettings.enableSendMail" :onDelete="() => deleteMail(mail.id)" :onReply="() => reply(mail)"
          :onForward="() => forward(mail)" />
      </n-collapse-item>
    </n-collapse>
  </div>
</template>

<style scoped>
.mail-header {
  min-width: 0;
  text-align: left;
}

.mail-subject {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-from {
  font-size: 12px;
  opacity: 0.6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
