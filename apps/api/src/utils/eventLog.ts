import type { Types } from "mongoose";
import { EventLog, type IEventLog } from "../models/EventLog.js";

/** Fire-and-forget audit trail. Never throws, never blocks the request. Never put secrets in `data`. */
export function logEvent(
  userId: Types.ObjectId | string,
  userModel: IEventLog["userModel"],
  event: string,
  data: Record<string, unknown> = {},
): void {
  EventLog.create({ userId, userModel, event, data }).catch((e: unknown) =>
    console.error("[eventLog] failed:", e instanceof Error ? e.message : e),
  );
}
