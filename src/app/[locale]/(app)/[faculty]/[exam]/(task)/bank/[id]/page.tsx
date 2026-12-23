import { union } from "es-toolkit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MathHtml } from "@/components/math-html";
import { TaskSignInStrip } from "@/features/account/sign-in-strip";
import { bankHref } from "@/features/bank/params";
import { examWords } from "@/features/catalog/exam-words";
import { canonicalHref, examAt, examOf } from "@/features/catalog/exams";
import { levelOf } from "@/features/catalog/level";
import {
  bankOf,
  renderTask,
  sourceIn,
  taskDescription,
  taskHeading,
  taskIn,
  taskTitle,
} from "@/features/catalog/tasks";
import { topicLook, topicName } from "@/features/catalog/topics";
import { AnswerForm } from "@/features/practice/answer/answer-form";
import { ReportTask } from "@/features/practice/report-task";
import { HelpPanel } from "@/features/practice/reveal/help-panel";
import { SittingFeed } from "@/features/practice/session/sitting-feed";
import { TaskSessionProvider } from "@/features/practice/session/task-session";
import { TaskFigure } from "@/features/practice/task-figure";
import { untranslated } from "@/i18n/alternates";
import { routing } from "@/i18n/routing";
import { LiveNextTask, QueueFeed } from "../_components/queue-store";
import { firstTasks } from "./_components/first-tasks";
import { loadPersonal, loadSitting } from "./_components/personal";
import { PhoneBar } from "./_components/phone-bar";
import { TaskMeta } from "./_components/task-meta";

export function generateStaticParams({
  params,
}: {
  params: { locale: string; faculty: string; exam: string };
}) {
  const examId = examAt(params);
  const shells =
    params.locale === routing.defaultLocale
      ? firstTasks(examId)
      : bankOf(examId).tasks.slice(0, 1);
  return shells.map((t) => ({ id: t.id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/bank/[id]">): Promise<Metadata> {
  const { id, ...exam } = await params;
  const examId = examAt(exam);
  const task = taskIn(examId, id);
  if (!task) return {};
  const meta = await getTranslations("Metadata");
  const locale = await getLocale();
  const { subject } = await examWords(examId, locale);
  return {
    title: taskTitle(examId, task, locale, meta),
    description: taskDescription(examId, task, subject, locale, meta),
    ...untranslated(canonicalHref(task, `/bank/${task.id}`), locale),
  };
}

export default async function SolvePage({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/bank/[id]">) {
  const { id, ...exam } = await params;
  const examId = examAt(exam);
  const task = taskIn(examId, id);
  if (!task) notFound();

  const [locale, t, html] = await Promise.all([
    getLocale(),
    getTranslations("Metadata"),
    renderTask(id),
  ]);
  if (!html) notFound();
  const personal = loadPersonal({ examId, id, topic: task.topic });
  const topic = topicName(task.topic, locale);
  const meta = {
    id,
    topic,
    exam: sourceIn(examId, task),
    level: levelOf(task.difficulty),
  };
  const feed = {
    topic: task.topic,
    topics: union(examOf(examId).topics, [task.topic]).map((topic) => ({
      id: topic,
      name: topicName(topic, locale),
    })),
    listHref: bankHref({ topic: task.topic }),
    queue: personal.then((p) => p.queue),
    starts: personal.then((p) => p.starts),
  };

  return (
    <TaskSessionProvider key={id} taskId={id}>
      <QueueFeed {...feed} />
      <Suspense>
        <SittingFeed sitting={loadSitting(examId, id)} />
      </Suspense>
      <PhoneBar
        title={topic}
        listHref={feed.listHref}
        look={topicLook(task.topic)}
      />
      <article className="flex min-w-0 max-w-task flex-1 flex-col pt-1">
        <h1 className="sr-only">{taskHeading(examId, task, locale, t)}</h1>
        <div className="flex min-h-10 items-start md:items-center">
          <Suspense fallback={<TaskMeta {...meta} />}>
            <TaskMeta {...meta} before={personal.then((p) => p.queue.before)} />
          </Suspense>
        </div>
        <MathHtml
          html={html.statement}
          className="mt-3 text-task md:mt-6 md:text-task-lg [&_strong]:font-semibold"
        />
        {html.figure && <TaskFigure key={id} taskId={id} html={html.figure} />}
        <LiveNextTask id={id}>
          <AnswerForm
            taskId={id}
            parts={html.parts}
            choice={html.choice}
            unchecked={html.unchecked}
            answerValues={html.answerValues}
            next={personal.then((p) => p.next)}
            fallback="/bank"
            afterCorrect={
              <Suspense>
                <TaskSignInStrip solved={personal.then((p) => p.solved)} />
              </Suspense>
            }
          />
        </LiveNextTask>
        <HelpPanel
          taskId={id}
          hints={html.hints}
          answer={html.answer}
          solution={html.solution}
          answerText={html.answerText}
        />
        <div className="mt-6">
          <ReportTask taskId={id} />
        </div>
      </article>
    </TaskSessionProvider>
  );
}
