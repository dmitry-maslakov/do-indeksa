import { attempt } from "es-toolkit";
import { useSyncExternalStore } from "react";
import { useExamPath } from "@/i18n/navigation";

const keyOf = (exam: string) => `bank-list:${exam}`;

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};

export const rememberList = (exam: string, href: string) => {
  const key = keyOf(exam);
  attempt(() => sessionStorage.setItem(key, href));
  window.dispatchEvent(new StorageEvent("storage", { key }));
};

export const useListHref = (fallback: string) => {
  const key = keyOf(useExamPath());
  return useSyncExternalStore(
    subscribe,
    () => attempt(() => sessionStorage.getItem(key))[1] ?? fallback,
    () => fallback,
  );
};
