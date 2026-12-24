import { attemptAsync } from "es-toolkit";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { noId } from "@/db/columns";
import { similarTask } from "@/features/bank/queue/queue";
import { inExam } from "@/features/catalog/exams";
import { getTask } from "@/features/catalog/tasks";
import { getTopicPlan } from "@/features/progress/student-learning";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getProfileId } from "@/server/profile";
import { reportServerError } from "@/server/report";
import { examAt } from "../../../../_components/exam-at";

async function targetOf(
  profileId: string,
  examId: string,
  id: string,
  topic: string,
) {
  const similar = await similarTask(profileId, examId, id);
  if (similar) return `/bank/${similar}`;
  const { suggestion } = await getTopicPlan(profileId, examId);
  return suggestion && suggestion.topic !== topic
    ? `/bank/start/${suggestion.topic}`
    : "/bank";
}

export async function GET(
  _: Request,
  { params }: RouteContext<"/[locale]/[faculty]/[exam]/bank/similar/[id]">,
) {
  const { locale, id, ...exam } = await params;
  const examId = examAt(exam);
  const task = getTask(id);
  if (!task || !hasLocale(routing.locales, locale)) notFound();
  const [error, target] = await attemptAsync(async () =>
    targetOf(await getProfileId(), examId, id, task.topic),
  );
  if (error) reportServerError(error);
  redirect({
    href: inExam(
      examId,
      target ?? (await targetOf(noId, examId, id, task.topic)),
    ),
    locale,
  });
}
