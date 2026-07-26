<script setup>
import '@wangeditor/editor/dist/css/style.css'
import { Editor, Toolbar } from '@wangeditor/editor-for-vue'
import { onMounted, onBeforeUnmount, ref, shallowRef } from 'vue'

import { useGlobalState } from '../store'
import { api } from '../api'

const message = useMessage()
const isPreview = ref(false)
const editorRef = shallowRef()
const sending = ref(false)

const { settings, sendMailModel, mainTab } = useGlobalState()

const contentTypes = [
    { label: '纯文本', value: 'text' },
    { label: 'HTML', value: 'html' },
    { label: '富文本', value: 'rich' },
]

const normalizeSendMailText = (content) => {
    return content
        .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
}

const hasSendMailContent = (content, contentType) => {
    if (typeof content !== 'string' || !content) {
        return false
    }

    if (contentType === 'text') {
        return normalizeSendMailText(content).length > 0
    }

    const container = document.createElement('div')
    container.innerHTML = content
    container.querySelectorAll('script, style, noscript, template').forEach((node) => node.remove())

    const plainContent = normalizeSendMailText(container.textContent ?? '')
    if (plainContent.length > 0) {
        return true
    }

    return Boolean(container.querySelector('img, audio, video, iframe, svg, canvas, table'))
}

const send = async () => {
    if (sending.value) {
        return
    }

    const subject = `${sendMailModel.value.subject ?? ''}`.trim()
    const toMail = `${sendMailModel.value.toMail ?? ''}`.trim()
    const content = `${sendMailModel.value.content ?? ''}`

    if (!subject) {
        message.error('请填写邮件主题')
        return
    }
    if (!toMail) {
        message.error('请填写收件人邮箱')
        return
    }
    if (!hasSendMailContent(content, sendMailModel.value.contentType)) {
        message.error('请填写邮件内容')
        return
    }

    const payload = {
        from_name: sendMailModel.value.fromName,
        to_name: sendMailModel.value.toName,
        to_mail: toMail,
        subject,
        is_html: sendMailModel.value.contentType != 'text',
        content,
    }

    sending.value = true
    try {
        await api.fetch(`/api/send_mail`, {
            method: 'POST',
            body: JSON.stringify(payload)
        })
        sendMailModel.value = {
            fromName: "",
            toName: "",
            toMail: "",
            subject: "",
            contentType: 'text',
            content: "",
        }
        isPreview.value = false
        message.success('发送成功')
        mainTab.value = 'sendbox'
    } catch (error) {
        message.error(error.message || "error");
    } finally {
        sending.value = false
    }
}

const requestAccess = async () => {
    try {
        await api.fetch(`/api/request_send_mail_access`, {
            method: 'POST',
            body: JSON.stringify({})
        })
        message.success('申请成功')
        await api.getSettings();
    } catch (error) {
        message.error(error.message || "error");
    }
}

const toolbarConfig = {
    excludeKeys: ["uploadVideo"]
}

const editorConfig = {
    MENU_CONF: {
        'uploadImage': {
            async customUpload() {
                message.error('图片过大，请压缩后再上传')
            },
            maxFileSize: 1 * 1024 * 1024,
            base64LimitSize: 1 * 1024 * 1024,
        }
    }
}

onBeforeUnmount(() => {
    const editor = editorRef.value
    if (editor == null) return
    editor.destroy()
})

const handleCreated = (editor) => {
    editorRef.value = editor;
}

onMounted(async () => {
    await api.getSettings()
})
</script>

<template>
    <div v-if="settings.address">
        <div v-if="!settings.send_balance || settings.send_balance <= 0">
            <n-alert type="warning" :show-icon="false" :bordered="false">
                当前没有发信额度，需要先申请发信权限。
                <n-button type="primary" tertiary @click="requestAccess" size="small">申请发信权限</n-button>
            </n-alert>
        </div>
        <div v-else>
            <n-alert type="info" :show-icon="false" :bordered="false" closable>
                剩余发信额度: {{ settings.send_balance }}
            </n-alert>
            <n-flex justify="end">
                <n-button type="primary" :loading="sending" :disabled="sending" @click="send">发送</n-button>
            </n-flex>
            <n-form :model="sendMailModel">
                <n-form-item label="发件人名称" label-placement="top">
                    <n-input-group>
                        <n-input v-model:value="sendMailModel.fromName" />
                        <n-input :value="settings.address" disabled />
                    </n-input-group>
                </n-form-item>
                <n-form-item label="收件人" label-placement="top">
                    <n-input-group>
                        <n-input v-model:value="sendMailModel.toName" placeholder="名称" />
                        <n-input v-model:value="sendMailModel.toMail" placeholder="邮箱地址" />
                    </n-input-group>
                </n-form-item>
                <n-form-item label="主题" label-placement="top">
                    <n-input v-model:value="sendMailModel.subject" />
                </n-form-item>
                <n-form-item label="内容格式" label-placement="top">
                    <n-radio-group v-model:value="sendMailModel.contentType">
                        <n-radio-button v-for="option in contentTypes" :key="option.value" :value="option.value"
                            :label="option.label" />
                    </n-radio-group>
                    <n-button v-if="sendMailModel.contentType != 'text'" @click="isPreview = !isPreview"
                        style="margin-left: 10px;">
                        {{ isPreview ? '编辑' : '预览' }}
                    </n-button>
                </n-form-item>
                <n-form-item label="内容" label-placement="top">
                    <n-card :bordered="false" embedded v-if="isPreview">
                        <div v-html="sendMailModel.content" />
                    </n-card>
                    <div v-else-if="sendMailModel.contentType == 'rich'" style="border: 1px solid #ccc">
                        <Toolbar style="border-bottom: 1px solid #ccc" :defaultConfig="toolbarConfig" :editor="editorRef"
                            mode="default" />
                        <Editor style="height: 500px; overflow-y: hidden;" v-model="sendMailModel.content"
                            :defaultConfig="editorConfig" mode="default" @onCreated="handleCreated" />
                    </div>
                    <n-input v-else type="textarea" v-model:value="sendMailModel.content" :autosize="{ minRows: 6 }" />
                </n-form-item>
            </n-form>
        </div>
    </div>
</template>

<style scoped>
.n-alert {
    margin-bottom: 10px;
}

.n-form {
    text-align: left;
}
</style>
