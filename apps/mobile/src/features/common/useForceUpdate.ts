import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Platform } from "react-native";
import { api } from "@api/client";
import { appVersion, compareVersions } from "@utils/version";

interface AppConfig { minVersion: string; latestVersion: string; storeUrl: { ios?: string; android?: string } }

/** "Later" is remembered for this app session only. */
let laterPressed = false;

/**
 * Asks the API once per launch which app versions are still supported.
 *  required  = this version is older than minVersion: the app must block until the user updates.
 *  available = older than latestVersion only: offer, never force.
 * Web, a network error, or an endpoint that is down all mean "ok": this check must never lock people out of the app.
 */
export function useForceUpdate() {
  const [later, setLater] = useState(laterPressed);
  const { data } = useQuery({
    queryKey: ["app-config"],
    enabled: Platform.OS !== "web",
    staleTime: Infinity,
    retry: false,
    queryFn: async () => (await api.get<AppConfig>("/app-config")).data,
  });

  const storeUrl = Platform.OS === "ios" ? data?.storeUrl.ios : data?.storeUrl.android;
  const state: "ok" | "required" | "available" =
    !data || appVersion === "?" ? "ok"
    : compareVersions(appVersion, data.minVersion) < 0 ? "required"
    : compareVersions(appVersion, data.latestVersion) < 0 && !later ? "available"
    : "ok";
  return { state, storeUrl, later: () => { laterPressed = true; setLater(true); } };
}
