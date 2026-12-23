import path from "node:path";
import type {
  FullConfig,
  FullResult,
  Location,
  Reporter,
  Suite,
  TestCase,
  TestError,
  TestResult,
} from "@playwright/test/reporter";

const report = (text: string, location?: Location) => {
  const place = location
    ? ` file=${path.relative("", location.file)},line=${location.line}`
    : "";
  console.log(`::error${place}::${text}`);
};

export default class BankReporter implements Reporter {
  private root?: Suite;

  onBegin(_config: FullConfig, root: Suite) {
    this.root = root;
  }

  onError(error: TestError) {
    report("error outside a test", error.location);
  }

  onTestEnd(test: TestCase, { status, error, retry }: TestResult) {
    if (status === "skipped" || status === test.expectedStatus) return;
    const title = test.titlePath().filter(Boolean).join(" › ");
    report(
      `${title}: ${status}, attempt ${retry + 1}`,
      error?.location ?? test.location,
    );
  }

  onEnd({ status }: FullResult) {
    const outcomes = Map.groupBy(this.root?.allTests() ?? [], (test) =>
      test.outcome(),
    );
    for (const [outcome, tests] of outcomes)
      console.log(`${outcome}: ${tests.length}`);
    console.log(status);
  }
}
