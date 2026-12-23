import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { expect, test } from "vitest";
import { type ActionError, isTransient } from "./use-error-text";

test.each<[string, ActionError, boolean]>([
  ["a lost connection", { thrownError: new TypeError("fetch failed") }, true],
  ["a server error", { serverError: "unexpected" }, true],
  ["a refused crawler", { serverError: "bot" }, false],
  ["an old release", { serverError: "outdated" }, false],
  [
    "an action of an old release",
    { thrownError: new UnrecognizedActionError("gone") },
    false,
  ],
  ["invalid input", { thrownError: null }, false],
])("%s allows the same request again: $2", (_, error, isRepeated) => {
  expect(isTransient(error)).toBe(isRepeated);
});
