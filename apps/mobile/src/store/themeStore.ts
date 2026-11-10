import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type ThemePreference = "system" | "light" | "dark";

interface ThemeState {
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}

/** Persisted in AsyncStorage (a UI preference, not a secret). Tokens live in SecureStore, never here. */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({ preference: "system", setPreference: (preference) => set({ preference }) }),
    { name: "meditrap.theme", storage: createJSONStorage(() => AsyncStorage) },
  ),
);
