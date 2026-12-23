import { flow } from "es-toolkit";
import { convertLatexToAsciiMath } from "mathlive/ssr";

const structure = new Set(["frac", "sqrt", "lim", "{", "}", "%"]);

const layout =
  /\\(?:left|right|middle|[bB]igg?[lrm]?|displaystyle|limits|!)(?![a-zA-Z])/g;

const functions = new Set(
  "sin cos tan cot sec arcsin arccos arctan log ln lg arg min max".split(" "),
);

const argument = String.raw`\s*(?:[0-9a-zA-Z]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})`;

const calledFraction = new RegExp(
  String.raw`(\\(?:${[...functions].join("|")}|operatorname\{[a-zA-Z]+\})(?:[_^]${argument})*)\s*(\\frac${argument}${argument})`,
  "g",
);

const symbols: Record<string, string> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  Delta: "Δ",
  varepsilon: "ε",
  theta: "θ",
  lambda: "λ",
  mu: "μ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  varphi: "φ",
  omega: "ω",
  infty: "∞",
  cdot: "·",
  times: "×",
  pm: "±",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ne: "≠",
  neq: "≠",
  approx: "≈",
  to: "→",
  in: " ∈ ",
  mid: " | ",
  cup: "∪",
  cap: "∩",
  setminus: "∖",
  subset: "⊂",
  varnothing: "∅",
  angle: "∠",
  sphericalangle: "∠",
  circ: "∘",
  triangle: "△",
  parallel: "∥",
  perp: "⟂",
  int: "∫",
  sum: "∑",
  ldots: "…",
  dots: "…",
  cdots: "…",
  colon: ":",
  quad: " ",
  qquad: " ",
  " ": " ",
  ",": " ",
  ";": " ",
};

const sets: Record<string, string> = {
  N: "ℕ",
  Z: "ℤ",
  Q: "ℚ",
  R: "ℝ",
  C: "ℂ",
};

const degrees = "⁰¹²³⁴⁵⁶⁷⁸⁹";

const words = (text: string) => `\\text{${text}}`;

const system = (source: string, body: string) =>
  body.includes("&")
    ? source
    : body.replace(/[.,;]?\s*\\\\(?:\[[^\]]*\])?\s*/g, ", ").trim();

const token =
  /\\(?:text|mathrm)\{([^{}\\]*)\}|\\math(?:bb|bf)\s*\{?([A-Z])\}?|(\|\s*)?\\(?:operatorname\{([a-zA-Z]+)\}|([a-zA-Z]+|.))|,\s+|'+|~/g;

function readable(latex: string) {
  let known = true;
  const source = latex
    .replace(layout, "")
    .replace(/\\[dt]frac/g, "\\frac")
    .replace(/\\begin\{cases\}(.*?)\\end\{cases\}/gs, system)
    .replace(/\^(?:\\circ|\{\\circ\})/g, words("°"))
    .replace(calledFraction, "$1($2)")
    .replace(/(\d)(?=\\frac\{?\d)/g, `$1${words(" ")}`)
    .replace(token, (match, text, set, bar = "", name, command) => {
      if (text !== undefined) return words(text);
      if (match.startsWith("'")) return words("′".repeat(match.length));
      if (match === "~") return words(" ");
      if (match.startsWith(",")) return `,${words(" ")}`;
      if (set && sets[set]) return words(sets[set]);
      const called = name ?? (functions.has(command) && command);
      if (called) return bar + words(`${bar ? "" : " "}${called} `);
      if (symbols[command]) return `${bar}{${words(symbols[command])}}`;
      known &&= structure.has(command);
      return match;
    });
  return known ? source : null;
}

const unquoted = (ascii: string) =>
  ascii.replace(/"([^"]*)" ?/g, (_, text) => text.replaceAll(" ", "\u00a0"));

const joined = (text: string) =>
  text
    .replace(/(?<!\p{L})(\p{L}) (?=\p{L}(?!\p{L})|sqrt|root)/gu, "$1")
    .replace(/\s+/g, " ")
    .replace(/(?<=[([{=<>+\-·×/^_≤≥]) | (?=[)\]},;:^_=·×])/g, "")
    .replace(/(?<=\p{L}{2}) (?=[([{])/gu, "");

const roots = (text: string) =>
  text
    .replace(/root\((\d)\)\(/g, (_, degree) => `${degrees[degree]}√(`)
    .replaceAll("sqrt(", "√(")
    .replace(/√\((\p{N}+|\p{L})\)(?![\p{L}\p{N}(^_])/gu, "√$1");

const fractions = (text: string) =>
  text
    .replace(
      /(?<![\p{L}\p{N})_^])\(([\p{L}\p{N}]+)\)\/\((\p{N}+|\p{L})\)(?=[\p{L}\p{N}√(^_])/gu,
      "($1/$2)",
    )
    .replace(/(?<![\p{L}\p{N})_^])\(([\p{L}\p{N}_^√]+)\)(?=\/)/gu, "$1")
    .replace(
      /\/\((√?(?:\p{N}+|\p{L})(?:[_^]\p{N})?)\)(?![\p{L}\p{N}√(^_])/gu,
      "/$1",
    );

const indexes = (text: string) =>
  text
    .replace(
      /((?:\p{Ll}{2,}|[∫∑])(?:[_^](?:\p{L}|\p{N}|\((?:[^()]|\([^()]*\))*\)))+)(?=[\p{L}\p{N}√])/gu,
      "$1 ",
    )
    .replace(/([_^])\((\p{L}|\p{N}+)\)(?![\p{L}\p{N}])/gu, "$1$2");

const products = (text: string) =>
  text.replace(/(?<=[\p{L}\p{N})\]}′°!])(?=[⁰¹²³⁴⁵⁶⁷⁸⁹]√)/gu, "·");

function operators(text: string) {
  let depth = 0;
  return text.replace(
    /[([{]|[)\]}]|(?<=[\p{L}\p{N})\]}′°…!%]\|*)[-+±=<>≤≥≠≈→]/gu,
    (mark) => {
      if ("([{".includes(mark)) depth++;
      else if (")]}".includes(mark)) depth--;
      else if (depth === 0) return ` ${mark} `;
      return mark;
    },
  );
}

const polish = flow(
  unquoted,
  joined,
  roots,
  fractions,
  indexes,
  products,
  operators,
);

export function formulaText(latex: string) {
  const source = readable(latex);
  if (source === null) return null;
  const text = polish(convertLatexToAsciiMath(source)).trim();
  return /[\\"]|root\(/.test(text) ? null : text || null;
}
