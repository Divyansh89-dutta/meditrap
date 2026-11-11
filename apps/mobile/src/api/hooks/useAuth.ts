import { useMutation } from "@tanstack/react-query";
import { useAuthStore } from "@store/authStore";
import { unregisterForPush } from "@features/notifications/registerPush";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { api } from "../client";
import { isApiError } from "../errors";
import { multipart, toFormData, type PickedImage } from "../form";
import { queryClient } from "../queryClient";
import type { AccessInfo, AccountUser, Gate, Role, SessionResponse } from "../types";

const GATE_FOR_CODE: Record<string, Gate> = {
  trial_expired: "payment", subscription_expired: "payment", payment_required: "payment", pending_admin_verification: "verification",
};

export interface LoginInput { email: string; password: string; role: Role }

/**
 * Signs in. A 403 whose body still carries tokens (trial over, payment due, awaiting verification) is NOT a
 * failure: we store the session and let the router open the right screen via `gate`.
 */
export function useLogin() {
  return useMutation({
    mutationFn: async (v: LoginInput): Promise<{ gate: Gate }> => {
      try {
        const { data } = await api.post<SessionResponse>("/auth/login", { ...v, email: v.email.trim().toLowerCase() });
        await useAuthStore.getState().setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user, role: v.role, access: (data.access as AccessInfo | undefined) ?? null });
        analytics.track(AnalyticsEvents.LOGIN, { role: v.role });
        return { gate: useAuthStore.getState().gate };
      } catch (e) {
        if (isApiError(e) && e.status === 403 && typeof e.data.accessToken === "string" && typeof e.data.refreshToken === "string") {
          const gate = GATE_FOR_CODE[e.code] ?? "payment";
          await useAuthStore.getState().setSession({ accessToken: e.data.accessToken, refreshToken: e.data.refreshToken, user: (e.data.user ?? { _id: "" }) as AccountUser, role: v.role, gate });
          analytics.track(AnalyticsEvents.LOGIN, { role: v.role, gate });
          return { gate };
        }
        throw e;
      }
    },
  });
}

export type SignupKind = "medical" | "purchaser" | "stockist" | "staff";
const PATH: Record<SignupKind, string> = {
  medical: "/auth/signup", purchaser: "/auth/purchaser-signup", stockist: "/auth/stockist-signup", staff: "/auth/staff-signup",
};
const ROLE: Record<SignupKind, Role> = { medical: "medical_owner", purchaser: "purchaser", stockist: "stockist", staff: "staff" };

export interface SignupInput {
  fields: Record<string, string | number | boolean | undefined>;
  files: Record<string, PickedImage | null | undefined>;
}
export interface SignupResult { signedIn: boolean; message: string }

/** Pharmacies and purchasers are signed in straight away (trial starts). Stockists and staff wait for approval. */
export function useSignup(kind: SignupKind) {
  return useMutation({
    mutationFn: async ({ fields, files }: SignupInput): Promise<SignupResult> => {
      const form = await toFormData(fields, files);
      const { data } = await api.post<SessionResponse & { message: string }>(PATH[kind], form, multipart);
      analytics.track(AnalyticsEvents.SIGN_UP, { role: ROLE[kind] });
      if (data.accessToken) {
        await useAuthStore.getState().setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user, role: ROLE[kind], access: data.access ?? null });
        return { signedIn: true, message: data.message };
      }
      return { signedIn: false, message: data.message };
    },
  });
}

export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      const { refreshToken } = useAuthStore.getState();
      // Best effort: revoke server-side, but always sign out locally even if offline.
      analytics.track(AnalyticsEvents.LOGOUT);
      await unregisterForPush(); // while the access token is still valid
      if (refreshToken) await api.post("/auth/logout", { refreshToken }).catch(() => undefined);
    },
    onSettled: async () => {
      await useAuthStore.getState().clearAuth();
      queryClient.clear();
    },
  });
}

export const useForgotPassword = () =>
  useMutation({ mutationFn: async (v: { email: string; role: Role }) => (await api.post("/auth/forgot-password", { ...v, email: v.email.trim().toLowerCase() })).data });

export const useResetPassword = () =>
  useMutation({ mutationFn: async (v: { token: string; role: Role; newPassword: string }) => (await api.post("/auth/reset-password", v)).data });
