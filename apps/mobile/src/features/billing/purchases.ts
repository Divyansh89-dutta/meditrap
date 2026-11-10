/** Web stub. Store billing only exists on iOS/Android (see purchases.native.ts); web builds can't purchase. */
export type StorePackage = never;

export const purchasesConfigured = () => false;
export function configurePurchases(): void {}
export async function identify(_appUserId: string): Promise<void> {}
export async function waitForIdentity(): Promise<void> {}
export async function resetIdentity(): Promise<void> {}
export async function loadPackages(): Promise<{ productId: string; priceString: string; perMonthString?: string; pkg: StorePackage }[]> { return []; }
export async function purchase(_pkg: StorePackage): Promise<"purchased" | "cancelled"> { return "cancelled"; }
export async function restore(): Promise<void> {}
