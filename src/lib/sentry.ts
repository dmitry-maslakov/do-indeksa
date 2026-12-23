import type { StreamedSpanJSON } from "@sentry/core";
import { mapValues } from "es-toolkit";

export const sentryOptions = {
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
  },
};

const withoutQuery = (text: string) =>
  text.replace(/^((?:[A-Z]+ )?(?:\w+:\/)?\/[^?]*)\?.*/s, "$1");

export const dropSpanQueries = (span: StreamedSpanJSON): StreamedSpanJSON => ({
  ...span,
  name: withoutQuery(span.name),
  attributes: mapValues(span.attributes, (value) =>
    typeof value === "string" ? withoutQuery(value) : value,
  ),
});
