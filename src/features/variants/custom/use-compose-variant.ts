import { useLocale } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { composeVariant } from "@/features/variants/actions";
import { useExamPath } from "@/i18n/navigation";
import { navigationStarted } from "@/lib/analytics-browser";
import { useErrorText } from "@/lib/use-error-text";
import type { ComposeMode } from "./compose";

export function useComposeVariant() {
  const locale = useLocale();
  const exam = useExamPath();
  const errorText = useErrorText();
  const { execute, isPending } = useAction(composeVariant, {
    onError: ({ error }) => toast.error(errorText(error)),
  });
  const compose = (input: {
    mode: ComposeMode;
    topics: string[];
    count?: number;
  }) => {
    navigationStarted("push");
    execute({ ...input, locale, exam });
  };
  return { compose, isPending };
}
