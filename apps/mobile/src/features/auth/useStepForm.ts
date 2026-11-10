import { useCallback, useState } from "react";

/** Tiny form state: values, per-field errors, and a setter that clears a field's error as the user fixes it. */
export function useStepForm<T extends Record<string, unknown>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = useCallback(<K extends keyof T>(key: K) => (value: T[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (e[key as string] ? { ...e, [key as string]: "" } : e));
  }, []);

  return { values, errors, set, setErrors };
}
