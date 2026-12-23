import { expect, it } from "vitest";
import { clientEvents } from "./site-events";

it("never uses OpenPanel's reserved keys", () => {
  const keys = clientEvents.flatMap(({ props }) => Object.keys(props.shape));
  expect(keys.filter((key) => key.startsWith("__"))).toEqual([]);
});
