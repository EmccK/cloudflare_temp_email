<script setup>
import { onMounted, ref, watch } from "vue";

import { useGlobalState } from '../store'
import { api } from '../api'
import { utcToLocalDate } from '../utils';

const message = useMessage()
const { openSettings, useUTCDate } = useGlobalState()

const data = ref([])
const count = ref(0)
const page = ref(1)
const pageSize = 20
const expandedNames = ref([])
const showRawIds = ref([])

const parseSentMail = (item) => {
  try {
    const parsed = JSON.parse(item.raw);
    if (parsed.version == "v2") {
      item.to_mail = parsed.to_name ? `${parsed.to_name} <${parsed.to_mail}>` : parsed.to_mail;
      item.subject = parsed.subject;
      item.is_html = parsed.is_html;
      item.content = parsed.content;
    } else {
      item.to_mail = parsed?.personalizations?.map(
        (p) => p.to?.map((t) => t.email).join(',')
      ).join(';');
      item.subject = parsed.subject;
      item.is_html = (parsed.content[0]?.type != 'text/plain');
      item.content = parsed.content[0]?.value;
    }
    item.raw = JSON.stringify(parsed, null, 2);
  } catch (error) {
    console.error(error);
  }
  return item;
}

const refresh = async () => {
  try {
    const { results, count: total } = await api.fetch(
      `/api/sendbox?limit=${pageSize}&offset=${(page.value - 1) * pageSize}`
    );
    data.value = (results || []).map(parseSentMail);
    // 后端仅在 offset=0 时返回真实 count，其余页固定返回 0，翻页时沿用首页的值
    if (page.value === 1) {
      count.value = total || 0;
    }
  } catch (error) {
    message.error(error.message || "error");
  }
};

const deleteMail = async (id) => {
  try {
    await api.fetch(`/api/sendbox/${id}`, { method: 'DELETE' });
    message.success('已删除');
    await refresh();
  } catch (error) {
    message.error(error.message || "error");
  }
};

const toggleRaw = (id) => {
  const index = showRawIds.value.indexOf(id);
  if (index >= 0) {
    showRawIds.value.splice(index, 1);
  } else {
    showRawIds.value.push(id);
  }
};

watch(page, refresh)

onMounted(refresh)
</script>

<template>
  <div>
    <n-flex justify="space-between" align="center" style="margin-bottom: 10px;">
      <n-button @click="refresh" type="primary" tertiary size="small">刷新</n-button>
      <n-pagination v-model:page="page" :page-size="pageSize" :item-count="count" simple size="small" />
    </n-flex>

    <n-empty v-if="data.length === 0" description="发件箱是空的" style="margin: 40px 0;" />

    <n-collapse v-else v-model:expanded-names="expandedNames" accordion>
      <n-collapse-item v-for="row in data" :key="row.id" :name="row.id">
        <template #header>
          <div class="mail-header">
            <div class="mail-subject">{{ row.subject || '(无主题)' }}</div>
            <div class="mail-to">发往: {{ row.to_mail }}</div>
          </div>
        </template>
        <template #header-extra>
          <n-text depth="3" style="font-size: 12px; white-space: nowrap;">
            {{ utcToLocalDate(row.created_at, useUTCDate) }}
          </n-text>
        </template>

        <n-space style="margin-bottom: 10px;">
          <n-button size="small" tertiary type="info" @click="toggleRaw(row.id)">
            {{ showRawIds.includes(row.id) ? '显示内容' : '显示源码' }}
          </n-button>
          <n-popconfirm v-if="openSettings.enableUserDeleteEmail" @positive-click="() => deleteMail(row.id)">
            <template #trigger>
              <n-button tertiary type="error" size="small">删除</n-button>
            </template>
            确认删除这封邮件?
          </n-popconfirm>
        </n-space>

        <pre v-if="showRawIds.includes(row.id)" class="mail-raw">{{ row.raw }}</pre>
        <pre v-else-if="!row.is_html" class="mail-raw">{{ row.content }}</pre>
        <div v-else v-html="row.content"></div>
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

.mail-to {
  font-size: 12px;
  opacity: 0.6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-raw {
  white-space: pre-wrap;
  word-wrap: break-word;
  margin: 0;
}
</style>
