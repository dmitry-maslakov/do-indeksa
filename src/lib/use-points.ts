import { type NumberFormatOptions, useFormatter } from "next-intl";

export function usePoints() {
  const format = useFormatter();
  return (points: number, options?: NumberFormatOptions) =>
    format.number(points, options).replace("-", "−");
}
