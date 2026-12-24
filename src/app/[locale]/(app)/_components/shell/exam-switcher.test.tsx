import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { type ExamGroup, examGroups } from "@/features/catalog/exams";
import messages from "../../../../../../messages/sr-Latn.json";
import { ExamSwitcher } from "./exam-switcher";

vi.mock("@/i18n/navigation", () => ({ Link: "a" }));

const groups = examGroups("sr-Latn");
const etf = groups.find((g) => g.id === "etf") as ExamGroup;
const [math] = etf.exams;

function phoneButton(groups: ExamGroup[], current: string) {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="sr-Latn" messages={messages}>
      <ExamSwitcher groups={groups} current={current} />
    </NextIntlClientProvider>,
  );
  return Array.from(
    html.matchAll(/<span class="(?:max-xs|xs):hidden">([^<]*)/g),
    ([, text]) => text,
  );
}

it("shows the code of an exam on a narrow phone", () => {
  expect(phoneButton(groups, "ftn-p1")).toEqual(["FTN · P1", "P1"]);
});

it("shows the faculty of its only exam without a code", () => {
  expect(phoneButton(groups, "etf-math")).toEqual(["ETF", "ETF"]);
});

it("names an exam without a code next to another one", () => {
  const physics = { ...math, id: "etf-physics", title: "Fizika" };
  const both = [{ ...etf, exams: [...etf.exams, physics] }] as ExamGroup[];
  expect(phoneButton(both, "etf-math")).toEqual([
    "ETF · Matematika",
    "Matematika",
  ]);
  expect(phoneButton(both, "etf-physics")).toEqual(["ETF · Fizika", "Fizika"]);
});
