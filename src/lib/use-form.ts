"use client";

import { useCallback, useState } from "react";
import type { z } from "zod";
import { toFieldErrors, type FieldErrors } from "./validation";

/**
 * Minimal form state hook backed by a zod schema.
 * Errors appear for a field after it is blurred, and for every field after a submit attempt.
 */
export function useForm<T extends Record<string, unknown>, Out = T>(initial: T, getSchema: () => z.ZodType<Out>) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);

  const run = useCallback(
    (v: T) => {
      const r = getSchema().safeParse(v);
      return r.success ? { ok: true as const, data: r.data, errors: {} } : { ok: false as const, errors: toFieldErrors(r.error) };
    },
    [getSchema],
  );

  const update = (next: T) => {
    setValues(next);
    if (submitted || touched.size) setErrors(run(next).errors);
  };

  const set = <K extends keyof T>(key: K, value: T[K]) => update({ ...values, [key]: value });
  const patch = (p: Partial<T>) => update({ ...values, ...p });

  const blur = (key: string) => {
    setTouched((t) => new Set(t).add(key));
    setErrors(run(values).errors);
  };

  /** Error for a path, only once the user has interacted with it. */
  const error = (path: string): string | undefined => {
    const root = path.split(".")[0];
    return submitted || touched.has(root) || touched.has(path) ? errors[path] : undefined;
  };

  const handleSubmit = (onValid: (data: Out) => void) => (e?: React.FormEvent) => {
    e?.preventDefault();
    setSubmitted(true);
    const r = run(values);
    setErrors(r.errors);
    if (r.ok) onValid(r.data);
  };

  const reset = (v: T) => {
    setValues(v);
    setErrors({});
    setTouched(new Set());
    setSubmitted(false);
  };

  const errorCount = submitted ? Object.keys(errors).length : 0;

  return { values, set, patch, blur, error, errors, handleSubmit, reset, submitted, errorCount };
}
