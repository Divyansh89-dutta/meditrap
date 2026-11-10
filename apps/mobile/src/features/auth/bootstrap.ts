import { fetchMe } from "@api/hooks/useUser";
import { isApiError } from "@api/errors";
import { loadPersistedSession, useAuthStore } from "@store/authStore";

/**
 * Runs once at launch: restore the stored session and confirm it with /auth/me (the API client refreshes an
 * expired access token transparently). Offline at launch keeps you signed in rather than bouncing to login.
 */
export async function bootstrapSession(): Promise<void> {
  const s = useAuthStore.getState();
  const saved = await loadPersistedSession();
  if (!saved) return s.setAnonymous();

  useAuthStore.setState({ accessToken: saved.accessToken, refreshToken: saved.refreshToken, role: saved.role });
  try {
    const me = await fetchMe();
    useAuthStore.setState({ status: "authenticated", role: me.role });
  } catch (e) {
    if (isApiError(e) && e.status === 0) {
      useAuthStore.setState({ status: "authenticated" }); // offline: trust the stored session, screens retry when back online
    } else {
      await s.clearAuth();
    }
  }
}
