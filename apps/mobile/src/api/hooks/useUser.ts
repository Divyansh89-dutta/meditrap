import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@store/authStore";
import { api } from "../client";
import { queryClient } from "../queryClient";
import type { AccessInfo, AccountUser, Role } from "../types";

export const ME_KEY = ["me"] as const;

interface MeResponse { success: true; role: Role; user: AccountUser; access?: AccessInfo }

export async function fetchMe(): Promise<MeResponse> {
  const { data } = await api.get<MeResponse>("/auth/me");
  const s = useAuthStore.getState();
  s.setUser(data.user);
  if (data.access) s.setAccess(data.access);
  return data;
}

/** Current account. Also keeps the auth store's user/access (and therefore the payment gate) fresh. */
export function useMe(opts: { refetchInterval?: number } = {}) {
  const authed = useAuthStore((s) => s.status === "authenticated");
  return useQuery({ queryKey: ME_KEY, queryFn: fetchMe, enabled: authed, staleTime: 60_000, ...opts });
}

export const refreshMe = () => queryClient.fetchQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 0 });

export function useUpdateProfile() {
  return useMutation({
    mutationFn: async (patch: Record<string, unknown>) => (await api.put<{ user: AccountUser }>("/user/profile", patch)).data.user,
    onSuccess: (user) => {
      useAuthStore.getState().setUser(user);
      void queryClient.invalidateQueries({ queryKey: ME_KEY });
    },
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: async (password: string) => (await api.delete("/user/account", { data: { password } })).data,
    onSuccess: () => useAuthStore.getState().clearAuth(),
  });
}
