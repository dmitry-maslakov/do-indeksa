import { attempt, noop, round } from "es-toolkit";
import InAppSpy from "inapp-spy";
import type { EventMap } from "./analytics-schema";
import { readCookie } from "./cookies";
import { daySeconds, secondMs } from "./dates";
import { type RouteTemplate, routeOf } from "./routes";
import type { clientEvents } from "./site-events";

export const aidCookie = "aid";
export const automatedCookie = "automated";
export const consentCookie = "analytics";
export const analyticsCookieAge = 400 * daySeconds;
export const batchBytes = 32 * 1024;
export const shareSource = "share";
export const shownAttribute = "data-shown";

export interface BrowserEvents extends EventMap<typeof clientEvents> {}

type Name = keyof BrowserEvents;
type Navigation = BrowserEvents["page_view"]["nav"];
type Vital = BrowserEvents["web_vital"];
type ErrorKind = BrowserEvents["error_shown"]["kind"];

interface Queued {
  name: Name;
  props: BrowserEvents[Name];
  path: string;
  referrer?: string;
  at: number;
}

export interface Intent {
  via: string;
  placement?: string;
  rank?: number;
  shown_id?: string;
}

interface BrowserExtras {
  globalPrivacyControl?: boolean;
  connection?: {
    effectiveType?: BrowserEvents["visit_started"]["effective_type"];
    saveData?: boolean;
  };
}

const batchSize = 10;
const flushMs = 5 * secondMs;
const flushBytes = batchBytes / 2;
const visitKey = "visit";

const releaseKey = "release";
const browser = () => navigator as Navigator & BrowserExtras;
const historyIntent: Intent = { via: "history" };

let queue: Queued[] = [];
let queuedBytes = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let loadPath = "/";
let pageViews = 0;
let navigations = 0;
let lastRoute: RouteTemplate | undefined;
let transition: { nav: Navigation; at: number } | undefined;
let pendingIntent: Intent | null | undefined;
let intent: Intent | undefined;

const isUtm = (key: string) => key.startsWith("utm_");
const adClickIds = new Set(["fbclid", "gclid", "ttclid"]);
const isTracking = (key: string) => isUtm(key) || adClickIds.has(key);

export function utmOnly(url: URL) {
  for (const key of [...url.searchParams.keys()])
    if (!isUtm(key)) url.searchParams.delete(key);
  return url;
}

function currentPath() {
  const { pathname, search } = utmOnly(new URL(location.href));
  return pathname + search;
}

export function dropTracking() {
  const url = new URL(location.href);
  const tracking = [...url.searchParams.keys()].filter(isTracking);
  for (const key of tracking) url.searchParams.delete(key);
  if (!tracking.length) return;
  history.replaceState(null, "", url);
  return url.href;
}

export function analyticsConsent() {
  if (browser().globalPrivacyControl) return "gpc";
  return readCookie(consentCookie) === "off" ? "off" : "on";
}

export function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return Promise.resolve();
  const now = Date.now();
  const events = queue.map(({ at, ...event }) => ({
    ...event,
    ago: Math.max(0, now - at),
  }));
  queue = [];
  queuedBytes = 0;
  return fetch("/api/events", {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: crypto.randomUUID(), events }),
  }).then(noop, noop);
}

function enqueue<Event extends Name>(
  name: Event,
  props: BrowserEvents[Event],
  path = currentPath(),
  referrer?: string,
) {
  if (analyticsConsent() !== "on") return;
  const item = { name, props, path, referrer, at: Date.now() };
  const bytes = JSON.stringify(item).length;
  if (queuedBytes + bytes > flushBytes) flush();
  queue.push(item);
  queuedBytes += bytes;
  if (queue.length >= batchSize || document.visibilityState === "hidden")
    flush();
  else timer ??= setTimeout(flush, flushMs);
}

export const queueEvent = <Event extends Name>(
  name: Event,
  props: BrowserEvents[Event],
  path?: string,
) => enqueue(name, props, path);

function crossReferrer() {
  const [, url] = attempt(() => new URL(document.referrer));
  return url && url.host !== location.host ? url.origin : undefined;
}

