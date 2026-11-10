export const TRIAL_DURATION_DAYS = 90;
const DAY_MS = 86_400_000;

export const computeTrialEndDate = (start: Date): Date => new Date(start.getTime() + TRIAL_DURATION_DAYS * DAY_MS);

export interface TrialStatus {
  /** false = account has no trial (legacy / never started). */
  applicable: boolean;
  trialActive: boolean;
  trialEndDate: Date | null;
  daysRemaining: number;
}

export function checkTrialStatus(
  acct: { trialStartDate?: Date | null; trialEndDate?: Date | null } | null | undefined,
  now: Date = new Date(),
): TrialStatus {
  if (!acct?.trialStartDate) return { applicable: false, trialActive: false, trialEndDate: null, daysRemaining: 0 };
  const end = acct.trialEndDate ? new Date(acct.trialEndDate) : computeTrialEndDate(new Date(acct.trialStartDate));
  const ms = end.getTime() - now.getTime();
  return { applicable: true, trialActive: ms > 0, trialEndDate: end, daysRemaining: Math.max(0, Math.ceil(ms / DAY_MS)) };
}
