import { cn } from "cn";
import type { Task } from "content-collections";
import { compact } from "es-toolkit";
import { getLocale, getTranslations } from "next-intl/server";
import { MathHtml } from "@/components/math-html";
import { examRecord } from "@/features/catalog/exams";
import { levelOf } from "@/features/catalog/level";
import { examSource } from "@/features/catalog/source";
import { getTask, renderStatement } from "@/features/catalog/tasks";
import { TopicIcon } from "@/features/catalog/topic-icon";
import { topicLook, topicName } from "@/features/catalog/topics";
import { SampleStage } from "./sample-stage";
import { delayed } from "./topic-map-sample";

interface TaskCardProps {
  task: Task;
  statement: string;
  place: number;
  last: boolean;
}

async function TaskCard({ task, statement, place, last }: TaskCardProps) {
  const paper = examSource(task.source);
  const [t, locale] = await Promise.all([getTranslations("Bank"), getLocale()]);

  return (
    <article
      style={delayed(place * 3)}
      className={cn(
        "col-start-1 row-start-1 flex flex-col gap-2.5 rounded-2xl border border-input bg-card px-4 pt-4 pb-4.5 motion-reduce:animate-none lg:px-6 lg:pt-4.5 lg:pb-6",
        last ? "animate-sample-deal" : "animate-sample-pass",
        place > 0 && "motion-reduce:invisible",
      )}
    >
      <span className="inline-flex items-center gap-2 font-semibold text-sm">
        <TopicIcon {...topicLook(task.topic)} size="sm" />
        {topicName(task.topic, locale)}
      </span>
      <span className="flex gap-3 text-sm text-subtle">
        <span>
          {paper
            ? t("sources", { source: "exam", faculty: paper.faculty })
            : t("sources", { source: "ours" })}
        </span>
        <span>{t("taskLevel", { level: levelOf(task.difficulty) })}</span>
      </span>
      <MathHtml
        html={statement}
        className="mt-0.5 text-base leading-relaxed lg:text-lg [&_.katex-display]:my-2 [&_p+p]:mt-2"
      />
    </article>
  );
}

export async function TaskSample({ sample }: { sample: string }) {
  const tasks = compact(
    (examRecord(sample).sampleTasks ?? []).map((id) => getTask(id)),
  );
  if (tasks.length === 0) return null;
  const statements = await Promise.all(tasks.map(renderStatement));

  return (
    <SampleStage className="relative -mt-3 ml-auto grid w-80 max-w-full lg:-mt-11 lg:ml-38 lg:w-105">
      {tasks.map((task, i) => (
        <TaskCard
          key={task.id}
          task={task}
          statement={statements[i] ?? ""}
          place={i}
          last={i === tasks.length - 1}
        />
      ))}
    </SampleStage>
  );
}
