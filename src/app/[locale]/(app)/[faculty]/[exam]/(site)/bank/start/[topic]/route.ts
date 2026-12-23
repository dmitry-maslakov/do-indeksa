import { attemptAsync } from "es-toolkit";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { nextTasks } from "@/features/bank/queue/queue";
import { inExam } from "@/features/catalog/exams";
import { bankOf } from "@/features/catalog/tasks";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getProfileId } from "@/server/profile";
import { reportServerError } from "@/server/report";
import { examAt } from "../../../../_components/exam-at";

export async function GET(
  _: Request,
  { params }: RouteContext<"/[locale]/[faculty]/[exam]/bank/start/[topic]">,
) {
  const { locale, topic, ...exam } = await params;
  const examId = examAt(exam);
  const first = bankOf(examId).idsByTopic.get(topic)?.[0];
  if (!first || !hasLocale(routing.locales, locale)) notFound();
  const [error, starts] = await attemptAsync(async () =>
    nextTasks(await getProfileId(), examId, [topic]),
  );
  if (error) reportServerError(error);
  redirect({
    href: inExam(examId, `/bank/${starts?.get(topic)?.id ?? first}`),
    locale,
  });
}
