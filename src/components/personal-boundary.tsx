"use client";

import { catchError, type ErrorInfo } from "next/error";
import { type ReactNode, useEffect, useState } from "react";
import { LoadFailed } from "@/components/load-failed";
import { reportError } from "@/lib/sentry-browser";

interface BoundaryProps {
  content: ReactNode;
  fallback?: ReactNode;
}

function Failed({
  content,
  fallback,
  error,
  reset,
}: BoundaryProps & Pick<ErrorInfo, "error" | "reset">) {
  const [failed] = useState(content);
  useEffect(() => reportError(error as Error), [error]);
  useEffect(() => {
    if (content !== failed) reset();
  }, [content, failed, reset]);
  return fallback === undefined ? <LoadFailed /> : fallback;
}

const Boundary = catchError<BoundaryProps>((props, { error, reset }) => (
  <Failed {...props} error={error} reset={reset} />
));

export function PersonalBoundary({
  fallback,
  children,
}: {
  fallback?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Boundary content={children} fallback={fallback}>
      {children}
    </Boundary>
  );
}
