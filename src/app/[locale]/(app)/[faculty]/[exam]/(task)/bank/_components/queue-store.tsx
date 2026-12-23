"use client";

import { useParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  startTransition,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { arrange, keepVisit, progressOf } from "@/features/bank/queue/arrange";
import type { Queue } from "@/features/bank/queue/queue";
import { recommendationOf } from "@/features/bank/queue/recommendation";
import {
  type NextTask,
  NextTaskContext,
} from "@/features/practice/answer/action-bar";
import { useRouter } from "@/i18n/navigation";
import { navigationCount } from "@/lib/analytics-browser";

interface Meta {
  topic: string;
  topics: { id: string; name: string }[];
  listHref: string;
}

type Starts = Record<string, string>;

interface Loaded {
  topic: string;
  queue: Queue;
  starts: Starts;
}

interface Personal {
  queue: Promise<Queue>;
  starts: Promise<Starts>;
}

interface QueueStore {
  meta?: Meta;
  loaded?: Loaded;
  failed: boolean;
  publish: (meta: Meta, personal: Personal) => void;
  open: NextTask["open"];
}

const QueueContext = createContext<QueueStore | null>(null);

const published = new WeakSet<Promise<Queue>>();

function newest(shown: Loaded | undefined, next: Loaded) {
  if (shown?.topic !== next.topic) return next;
  if (shown.queue.at > next.queue.at) return shown;
  return { ...next, queue: keepVisit(shown.queue, next.queue) };
}

export function QueueProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<Meta>();
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState(false);
  const latest = useRef<{ topic: string; queue: Promise<Queue> }>(undefined);
  const router = useRouter();
  const { id } = useParams<{ id?: string }>();
  const [current, setCurrent] = useState(id);

  if (current !== id) {
    setCurrent(id);
    if (loaded && current)
      setLoaded({ ...loaded, queue: arrange(loaded.queue, current) });
  }

  const publish = useCallback((next: Meta, { queue, starts }: Personal) => {
    if (published.has(queue) && latest.current?.topic === next.topic) return;
    published.add(queue);
    latest.current = { topic: next.topic, queue };
    startTransition(() => {
      setMeta(next);
      setFailed(false);
    });
    Promise.all([queue, starts]).then(
      ([data, starts]) => {
        if (latest.current?.queue !== queue) return;
        const fresh = { topic: next.topic, queue: data, starts };
        startTransition(() => setLoaded((shown) => newest(shown, fresh)));
      },
      () => {
        if (latest.current?.queue === queue)
          startTransition(() => setFailed(true));
      },
    );
  }, []);

  const open = async (href: string, saving?: Promise<unknown>) => {
    const before = navigationCount();
    await saving;
    if (navigationCount() === before) router.push(href);
  };

  return (
    <QueueContext value={{ meta, loaded, failed, publish, open }}>
      {children}
    </QueueContext>
  );
}

export function useQueue() {
  const store = use(QueueContext);
  if (!store) throw new Error("useQueue needs a QueueProvider");
  return store;
}

export function useVisitProgress() {
  const { id } = useParams<{ id?: string }>();
  const { meta, loaded } = useQueue();
  if (!id || !meta || loaded?.topic !== meta.topic) return undefined;
  return progressOf(arrange(loaded.queue, id), id);
}

function useNextTask(id: string): NextTask | undefined {
  const { meta, loaded, failed, open } = useQueue();
  if (!meta) return undefined;
  if (loaded?.topic !== meta.topic)
    return failed ? { href: meta.listHref, open } : undefined;
  const [next] = arrange(loaded.queue, id).upcoming;
  return {
    href: next && `/bank/${next.id}`,
    recommendation: recommendationOf("next", meta.topic, next),
    open,
  };
}

export function LiveNextTask({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const next = useNextTask(id);
  return <NextTaskContext value={next}>{children}</NextTaskContext>;
}

export function QueueFeed({
  topic,
  topics,
  listHref,
  starts,
  queue,
}: Meta & Personal) {
  const { publish } = useQueue();

  useEffect(() => {
    publish({ topic, topics, listHref }, { queue, starts });
  }, [publish, topic, topics, listHref, starts, queue]);

  return null;
}
