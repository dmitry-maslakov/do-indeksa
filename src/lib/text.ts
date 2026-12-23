import { deburr, kebabCase } from "es-toolkit";

const latin = (s: string) => deburr(s.replaceAll(/đ/gi, "dj")).toLowerCase();

const cyrillic: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  ђ: "dj",
  е: "e",
  ё: "e",
  ж: "z",
  з: "z",
  и: "i",
  й: "i",
  ј: "j",
  к: "k",
  л: "l",
  љ: "lj",
  м: "m",
  н: "n",
  њ: "nj",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  ћ: "c",
  у: "u",
  ф: "f",
  х: "h",
  ц: "c",
  ч: "c",
  џ: "dz",
  ш: "s",
  щ: "s",
  ъ: "",
  ы: "i",
  ь: "",
  э: "e",
  ю: "ju",
  я: "ja",
};

export const fold = (s: string) =>
  latin(s.toLowerCase().replace(/[а-џ]/g, (c) => cyrillic[c] ?? c)).replaceAll(
    "dj",
    "d",
  );

export const slugOf = (s: string) => kebabCase(latin(s));
