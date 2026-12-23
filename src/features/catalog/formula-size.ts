import {
  type BoxedExpression,
  isFunction,
  isNumber,
} from "@cortex-js/compute-engine";

const variableDigits = 0.5;
const maxDigits = 10_000;

function digitsOfNumber(value: number) {
  if (value === 0 || !Number.isFinite(value)) return 0;
  const decimals = String(value).split(".")[1]?.length ?? 0;
  return Math.max(Math.abs(Math.log10(Math.abs(value))), decimals);
}

function digitsOf(expr: BoxedExpression): number {
  if (isNumber(expr)) return digitsOfNumber(expr.re);
  if (!isFunction(expr)) return variableDigits;
  const digits = expr.ops.map(digitsOf);
  const [first = 0, second = 0] = digits;
  switch (expr.operator) {
    case "Power":
    case "Root":
    case "Sum":
    case "Product":
      return Math.max(first, 0.1) * 10 ** second;
    case "Factorial":
    case "Factorial2":
      return first * 10 ** first;
    case "Binomial":
      return 10 ** first / 3;
    default:
      return digits.reduce((sum, n) => sum + n, 0);
  }
}

export const isTooLarge = (raw: BoxedExpression) =>
  !(digitsOf(raw) <= maxDigits);
