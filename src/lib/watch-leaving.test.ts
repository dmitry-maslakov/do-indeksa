import { beforeEach, expect, it, vi } from "vitest";
import { flush } from "./analytics-browser";
import type { Exit } from "./analytics-schema";
import { watchLeaving } from "./watch-leaving";

vi.mock("./analytics-browser", () => ({ flush: vi.fn() }));

const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const tab = new EventTarget();
vi.stubGlobal("document", page);
vi.stubGlobal("addEventListener", tab.addEventListener.bind(tab));

const show = (visibilityState: "visible" | "hidden") => {
  page.visibilityState = visibilityState;
  page.dispatchEvent(new Event("visibilitychange"));
};
const hidePage = () => tab.dispatchEvent(new Event("pagehide"));

let exits: Exit[];
const watch = (back?: () => void) =>
  watchLeaving((exit) => exits.push(exit), back);

beforeEach(() => {
  exits = [];
  page.visibilityState = "visible";
  vi.mocked(flush).mockClear();
});

it("reports a closed tab once and sends the events", () => {
  const stop = watch();
  hidePage();
  expect(flush).toHaveBeenCalledTimes(1);
  show("hidden");
  stop();
  expect(exits).toEqual(["pagehide"]);
});

it("reports again only after the page was visible", () => {
  const back = vi.fn();
  const stop = watch(back);
  show("hidden");
  hidePage();
  expect(back).not.toHaveBeenCalled();
  show("visible");
  expect(back).toHaveBeenCalledTimes(1);
  show("hidden");
  stop();
  expect(exits).toEqual(["hidden", "hidden"]);
});

it("reports a navigation and stops listening", () => {
  watch()();
  show("hidden");
  hidePage();
  expect(exits).toEqual(["navigate"]);
});
