import { useTranslations } from "next-intl";
import { useVisitProgress } from "../../_components/queue-store";

export function VisitPosition() {
  const t = useTranslations("Solve");
  const progress = useVisitProgress();
  if (!progress) return null;
  return t.rich("visitPosition", {
    position: progress.position,
    right: progress.right,
    ok: (chunks) => <span className="text-success-text">{chunks}</span>,
  });
}
