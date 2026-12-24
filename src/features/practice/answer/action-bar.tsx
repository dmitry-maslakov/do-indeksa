import { cn } from "cn";
import { ArrowRightIcon, ClockIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, type ReactNode, use, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { type BrowserEvents, intentOf } from "@/lib/analytics-browser";
import { useExposure } from "@/lib/use-exposure";

type Recommendation = BrowserEvents["recommendation_made"];

export interface NextTask {
  href?: string;
  recommendation?: Recommendation;
  open: (href: string, saving?: Promise<unknown>) => Promise<void>;
}

export const NextTaskContext = createContext<NextTask | undefined>(undefined);

interface ActionBarProps {
  go: boolean;
  onSkip: () => Promise<unknown> | undefined;
  checked: boolean;
  disabled: boolean;
}

export function BottomActions({ children }: { children: ReactNode }) {
  return (
    <div
      data-phone-bar
      className="fixed inset-x-0 bottom-[max(var(--keyboard-height,0px),calc(var(--nav-bottom)+env(safe-area-inset-bottom)))] z-30 flex flex-wrap gap-2 border-t bg-card p-3 md:contents print:hidden"
    >
      {children}
    </div>
  );
}

const primary = cn(
  buttonVariants({ variant: "lime", size: "pill" }),
  "order-2 flex-1 md:order-1 md:flex-none",
);

function Skip({
  step,
  checked,
  onSkip,
}: {
  step?: NextTask;
  checked: boolean;
  onSkip: () => Promise<unknown> | undefined;
}) {
  const t = useTranslations("Solve");
  const { href, recommendation } = step ?? {};
  const [leaving, startLeaving] = useTransition();
  const seen = useExposure(
    "recommendation_made",
    recommendation && { ...recommendation, surface: "skip" },
  );
  const look = cn(
    "order-1 px-4 md:order-2",
    !checked && "md:bg-transparent md:px-3",
  );
  const label = (
    <>
      {!checked && <ClockIcon className="md:hidden" />}
      <span>{t(checked ? "further" : "skip")}</span>
    </>
  );
  if (!step || !href)
    return (
      <Button
        type="button"
        variant="ghost"
        size="pill"
        disabled
        className={look}
      >
        {label}
      </Button>
    );
  return (
    <Link
      ref={seen}
      href={href}
      onNavigate={(event) => {
        if (leaving) return event.preventDefault();
        const saving = onSkip();
        if (!saving) return;
        event.preventDefault();
        startLeaving(() => step.open(href, saving));
      }}
      data-intent={intentOf({ via: "picker", placement: "skip" })}
      className={cn(buttonVariants({ variant: "ghost", size: "pill" }), look)}
    >
      {label}
    </Link>
  );
}

export function ActionBar({ go, onSkip, checked, disabled }: ActionBarProps) {
  const t = useTranslations("Solve");
  const step = use(NextTaskContext);
  const seen = useExposure("recommendation_made", step?.recommendation);
  const next = (
    <>
      <span className="md:hidden">{t("next")}</span>
      <span className="hidden md:inline">{t("nextTask")}</span>
      <ArrowRightIcon />
    </>
  );
  return (
    <BottomActions>
      {go && step ? (
        <Link
          key={step.href}
          ref={seen}
          href={step.href ?? "/bank"}
          data-intent={intentOf({ via: "picker", placement: "next" })}
          className={primary}
        >
          {next}
        </Link>
      ) : (
        <Button type="submit" disabled={go || disabled} className={primary}>
          {go ? next : t("check")}
        </Button>
      )}
      {!go && (!step || step.href) && (
        <Skip key={step?.href} step={step} checked={checked} onSkip={onSkip} />
      )}
    </BottomActions>
  );
}
