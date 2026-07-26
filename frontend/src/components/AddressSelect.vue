<script setup>
import { onMounted, ref, watch } from 'vue'

import { useGlobalState } from '../store'

const props = defineProps({
    size: {
        type: String,
        default: 'small',
    },
})

const { jwt, settings, openSettings, localAddressCache } = useGlobalState()

const addressOptions = ref([])
const addressValue = ref(null)

const formatAddressLabel = (address) => {
    const domain = address.split('@')[1]
    const domainLabel = openSettings.value.domains.find(d => d.value === domain)?.label
    if (!domainLabel) return address
    return address.replace('@' + domain, `@${domainLabel}`)
}

const parseJwtAddress = (curJwt) => {
    try {
        const payload = JSON.parse(
            decodeURIComponent(
                atob(curJwt.split(".")[1]
                    .replace(/-/g, "+").replace(/_/g, "/")
                )
            )
        );
        return payload.address;
    } catch (e) {
        return null;
    }
}

const refreshAddressOptions = () => {
    if (typeof jwt.value === 'string' && jwt.value && !localAddressCache.value.includes(jwt.value)) {
        localAddressCache.value.push(jwt.value)
    }
    addressValue.value = null
    addressOptions.value = localAddressCache.value
        .map((curJwt) => {
            const address = parseJwtAddress(curJwt)
            if (!address) return null
            if (settings.value.address && address === settings.value.address) {
                addressValue.value = curJwt
            }
            return { label: formatAddressLabel(address), value: curJwt }
        })
        .filter(Boolean)
}

const onAddressChange = (value) => {
    if (!value || value === jwt.value) return
    jwt.value = value
    location.reload()
}

onMounted(refreshAddressOptions)

watch(() => settings.value.address, refreshAddressOptions)
</script>

<template>
    <n-select v-model:value="addressValue" :options="addressOptions" :size="size" filterable placeholder="切换地址"
        @update:value="onAddressChange" class="address-select" />
</template>

<style scoped>
.address-select {
    min-width: 200px;
    max-width: 320px;
}
</style>
