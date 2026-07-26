import { useGlobalState } from '../store'
import axios from 'axios'

import { safeBearerHeader, safeHeaderValue } from '../utils/headers'

const API_BASE = import.meta.env.VITE_API_BASE || "";
const { loading, auth, jwt, settings, openSettings } = useGlobalState();

const instance = axios.create({
    baseURL: API_BASE,
    timeout: 30000,
    validateStatus: (status) => status >= 200 && status <= 500
});

const apiFetch = async (path, options = {}) => {
    loading.value = true;
    try {
        // Skip auth headers whose value is empty / "undefined" / contains
        // control chars (otherwise axios throws "Invalid character in header
        // content" before the request is sent — see issue #1000).
        const headers = {
            'x-lang': 'zh',
            'Content-Type': 'application/json',
        };
        const customAuthHeader = safeHeaderValue(auth.value);
        if (customAuthHeader) headers['x-custom-auth'] = customAuthHeader;
        const authorizationHeader = safeBearerHeader(jwt.value);
        if (authorizationHeader) headers['Authorization'] = authorizationHeader;

        const response = await instance.request(path, {
            method: options.method || 'GET',
            data: options.body || null,
            headers,
        });
        if (response.status >= 300) {
            throw new Error(`[${response.status}]: ${response.data}` || "error");
        }
        return response.data;
    } catch (error) {
        if (error.response) {
            throw new Error(`Code ${error.response.status}: ${error.response.data}` || "error");
        }
        throw error;
    } finally {
        loading.value = false;
    }
}

const getOpenSettings = async () => {
    try {
        const res = await apiFetch("/open_api/settings");
        const domains = Array.isArray(res["domains"]) ? res["domains"] : [];
        const domainLabels = res["domainLabels"] || [];
        Object.assign(openSettings.value, {
            title: res["title"] || "",
            needAuth: res["needAuth"] || false,
            prefix: res["prefix"] || "",
            domains: domains.map((domain, index) => {
                return {
                    label: domainLabels.length > index ? domainLabels[index] : domain,
                    value: domain
                }
            }),
            enableUserCreateEmail: res["enableUserCreateEmail"] || false,
            enableUserDeleteEmail: res["enableUserDeleteEmail"] || false,
            enableSendMail: res["enableSendMail"] || false,
            disableCustomAddressName: res["disableCustomAddressName"] || false,
            addressRegex: res["addressRegex"] || "",
            minAddressLen: res["minAddressLen"] || 1,
            maxAddressLen: res["maxAddressLen"] || 30,
            randomSubdomainDomains: res["randomSubdomainDomains"] || [],
        });
    } finally {
        openSettings.value.fetched = true;
    }
}

const getSettings = async () => {
    try {
        if (typeof jwt.value != 'string' || jwt.value.trim() === '' || jwt.value === 'undefined') {
            return;
        }
        const res = await apiFetch("/api/settings");
        settings.value = {
            address: res["address"],
            send_balance: res["send_balance"],
        };
    } finally {
        settings.value.fetched = true;
    }
}

export const api = {
    fetch: apiFetch,
    getOpenSettings,
    getSettings,
}
