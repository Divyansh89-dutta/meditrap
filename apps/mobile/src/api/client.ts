/* eslint-disable import/no-named-as-default-member -- axios.create/isAxiosError are the documented API */
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { env } from "@config/env";
import { useAuthStore } from "@store/authStore";
import { toast } from "../ui/Toast";
import { ApiError, type ApiErrorBody } from "./errors";
import type { Gate } from "./types";

const baseURL = `${env.apiUrl}/api`;
const TIMEOUT = 20_000;

/** No interceptors: used for the refresh call itself so it can never recurse. */
const bare = axios.create({ baseURL, timeout: TIMEOUT });
export const api = axios.create({ baseURL, timeout: TIMEOUT, headers: { Accept: "application/json" } });

const GATE_CODES: Record<string, Gate> = {
  trial_expired: "payment",
  subscription_expired: "payment",
  payment_required: "payment",
  pending_admin_verification: "verification",
};
/** The account itself was declined / rejected / is not approved: nothing in the app can work, so sign out and say why. */
const DEAD_ACCOUNT_CODES = new Set(["account_declined", "account_rejected", "pending_approval"]);
/** Auth endpoints return their own 401s (bad password, bad refresh token): never try to refresh for them. */
const isAuthPath = (url?: string) => /\/auth\/(login|refresh|logout|signup|purchaser-signup|staff-signup|stockist-signup|forgot-password|reset-password)/.test(url ?? "");

export function normalize(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      const timedOut = error.code === "ECONNABORTED";
      return new ApiError(0, timedOut ? "The server took too long to respond. Please try again." : "Can't reach Meditrap. Check your internet connection.", "network_error");
    }
    const body = (error.response.data ?? {}) as ApiErrorBody;
    return new ApiError(error.response.status, body.message ?? `Request failed (${error.response.status})`, body.code ?? "http_error", body);
  }
  return new ApiError(0, error instanceof Error ? error.message : "Unexpected error", "unknown");
}

api.interceptors.request.use((cfg) => {
  const token = useAuthStore.getState().accessToken;
  if (token && !cfg.headers.Authorization) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

/** One refresh at a time: parallel 401s all wait on the same promise (refresh tokens are single-use). */
let refreshing: Promise<string> | null = null;

export async function refreshAccessToken(): Promise<string> {
  const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();
  if (!refreshToken) throw new ApiError(401, "Please sign in again.", "no_refresh_token");
  try {
    const { data } = await bare.post<{ accessToken: string; refreshToken: string }>("/auth/refresh", { refreshToken });
    await setTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch (e) {
    const err = normalize(e);
    // The server said the session is dead (revoked/reused/declined): sign out. A network blip is NOT a reason to sign out.
    if (err.status === 401 || err.status === 403) await clearAuth();
    throw err;
  }
}

type Retriable = InternalAxiosRequestConfig & { _retried?: boolean };

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError<ApiErrorBody>) => {
    const cfg = error.config as Retriable | undefined;
    const status = error.response?.status;
    const code = error.response?.data?.code;

    if (status === 401 && code === "account_missing") {
      await useAuthStore.getState().clearAuth();
    } else if (status === 401 && cfg && !cfg._retried && !isAuthPath(cfg.url) && useAuthStore.getState().refreshToken) {
      cfg._retried = true;
      try {
        refreshing ??= refreshAccessToken().finally(() => { refreshing = null; });
        const token = await refreshing;
        cfg.headers.Authorization = `Bearer ${token}`;
        return api(cfg);
      } catch (e) {
        throw normalize(e);
      }
    } else if (status === 403 && code && GATE_CODES[code]) {
      useAuthStore.getState().setGate(GATE_CODES[code]); // the router reacts and opens the payment/verification screen
    } else if (status === 403 && code && DEAD_ACCOUNT_CODES.has(code) && !isAuthPath(cfg?.url) && useAuthStore.getState().status === "authenticated") {
      await useAuthStore.getState().clearAuth(); // the router returns to sign-in
      toast.error("Signed out", { message: error.response?.data?.message ?? "Your account is no longer active." });
    }
    const err = normalize(error);
    err.reportToSentry();
    throw err;
  },
);
