"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { authClient } from "@/features/account/auth-client";
import { GoogleSignInButton } from "@/features/account/sign-in-button";
import { useTestStore } from "@/features/tests/runner/test-store";
import { useRouter } from "@/i18n/navigation";
import { useOpen } from "@/lib/use-open";

type Status = "idle" | "pending" | "stale" | "error" | "deleted";

export function DeleteAccount() {
  const t = useTranslations("Privacy");
  const account = useTranslations("Account");
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, isPending } = authClient.useSession();
  const [status, setStatus] = useState<Status>("idle");
  const [open, setOpen] = useOpen();

  if (status === "deleted") {
    return (
      <p role="status" className="text-sm">
        {t("deleted")}
      </p>
    );
  }
  if (isPending) return null;
  if (!data) {
    return (
      <>
        <p className="text-sm text-subtle">{t("signedOut")}</p>
        <GoogleSignInButton from="privacy" size="sm" variant="tint">
          {account("signIn")}
        </GoogleSignInButton>
      </>
    );
  }

  const remove = () => {
    setStatus("pending");
    authClient.deleteUser({
      fetchOptions: {
        onSuccess: () => {
          setStatus("deleted");
          useTestStore.setState({ tests: {} });
          queryClient.resetQueries();
          router.refresh();
        },
        onError: ({ error }) =>
          setStatus(error.code === "SESSION_EXPIRED" ? "stale" : "error"),
      },
    });
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setStatus("idle");
      }}
    >
      <AlertDialogTrigger render={<Button variant="destructive" size="sm" />}>
        {t("deleteButton")}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-error-tint text-error-text">
            <Trash2Icon aria-hidden />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription aria-live="polite">
            {status === "stale" || status === "error"
              ? t(status)
              : t("confirm")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          {status === "stale" ? (
            <GoogleSignInButton from="privacy" variant="tint">
              {account("signIn")}
            </GoogleSignInButton>
          ) : (
            <AlertDialogAction
              variant="danger"
              disabled={status === "pending"}
              onClick={remove}
            >
              {t("deleteButton")}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
