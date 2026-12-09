"use client";

import { useCallback, useRef, useState } from "react";
import {
  IdempotentSubmissionController,
  type SubmitOutcome,
  type SubmitStatus,
} from "@/lib/finance/submission-guard";

export function useIdempotentSubmit(prefix = "idem") {
  const controllerRef = useRef<IdempotentSubmissionController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new IdempotentSubmissionController(prefix);
  }

  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [error, setError] = useState<string>("");

  const reset = useCallback(() => {
    controllerRef.current?.resetSession();
    setStatus("idle");
    setError("");
  }, []);

  const execute = useCallback(
    async <T,>(fn: (idempotencyKey: string) => Promise<T>): Promise<SubmitOutcome<T>> => {
      const ctrl = controllerRef.current!;
      if (ctrl.isInFlight || ctrl.isCompleted) {
        return { blocked: true, ok: false, idempotencyKey: ctrl.currentKey };
      }
      setStatus("submitting");
      setError("");
      const res = await ctrl.run(fn);
      if (res.blocked) return res;
      if (res.ok) {
        setStatus("success");
        setError("");
      } else {
        setStatus("error");
        setError(res.error || "Save failed. Please try again.");
      }
      return res;
    },
    [],
  );

  return {
    status,
    error,
    isSubmitting: status === "submitting",
    isSuccess: status === "success",
    execute,
    reset,
    setError,
  };
}
