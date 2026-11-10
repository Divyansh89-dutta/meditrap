import { z } from "zod";

export const email = z.string().trim().min(1, "Enter your email").email("Enter a valid email address");
export const password = z.string().min(8, "Use at least 8 characters").max(128, "Password is too long");
export const phone = z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, "Enter a valid phone number");
export const required = (label: string, min = 2, max = 200) =>
  z.string().trim().min(1, `Enter ${label}`).min(min, `${label[0]?.toUpperCase()}${label.slice(1)} is too short`).max(max, `${label[0]?.toUpperCase()}${label.slice(1)} is too long`);

/** Returns `{ field: message }` (empty object = valid). */
export function validate<T extends z.ZodTypeAny>(schema: T, values: unknown): Record<string, string> {
  const r = schema.safeParse(values);
  if (r.success) return {};
  const out: Record<string, string> = {};
  for (const i of r.error.issues) out[i.path.join(".") || "_"] ??= i.message;
  return out;
}

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password") });

/** `password` + `confirm` must match. Wrap with .refine on the object that contains both. */
export const withConfirm = <T extends z.ZodRawShape>(shape: T) =>
  z.object({ ...shape, password, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });
