"use client";

import { attemptAsync } from "es-toolkit";
import { type ComponentProps, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useErrorText } from "@/lib/use-error-text";
import type { SignInSource } from "@/server/sign-up-source";
import { signIn } from "./auth-client";

interface GoogleSignInButtonProps extends ComponentProps<typeof Button> {
  from: SignInSource;
}

export function GoogleSignInButton({
  from,
  ...props
}: GoogleSignInButtonProps) {
  const [pending, setPending] = useState(false);
  const errorText = useErrorText();

  async function start() {
    setPending(true);
    const [failed, response] = await attemptAsync(() =>
      signIn(location.pathname + location.search, from),
    );
    setPending(false);
    if (failed || response?.error) toast.error(errorText());
  }

  return <Button {...props} disabled={pending} onClick={start} />;
}
