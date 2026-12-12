import { describe, expect, it } from "vitest";
import { acceptedLocale } from "./accepted-locale";

describe("acceptedLocale", () => {
  it.each([
    [null, "sr-Latn"],
    ["", "sr-Latn"],
    ["*", "sr-Latn"],
    ["de-DE,de;q=0.9", "sr-Latn"],
    ["sr", "sr-Latn"],
    ["sr-RS", "sr-Latn"],
    ["sr-Cyrl-RS,sr;q=0.9", "sr-Latn"],
    ["sr-Latn", "sr-Latn"],
    ["hr-HR,hr;q=0.9,en-US;q=0.8,en;q=0.7", "sr-Latn"],
    ["bs,en;q=0.5", "sr-Latn"],
    ["ru-RU,ru;q=0.9,en-US;q=0.8", "ru"],
    ["RU", "ru"],
    ["en-US,en;q=0.9", "en"],
    ["de-DE,de;q=0.9,en;q=0.8,ru;q=0.7", "en"],
    ["en;q=0.5, ru;q=0.8", "ru"],
    ["en;q=0, ru;q=0.1", "ru"],
    ["en;q=bad, ru", "ru"],
  ])("takes %j as %s", (header, locale) => {
    expect(acceptedLocale(header)).toBe(locale);
  });
});
