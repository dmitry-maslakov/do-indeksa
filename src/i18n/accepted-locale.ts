import { routing } from "./routing";

type Locale = (typeof routing.locales)[number];

const byLanguage: Record<string, Locale> = {
  sr: "sr-Latn",
  hr: "sr-Latn",
  bs: "sr-Latn",
  cnr: "sr-Latn",
  sh: "sr-Latn",
  ru: "ru",
  en: "en",
};

function weightOf(params: string[]) {
  const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
  return q === undefined ? 1 : Number(q.slice(2));
}

export function acceptedLocale(header: string | null): Locale {
  const languages = (header ?? "")
    .split(",")
    .map((range) => {
      const [tag = "", ...params] = range.split(";");
      return {
        language: tag.trim().split("-")[0]?.toLowerCase() ?? "",
        weight: weightOf(params),
      };
    })
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight);
  for (const { language } of languages) {
    const locale = byLanguage[language];
    if (locale) return locale;
  }
  return routing.defaultLocale;
}
