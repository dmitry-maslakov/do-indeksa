"use client";

import { ChartNoAxesColumnIcon, LogOutIcon, ShieldIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useTestStore } from "@/features/tests/runner/test-store";
import { Link } from "@/i18n/navigation";
import { useOpen } from "@/lib/use-open";
import { authClient, signOut } from "./auth-client";
import { GoogleLogo } from "./google-logo";
import { GoogleSignInButton } from "./sign-in-button";

export function UserMenu({ inExam }: { inExam: boolean }) {
  const t = useTranslations("UserMenu");
  const { data, error, isPending } = authClient.useSession();
  const [open, setOpen] = useOpen();

  if (isPending || (error && !data))
    return (
      <Skeleton className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-sm *:invisible xs:px-3 sm:px-4 [&_svg]:size-4">
        <GoogleLogo />
        <span className="max-2xs:sr-only">{t("signIn")}</span>
      </Skeleton>
    );

  if (!data) {
    return (
      <GoogleSignInButton
        from="header"
        variant="tint"
        size="sm"
        className="px-2.5 xs:px-3 sm:px-4"
      >
        <GoogleLogo />
        <span className="max-2xs:sr-only">{t("signIn")}</span>
      </GoogleSignInButton>
    );
  }

  const { user } = data;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger className="rounded-full" aria-label={t("account")}>
        <Avatar className="size-9 after:hidden">
          {user.image && <AvatarImage src={user.image} alt="" />}
          <AvatarFallback className="bg-muted font-semibold text-foreground text-sm">
            {user.name.charAt(0)}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col">
            <span className="text-foreground">{user.name}</span>
            <span className="font-normal text-subtle text-xs">
              {user.email}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {inExam && (
          <DropdownMenuItem render={<Link href="/stats" />}>
            <ChartNoAxesColumnIcon />
            {t("stats")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem render={<Link href="/privacy" exam={null} />}>
          <ShieldIcon />
          {t("privacy")}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            signOut(() => {
              useTestStore.setState({ tests: {} });
              location.reload();
            })
          }
        >
          <LogOutIcon />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
