import { union } from "es-toolkit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MathHtml } from "@/components/math-html";
import { PersonalBoundary } from "@/components/personal-boundary";
import { TaskSignInStrip } from "@/features/account/sign-in-strip";
import { bankHref } from "@/features/bank/params";
import { examWords } from "@/features/catalog/exam-words";
import { canonicalHref, examOf } from "@/features/catalog/exams";
import { levelOf } from "@/features/catalog/level";
import { renderTask, sourceIn, taskIn } from "@/features/catalog/tasks";
import { topicLook, topicName } from "@/features/catalog/topics";
import { AnswerForm } from "@/features/practice/answer/answer-form";
import { ReportTask } from "@/features/practice/report/report-task";
import { HelpPanel } from "@/features/practice/reveal/help-panel";
import { SittingFeed } from "@/features/practice/session/sitting-feed";
import { TaskSessionProvider } from "@/features/practice/session/task-session";
import { untranslated } from "@/i18n/alternates";
import { type ExamStaticParams, prerendered } from "@/lib/prerender";
import { examAt } from "../../../_components/exam-at";
import { LiveNextTask, QueueFeed } from "../_components/queue-store";
import { firstTasks } from "./_components/first-tasks";
import { loadPersonal, loadSitting } from "./_components/personal";
import { PhoneBar } from "./_components/phone-bar";
import { TaskFigure } from "./_components/task-figure";
import { TaskMeta } from "./_components/task-meta";
import {
  taskDescription,
  taskHeading,
  taskTitle,
} from "./_components/task-metadata";

export async function generateStaticParams({ params }: ExamStaticParams) {
  const ids = await firstTasks(examAt(params));
  return prerendered(params.locale, ids).map((id) => ({ id }));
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
      <PersonalBoundary fallback={null}>
        <Suspense>
          <SittingFeed sitting={loadSitting(examId, id)} />
        </Suspense>
      </PersonalBoundary>
      <PhoneBar
        title={topic}
        listHref={feed.listHref}
        look={topicLook(task.topic)}
      />
      <article className="flex min-w-0 max-w-task flex-1 flex-col pt-1">
        <h1 className="sr-only">{taskHeading(examId, task, locale, t)}</h1>
        <div className="flex min-h-10 items-start md:items-center">
          <PersonalBoundary fallback={<TaskMeta {...meta} />}>
            <Suspense fallback={<TaskMeta {...meta} />}>
              <TaskMeta
                {...meta}
                before={personal.then((p) => p.queue.before)}
              />
            </Suspense>
          </PersonalBoundary>
        </div>
        <MathHtml
          html={html.statement}
          className="mt-3 text-task md:mt-6 md:text-task-lg [&_strong]:font-semibold"
        />
        {html.figure && <TaskFigure taskId={id} html={html.figure} />}
        <LiveNextTask id={id}>
          <AnswerForm
            taskId={id}
            parts={html.parts}
            choice={html.choice}
            unchecked={html.unchecked}
            answerValues={html.answerValues}
            afterCorrect={
              <PersonalBoundary fallback={null}>
                <Suspense>
                  <TaskSignInStrip solved={personal.then((p) => p.solved)} />
                </Suspense>
              </PersonalBoundary>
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
