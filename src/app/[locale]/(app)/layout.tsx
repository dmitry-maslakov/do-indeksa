import { Suspense } from "react";
import { AnchorFlash } from "@/app/[locale]/(app)/_components/shell/anchor-flash";
import { CopyFormulas } from "@/app/[locale]/(app)/_components/shell/copy-formulas";
import { OfflineToast } from "@/app/[locale]/(app)/_components/shell/offline-toast";
import { QueryProvider } from "@/app/[locale]/(app)/_components/shell/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { GuestAdoption } from "@/features/account/guest-adoption";

export default function AppLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <QueryProvider>
      {children}
      <Toaster position="top-center" />
      <OfflineToast />
      <GuestAdoption />
      <CopyFormulas />
      <Suspense>
        <AnchorFlash />
      </Suspense>
    </QueryProvider>
  );
}