function inApp() {
  const { isInApp, appKey, ua } = InAppSpy();
  if (/\bViber\//.test(ua)) return "viber";
  return isInApp ? (appKey ?? "other") : undefined;
}

function startVisit() {
  const firstVisit = !readCookie(aidCookie);
  if (firstVisit)
    document.cookie = `${aidCookie}=${crypto.randomUUID()}; Max-Age=${analyticsCookieAge}; Path=/; SameSite=Lax; Secure`;
  if (navigator.webdriver)
    document.cookie = `${automatedCookie}=1; Path=/; SameSite=Lax; Secure`;
  if (attempt(() => sessionStorage.getItem(visitKey))[1]) return;
  attempt(() => sessionStorage.setItem(visitKey, "1"));
  const { connection, language } = browser();
  const pointer = (["coarse", "fine"] as const).find(
    (kind) => matchMedia(`(pointer: ${kind})`).matches,
  );
  enqueue(
    "visit_started",
    {
      first_visit: firstVisit,
      pointer: pointer ?? "none",
      viewport_w: innerWidth,
      dpr: round(devicePixelRatio, 2),
      effective_type: connection?.effectiveType,
      save_data: connection?.saveData,
      standalone: matchMedia("(display-mode: standalone)").matches,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      browser_lang: language,
      in_app: inApp(),
    },
    loadPath,
    crossReferrer(),
  );
}

export const intentOf = (intent: Intent) => JSON.stringify(intent);

export const controlOf = (control: BrowserEvents["control_used"]) =>
  JSON.stringify(control);

export const rememberIntent = (value: Intent | null) => {
  pendingIntent = value;
};

export function takeIntent() {
  const taken = intent;
  intent = undefined;
  return taken;
}

const dataOf = (element: Element | null | undefined, name: string) => {
  const value = element?.getAttribute(name);
  return value ? attempt(() => JSON.parse(value))[1] : undefined;
};

function clicked(event: MouseEvent) {
  const target = event.target as Element;
  const control = target.closest?.("[data-control]");
  if (control && !control.matches("details[open] > summary"))
    enqueue("control_used", dataOf(control, "data-control"));
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const link = target.closest?.("[data-intent]");
  const intent: Intent | undefined = dataOf(link, "data-intent");
  const shown = link?.closest(`[${shownAttribute}]`);
  pendingIntent = intent
    ? { ...intent, shown_id: shown?.getAttribute(shownAttribute) ?? undefined }
    : null;
}

const sharedIntent = (): Intent | undefined =>
  new URLSearchParams(location.search).get("utm_source") === shareSource
    ? { via: shareSource }
    : undefined;

export function startAnalytics() {
  loadPath = currentPath();
  intent = loadNavigation() === "load" ? sharedIntent() : historyIntent;
  addEventListener("click", clicked, true);
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  if (analyticsConsent() === "on") startVisit();
  else document.cookie = `${aidCookie}=; Max-Age=0; Path=/`;
}

export const navigationCount = () => navigations;

export function navigationStarted(nav: Navigation) {
  navigations += 1;
  transition = { nav, at: performance.now() };
  if (nav === "traverse") intent = historyIntent;
  else if (pendingIntent !== undefined) intent = pendingIntent ?? undefined;
  pendingIntent = undefined;
}

function loadNavigation(): Navigation {
  const [entry] = performance.getEntriesByType("navigation");
  const type = entry && (entry as PerformanceNavigationTiming).type;
  if (type === "reload") return "reload";
  return type === "back_forward" ? "traverse" : "load";
}

function newRelease() {
  const release = document.documentElement.dataset.dplId;
  const [, before] = attempt(() => sessionStorage.getItem(releaseKey));
  if (!release) return undefined;
  attempt(() => sessionStorage.setItem(releaseKey, release));
  return before && before !== release ? true : undefined;
}

export function viewPage(pathname: string) {
  const first = pageViews++ === 0;
  const params = new URLSearchParams(location.search);
  const queryKeys = [...new Set(params.keys())];
  queueEvent("page_view", {
    path: pathname,
    nav: first ? loadNavigation() : (transition?.nav ?? "push"),
    nav_ms:
      first || !transition
        ? undefined
        : Math.round(performance.now() - transition.at),
    query_keys: queryKeys.length ? queryKeys.slice(0, 20) : undefined,
    tab:
      params.get("tab") ??
      params.get("by") ??
      params.get("fallback") ??
      undefined,
    visible: document.visibilityState === "visible",
    prev_route: lastRoute,
    new_release: first ? newRelease() : undefined,
  });
  lastRoute = routeOf(pathname).route;
  transition = undefined;
  if (!first) return;
  pendingIntent = undefined;
  flush();
}

export const recordError = (kind: ErrorKind, digest?: string) =>
  queueEvent("error_shown", { kind, path: location.pathname, digest });

export function reportVital(metric: {
  name: Vital["metric"] | "FID";
  value: number;
  rating: Vital["rating"];
  navigationType: Vital["nav_type"];
}) {
  if (metric.name === "FID") return;
  enqueue(
    "web_vital",
    {
      metric: metric.name,
      value:
        metric.name === "CLS"
          ? round(metric.value, 4)
          : Math.round(metric.value),
      rating: metric.rating,
      nav_type: metric.navigationType,
    },
    loadPath,
  );
}
