import { Platform } from "react-native";
import Purchases, { LOG_LEVEL, type PurchasesPackage } from "react-native-purchases";
import { env } from "@config/env";

export type StorePackage = PurchasesPackage;

let configured = false;
let identity: Promise<void> = Promise.resolve();

export const purchasesConfigured = () => configured;

/** Call once at launch. Without a key (e.g. a dev build before RevenueCat is set up) store billing stays unavailable. */
export function configurePurchases(): void {
  if (configured) return;
  const apiKey = Platform.OS === "ios" ? env.rcIosKey : env.rcAndroidKey;
  if (!apiKey) {
    console.warn("[billing] RevenueCat key missing: set EXPO_PUBLIC_RC_IOS_KEY / EXPO_PUBLIC_RC_ANDROID_KEY");
    return;
  }
  Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN);
  Purchases.configure({ apiKey });
  configured = true;
}

/** Ties this device's purchases to the signed-in account (`user:<id>` / `purchaser:<id>`). The webhook relies on it. */
export function identify(appUserId: string): Promise<void> {
  if (!configured) return Promise.resolve();
  identity = Purchases.logIn(appUserId).then(() => undefined);
  return identity;
}
/** A purchase must never start before logIn finished, or it would belong to an anonymous id the server can't map. */
export const waitForIdentity = () => identity;

export async function resetIdentity(): Promise<void> {
  if (!configured) return;
  if (!(await Purchases.isAnonymous())) await Purchases.logOut();
}

export async function loadPackages() {
  if (!configured) return [];
  const offerings = await Purchases.getOfferings();
  return (offerings.current?.availablePackages ?? []).map((pkg) => ({
    productId: pkg.product.identifier.split(":")[0]!, // Play appends ":<base plan>" to the subscription id
    priceString: pkg.product.priceString,
    perMonthString: pkg.product.pricePerMonthString ?? undefined,
    pkg,
  }));
}

export async function purchase(pkg: PurchasesPackage): Promise<"purchased" | "cancelled"> {
  try {
    await Purchases.purchasePackage(pkg);
    return "purchased";
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return "cancelled";
    throw e;
  }
}

export async function restore(): Promise<void> {
  await Purchases.restorePurchases();
}
