import { fetchMe } from "@api/hooks/useUser";
import { isApiError } from "@api/errors";
import { loadPersistedSession, useAuthStore } from "@store/authStore";

/**
 * Runs once at launch: restore the stored session and confirm it with /auth/me (the API client refreshes an
 * expired access token transparently). Only the server saying "this session is dead" (401/403) signs you out.
 * Offline, a timeout, a 5xx during a deploy or a 429 all keep you signed in: wiping the tokens for those would log
 * everyone out every time the API hiccups.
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
    if (isApiError(e) && (e.status === 401 || e.status === 403)) {
      await s.clearAuth();
    } else {
      useAuthStore.setState({ status: "authenticated" }); // can't tell: trust the stored session, screens retry
    }
  }
}
