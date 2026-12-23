import { useLayoutEffect, useRef } from "react";

interface OpenedCard {
  href: string;
  top: number;
}

let returned: OpenedCard | undefined;

if (typeof window !== "undefined") {
  returned = history.state?.openedCard;
  addEventListener("popstate", ({ state }) => {
    returned = state?.openedCard;
  });
}

export function rememberCard(link: HTMLAnchorElement) {
  const openedCard: OpenedCard = {
    href: link.pathname,
    top: link.getBoundingClientRect().top,
  };
  history.replaceState({ ...history.state, openedCard }, "");
}

function takeCard(list: HTMLElement) {
  if (!returned) return;
  const { href, top } = returned;
  returned = undefined;
  const { openedCard, ...state } = history.state ?? {};
  if (openedCard) history.replaceState(state, "");
  const link = list.querySelector(`a[href="${href}"]`);
  return link && { link, top };
}

function returnToCard(list: HTMLElement) {
  let card: ReturnType<typeof takeCard>;
  const place = () => {
    card ??= takeCard(list);
    if (!card) return;
    const before = scrollY;
    scrollBy({
      top: card.link.getBoundingClientRect().top - card.top,
      behavior: "instant",
    });
    if (scrollY !== before) frame = requestAnimationFrame(place);
  };
  let frame = requestAnimationFrame(place);
  return () => cancelAnimationFrame(frame);
}

export function useOpenedCard(ready: boolean) {
  const list = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (ready && list.current) return returnToCard(list.current);
  }, [ready]);

  return list;
}
