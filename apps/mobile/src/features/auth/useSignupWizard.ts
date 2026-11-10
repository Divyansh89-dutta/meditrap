import { useState } from "react";
import type { z } from "zod";
import { isApiError, errorMessage } from "@api/errors";
import { useSignup, type SignupInput, type SignupKind, type SignupResult } from "@api/hooks/useAuth";
import { toast } from "@ui";
import { validate } from "./validation";
import { useStepForm } from "./useStepForm";

interface Config<V extends Record<string, unknown>> {
  kind: SignupKind;
  initial: V;
  /** One zod schema per step (validated on Continue). */
  stepSchemas: z.ZodTypeAny[];
  /** Which fields live on which step, so server-side errors can jump back to the right one. */
  stepFields: (keyof V & string)[][];
  toPayload: (v: V) => SignupInput;
}

export function useSignupWizard<V extends Record<string, unknown>>({ kind, initial, stepSchemas, stepFields, toPayload }: Config<V>) {
  const form = useStepForm<V>(initial);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState<SignupResult | null>(null);
  const mutation = useSignup(kind);

  const validateStep = (i: number) => {
    const errs = validate(stepSchemas[i]!, form.values);
    form.setErrors((e) => ({ ...e, ...errs }));
    return Object.keys(errs).length === 0;
  };

  const submit = () =>
    mutation.mutate(toPayload(form.values), {
      onSuccess: (r) => {
        if (r.signedIn) toast.success("Welcome to Meditrap", { message: r.message });
        else setDone(r);
      },
      onError: (e) => {
        if (isApiError(e) && e.code === "validation_error") {
          const fe = e.fieldErrors;
          form.setErrors(fe);
          const first = stepFields.findIndex((fs) => fs.some((f) => fe[f]));
          if (first >= 0) setStep(first);
          toast.error("Please check your details", { message: Object.values(fe)[0] });
        } else if (isApiError(e) && e.status === 409) {
          form.setErrors({ email: "An account with these details already exists" });
          setStep(Math.max(0, stepFields.findIndex((fs) => fs.includes("email" as never))));
          toast.error("Account already exists", { message: "Try signing in instead." });
        } else {
          toast.error("Couldn't create your account", { message: errorMessage(e) });
        }
      },
    });

  /** Props for an <Input>: `<Input label="Email" {...bind("email")} />` */
  const bind = (key: keyof V & string) => ({
    value: String(form.values[key] ?? ""),
    onChangeText: (t: string) => form.set(key)(t as V[typeof key]),
    error: form.errors[key] || null,
  });

  return { ...form, bind, step, setStep, validateStep, submit, submitting: mutation.isPending, done };
}
