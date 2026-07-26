import { ref } from "vue";
import {
    createGlobalState, useStorage, useDark, useToggle, useSessionStorage
} from '@vueuse/core'

export const useGlobalState = createGlobalState(
    () => {
        const isDark = useDark()
        const toggleDark = useToggle(isDark)
        const loading = ref(false);
        // 全局访问密码原文，校验通过后写入，每个请求作为 x-custom-auth 发送
        const auth = useStorage('auth', '');
        // 当前地址凭证
        const jwt = useStorage('jwt', '');
        // 本地保存的全部地址凭证，用于地址切换
        const localAddressCache = useStorage('LocalAddressCache', []);
        const openSettings = ref({
            fetched: false,
            title: '',
            needAuth: false,
            prefix: '',
            /** @type {Array<{label: string, value: string}>} */
            domains: [],
            enableUserCreateEmail: false,
            enableUserDeleteEmail: false,
            enableSendMail: false,
            // 允许自定义地址名称（后端 DISABLE_CUSTOM_ADDRESS_NAME 的反面）
            disableCustomAddressName: false,
            addressRegex: '',
            minAddressLen: 1,
            maxAddressLen: 30,
            /** @type {string[]} 支持随机二级域名的域名白名单 */
            randomSubdomainDomains: [],
        })
        const settings = ref({
            fetched: false,
            address: '',
            send_balance: 0,
        });
        const sendMailModel = useSessionStorage('sendMailModel', {
            fromName: "",
            toName: "",
            toMail: "",
            subject: "",
            contentType: 'text',
            content: "",
        });
        const mainTab = useSessionStorage('mainTab', 'mailbox');
        const showAddressCredential = ref(false);
        const useUTCDate = useStorage('useUTCDate', false);
        const preferShowTextMail = useStorage('preferShowTextMail', false);
        const useIframeShowMail = useStorage('useIframeShowMail', false);
        const autoRefreshInterval = useStorage('autoRefreshInterval', 60);
        return {
            isDark,
            toggleDark,
            loading,
            auth,
            jwt,
            localAddressCache,
            openSettings,
            settings,
            sendMailModel,
            mainTab,
            showAddressCredential,
            useUTCDate,
            preferShowTextMail,
            useIframeShowMail,
            autoRefreshInterval,
        }
    },
)
