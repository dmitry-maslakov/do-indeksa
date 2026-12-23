import { attemptAsync } from "es-toolkit";
import { hasLocale } from "next-intl";
import { nextTasks } from "@/features/bank/queue/queue";
import { examByParams, inExam } from "@/features/catalog/exams";
import { bankOf } from "@/features/catalog/tasks";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getProfileId } from "@/server/profile";
import { reportServerError } from "@/server/report";

export async function GET(
  _: Request,
  { params }: RouteContext<"/[locale]/[faculty]/[exam]/bank/start/[topic]">,
) {
  const { locale, topic, faculty, exam } = await params;
  const examId = examByParams({ faculty, exam });
  const first = examId && bankOf(examId).idsByTopic.get(topic)?.[0];
  if (!first || !hasLocale(routing.locales, locale)) {
    return new Response(null, { status: 404 });
  }
  const [error, starts] = await attemptAsync(async () =>
    nextTasks(await getProfileId(), examId, [topic]),
  );
  if (error) reportServerError(error);
  const next = starts?.get(topic)?.id;
  const href = getPathname({
    href: inExam(examId, `/bank/${next ?? first}`),
    locale,
  });
  return new Response(null, { status: 307, headers: { Location: href } });
}
