import { create } from "zustand";
import type { AccessInfo, AccountUser, Gate, Role } from "@api/types";
import { secureStorage } from "@utils/secureStorage";

const TOKEN_KEY = "meditrap.session";

export interface SessionInput {
  accessToken: string;
  refreshToken: string;
  user: AccountUser;
  role: Role;
  access?: AccessInfo | null;
  gate?: Gate;
}

interface AuthState {
  /** `hydrating` only until the stored session has been checked at launch. */
  status: "hydrating" | "authenticated" | "anonymous";
  user: AccountUser | null;
  role: Role | null;
  accessToken: string | null;
  refreshToken: string | null;
  access: AccessInfo | null;
  gate: Gate;

  setSession: (s: SessionInput) => Promise<void>;
  setTokens: (accessToken: string, refreshToken: string) => Promise<void>;
  setUser: (user: AccountUser) => void;
  setAccess: (access: AccessInfo) => void;
  setGate: (gate: Gate) => void;
  setAnonymous: () => void;
  clearAuth: () => Promise<void>;
}

/** Derives what the app must show from the server's view of the account. */
export function gateFromAccess(a: AccessInfo | null | undefined): Gate {
  if (!a) return "none";
  if (a.accountStatus === "pending_admin_verification") return "verification";
  if (a.accountStatus === "pending_payment") return "payment";
  if (a.accountStatus === "active") {
    const subEnd = a.subscriptionEndDate ? new Date(a.subscriptionEndDate).getTime() : null;
    if (subEnd !== null) return subEnd < Date.now() ? "payment" : "none";
    return a.trial.active ? "none" : "payment"; // no subscription and the trial is over
  }
  return "none";
}

type Persisted = { accessToken: string; refreshToken: string; role: Role };
const persist = (p: Persisted) => secureStorage.set(TOKEN_KEY, JSON.stringify(p));

export const loadPersistedSession = async (): Promise<Persisted | null> => {
  const raw = await secureStorage.get(TOKEN_KEY);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Persisted;
    return p.accessToken && p.refreshToken && p.role ? p : null;
  } catch {
    return null;
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  status: "hydrating",
  user: null, role: null, accessToken: null, refreshToken: null, access: null, gate: "none",

  async setSession({ accessToken, refreshToken, user, role, access = null, gate }) {
    await persist({ accessToken, refreshToken, role });
    set({ status: "authenticated", accessToken, refreshToken, user, role, access, gate: gate ?? gateFromAccess(access) });
  },
  async setTokens(accessToken, refreshToken) {
    const { role } = get();
    if (role) await persist({ accessToken, refreshToken, role });
    set({ accessToken, refreshToken });
  },
  setUser: (user) => set({ user }),
  setAccess: (access) => set({ access, gate: gateFromAccess(access) }),
  setGate: (gate) => set({ gate }),
  setAnonymous: () => set({ status: "anonymous" }),
  async clearAuth() {
    await secureStorage.remove(TOKEN_KEY);
    set({ status: "anonymous", user: null, role: null, accessToken: null, refreshToken: null, access: null, gate: "none" });
  },
}));
