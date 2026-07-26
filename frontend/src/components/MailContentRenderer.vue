<script setup>
import { ref } from "vue";
import { CloudDownloadRound, ReplyFilled, ForwardFilled, FullscreenRound } from '@vicons/material'
import ShadowHtmlComponent from "./ShadowHtmlComponent.vue";
import { getDownloadEmlUrl } from '../utils/email-parser';
import { utcToLocalDate } from '../utils';
import { useGlobalState } from '../store';

const { preferShowTextMail, useIframeShowMail, useUTCDate, isDark } = useGlobalState();

const props = defineProps({
  mail: {
    type: Object,
    required: true
  },
  enableUserDeleteEmail: {
    type: Boolean,
    default: false
  },
  showReply: {
    type: Boolean,
    default: false
  },
  onDelete: {
    type: Function,
    default: () => { }
  },
  onReply: {
    type: Function,
    default: () => { }
  },
  onForward: {
    type: Function,
    default: () => { }
  },
});

const showTextMail = ref(preferShowTextMail.value);
const showAttachments = ref(false);
const showFullscreen = ref(false);
</script>

<template>
  <div class="mail-content-renderer">
    <n-space>
      <n-tag type="info" size="small">
        {{ utcToLocalDate(mail.created_at, useUTCDate) }}
      </n-tag>
      <n-tag type="info" size="small">
        来自: {{ mail.source }}
      </n-tag>

      <n-popconfirm v-if="enableUserDeleteEmail" @positive-click="onDelete">
        <template #trigger>
          <n-button tertiary type="error" size="small">删除</n-button>
        </template>
        确认删除这封邮件?
      </n-popconfirm>

      <n-button v-if="mail.attachments && mail.attachments.length > 0" size="small" tertiary type="info"
        @click="showAttachments = true">
        附件 ({{ mail.attachments.length }})
      </n-button>

      <n-button tag="a" target="_blank" tertiary type="info" size="small" :download="mail.id + '.eml'"
        :href="getDownloadEmlUrl(mail.raw)">
        <template #icon>
          <n-icon :component="CloudDownloadRound" />
        </template>
        下载原文
      </n-button>

      <n-button v-if="showReply" size="small" tertiary type="info" @click="onReply">
        <template #icon>
          <n-icon :component="ReplyFilled" />
        </template>
        回复
      </n-button>

      <n-button v-if="showReply" size="small" tertiary type="info" @click="onForward">
        <template #icon>
          <n-icon :component="ForwardFilled" />
        </template>
        转发
      </n-button>

      <n-button size="small" tertiary type="info" @click="showTextMail = !showTextMail">
        {{ showTextMail ? '显示 HTML' : '显示纯文本' }}
      </n-button>

      <n-button size="small" tertiary type="info" @click="showFullscreen = true">
        <template #icon>
          <n-icon :component="FullscreenRound" />
        </template>
        全屏
      </n-button>
    </n-space>

    <div class="mail-content" :class="{ 'dark-mode': isDark }">
      <pre v-if="showTextMail" class="mail-text">{{ mail.text }}</pre>
      <iframe v-else-if="useIframeShowMail" :srcdoc="mail.message" class="mail-iframe">
      </iframe>
      <ShadowHtmlComponent v-else :key="mail.id" :htmlContent="mail.message" :isDark="isDark" class="mail-html" />
    </div>
  </div>

  <n-drawer v-model:show="showFullscreen" width="100%" placement="bottom" :trap-focus="false" :block-scroll="false"
    style="height: 100vh;">
    <n-drawer-content :title="mail.subject" closable>
      <div class="fullscreen-mail-content" :class="{ 'dark-mode': isDark }">
        <pre v-if="showTextMail" class="mail-text">{{ mail.text }}</pre>
        <iframe v-else-if="useIframeShowMail" :srcdoc="mail.message" class="mail-iframe">
        </iframe>
        <ShadowHtmlComponent v-else :key="mail.id" :htmlContent="mail.message" :isDark="isDark" class="mail-html" />
      </div>
    </n-drawer-content>
  </n-drawer>

  <n-modal v-model:show="showAttachments" preset="dialog" title="附件">
    <n-list hoverable clickable>
      <n-list-item v-for="row in mail.attachments" v-bind:key="row.id">
        <n-thing :title="row.filename">
          <template #description>
            <n-tag type="info" size="small">{{ row.size }}</n-tag>
          </template>
        </n-thing>
        <template #suffix>
          <n-button tag="a" target="_blank" tertiary type="info" size="small" :download="row.filename" :href="row.url">
            <n-icon :component="CloudDownloadRound" />
          </n-button>
        </template>
      </n-list-item>
    </n-list>
  </n-modal>
</template>

<style scoped>
.mail-content-renderer {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mail-content {
  margin-top: 10px;
  flex: 1;
}

.mail-text {
  white-space: pre-wrap;
  word-wrap: break-word;
  margin: 0;
  padding: 0;
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
}

.dark-mode .mail-text {
  color: #e0e0e0;
}

.mail-iframe {
  width: 100%;
  height: 100%;
  border: none;
  min-height: 400px;
}

.dark-mode .mail-iframe {
  background-color: #fff;
}

.mail-html {
  width: 100%;
  height: 100%;
}

.fullscreen-mail-content {
  height: calc(100vh - 120px);
  overflow: auto;
}

.fullscreen-mail-content .mail-iframe {
  min-height: calc(100vh - 120px);
}
</style>
