import axios from "axios";
import { resolveApiBaseUrl } from "../utils/apiUrl";

const baseURL = resolveApiBaseUrl(import.meta.env.VITE_API_URL, import.meta.env.PROD);

const api = axios.create({
    baseURL,
    timeout: 60000,
});

api.interceptors.request.use(config => {
    const token = sessionStorage.getItem("token");

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

api.interceptors.response.use(
    response => response,
    error => {
        const requestUrl = error.config?.url || "";
        const isAuthRequest =
            requestUrl.includes("/auth/login") ||
            requestUrl.includes("/auth/register");

        if (error.response?.status === 401 && !isAuthRequest) {
            sessionStorage.removeItem("token");
            sessionStorage.removeItem("user");
            window.dispatchEvent(new Event("auth:expired"));
        }

        return Promise.reject(error);
    }
);

export function extractServerTime(response) {
    return response?.headers?.["x-server-time"] ||
        response?.data?.[0]?.server_time ||
        null;
}

export function errorMessage(error) {
    const data = error.response?.data;

    if (data?.errors?.length) {
        return data.errors[0].message || data.message;
    }

    return data?.message || "Something went wrong. Please try again.";
}

export default api;
