import { attempt } from "es-toolkit";
import { useEffect, useEffectEvent } from "react";

export function useKeptAnswer(
  taskId: string,
  values: string[],
  keeps: boolean,
  restore: (values: string[]) => void,
) {
  const key = `answer:${taskId}`;
  const apply = useEffectEvent((kept: string[]) => {
    if (kept.length === values.length) restore(kept);
  });
  useEffect(() => {
    const [, kept] = attempt(() => sessionStorage.getItem(key));
    if (!kept) return;
    sessionStorage.removeItem(key);
    apply(JSON.parse(kept));
  }, [key]);
  useEffect(() => {
    if (!keeps) return;
    attempt(() => sessionStorage.setItem(key, JSON.stringify(values)));
    return () => {
      attempt(() => sessionStorage.removeItem(key));
    };
  }, [key, values, keeps]);
}
