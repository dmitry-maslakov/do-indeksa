import { type BoxedExpression, isFunction } from "@cortex-js/compute-engine";
import { uniq } from "es-toolkit";

const rounding = 0.02;
const tolerance = 1e-9;
const vanishing = 1e-12;
const largeModulus = 1e15;
const enoughPoints = 3;

const realValues = [1.37, 0.43, -0.29, 2.83, 0.71, 0.11, -1.61, 6.19];
const countValues = [2, 6, 3, 8, 5, 9, 4, 7];
const countNames = /^[klmn]$/;

function fixedPoints(exprs: BoxedExpression[]) {
  const names = uniq(exprs.flatMap((expr) => expr.unknowns)).sort();
  return realValues.map((_, point) =>
    Object.fromEntries(
      names.map((name, i) => {
        const values = countNames.test(name) ? countValues : realValues;
        return [name, values[(point + i) % values.length] ?? 0];
      }),
    ),
  );
}

const hasUnknowns = (expr: BoxedExpression) => expr.unknowns.length > 0;

const isTuple = (expr: BoxedExpression) => isFunction(expr, "Tuple");

const oneSide = (expr: BoxedExpression) =>
  isFunction(expr) && expr.operator === "Equal"
    ? expr.op1.sub(expr.op2)
    : undefined;

interface Complex {
  re: number;
  im: number;
}

const modulus = ({ re, im }: Complex) => Math.hypot(re, im);

function isClose(a: Complex, b: Complex) {
  const size = Math.max(modulus(a), modulus(b));
  const gap = modulus({ re: a.re - b.re, im: a.im - b.im });
  return Number.isFinite(size) && gap <= tolerance * size;
}

const quotient = (a: Complex, b: Complex) => {
  const square = b.re ** 2 + b.im ** 2;
  return {
    re: (a.re * b.re + a.im * b.im) / square,
    im: (a.im * b.re - a.re * b.im) / square,
  };
};

function valuesOf(key: BoxedExpression, given: BoxedExpression) {
  const values = fixedPoints([key, given])
    .map((point) => [key.subs(point).N(), given.subs(point).N()] as const)
    .filter((pair) => {
      const sizes = pair.map(modulus);
      return sizes.some(Number.isFinite) && !sizes.every((x) => x < vanishing);
    });
  const real = values.filter(([{ re, im }]) => Number.isFinite(re) && im === 0);
  return real.length >= enoughPoints ? real : values;
}

function identical(key: BoxedExpression, given: BoxedExpression) {
  const values = valuesOf(key, given);
  return values.length > 0 && values.every(([a, b]) => isClose(a, b));
}

function proportional(key: BoxedExpression, given: BoxedExpression) {
  const [first, ...rest] = valuesOf(key, given).map(([a, b]) => quotient(a, b));
  return (
    first !== undefined &&
    modulus(first) > 0 &&
    rest.length > 0 &&
    rest.every((ratio) => isClose(ratio, first))
  );
}

function sameLarge(key: BoxedExpression, given: BoxedExpression) {
  if (key.isRational && given.isRational) return false;
  if (modulus(key.N()) < largeModulus) return false;
  return isClose(key.div(given).N(), { re: 1, im: 0 });
}

export function equal(key: BoxedExpression, given: BoxedExpression): boolean {
  if (key.isEqual(given) === true) return true;
  if (isTuple(key) && isTuple(given))
    return sameTuple([...key.ops], [...given.ops]);
  if (!hasUnknowns(key) && !hasUnknowns(given)) return sameLarge(key, given);
  const [keySide, givenSide] = [oneSide(key), oneSide(given)];
  if (keySide && givenSide) return proportional(keySide, givenSide);
  return identical(key, given);
}

export const sameList = <T>(a: T[], b: T[], same: (x: T, y: T) => boolean) =>
  a.length === b.length &&
  a.every((x, i) => b[i] !== undefined && same(x, b[i]));

export const sameTuple = (a: BoxedExpression[], b: BoxedExpression[]) =>
  sameList(a, b, equal);

function numbersOf(
  expr: BoxedExpression,
  point: Record<string, number>,
): number[] {
  const { re, im } = expr.subs(point).N();
  if (!Number.isNaN(re)) return [re, im];
  return isFunction(expr)
    ? expr.ops.flatMap((op) => numbersOf(op, point))
    : [re];
}

const near = (a: number, b: number) =>
  a === b || Math.abs(a - b) <= rounding * Math.max(Math.abs(a), Math.abs(b));

export function sameNumbers(
  given: BoxedExpression[],
  expected: BoxedExpression[],
) {
  const [point = {}] = fixedPoints([...given, ...expected]);
  const [a = [], b = []] = [given, expected].map((side) =>
    side.flatMap((expr) => numbersOf(expr, point)).sort((x, y) => x - y),
  );
  return a.length === b.length && a.every((x, i) => near(x, b[i] ?? NaN));
}
