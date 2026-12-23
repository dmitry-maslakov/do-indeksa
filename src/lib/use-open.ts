import { useEffect, useState } from "react";

export function useOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const close = () => setOpen(false);
    addEventListener("popstate", close);
    return () => {
      removeEventListener("popstate", close);
      close();
    };
  }, []);
  return [open, setOpen] as const;
}
