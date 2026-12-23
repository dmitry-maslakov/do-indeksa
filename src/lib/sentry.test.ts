import { expect, it } from "vitest";
import { dropSpanQueries } from "./sentry";

const span = {
  trace_id: "a",
  span_id: "b",
  start_timestamp: 0,
  status: "ok",
  is_segment: true,
} as const;

it("keeps only the path of the addresses in a span", () => {
  expect(
    dropSpanQueries({
      ...span,
      name: "GET /ftn/p1?a=1&b=2",
      attributes: {
        "http.target": "/ftn/p1?a=1&b=2",
        "url.full": "https://example.com/ftn/p1?a=1&b=2",
        "http.route": "/[locale]/[faculty]/[exam]",
        "http.status_code": 200,
      },
    }),
  ).toEqual({
    ...span,
    name: "GET /ftn/p1",
    attributes: {
      "http.target": "/ftn/p1",
      "url.full": "https://example.com/ftn/p1",
      "http.route": "/[locale]/[faculty]/[exam]",
      "http.status_code": 200,
    },
  });
});

it("keeps the text of a query to the database", () => {
  const attributes = {
    "db.query.text": 'select "id" from "tasks" where "topic" in ($?) limit ?',
  };
  expect(dropSpanQueries({ ...span, name: "select", attributes })).toEqual({
    ...span,
    name: "select",
    attributes,
  });
});
