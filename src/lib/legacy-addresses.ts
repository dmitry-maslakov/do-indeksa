const legacyTopics = {
  "kompleksni-brojevi": "complex-numbers",
  "kvadratna-jednacina": "quadratic-equations",
  logaritmi: "logarithms",
  eksponencijalne: "exponential-equations",
  trigonometrija: "trigonometry",
  "vektori-analitika": "vectors-analytic-geometry",
  planimetrija: "plane-geometry",
  stereometrija: "solid-geometry",
  "analiza-funkcije": "functions-integrals",
  kombinatorika: "combinatorics",
};

export const legacyExam = "/ftn/p1";

interface LegacyPage {
  source: string;
  has?: { type: "query"; key: string; value: string }[];
  destination: string;
}

export const legacyPages = (): LegacyPage[] => [
  {
    source: "/bank",
    has: [{ type: "query", key: "topic", value: "(?<topic>[^&]+)" }],
    destination: `${legacyExam}/bank/topic/:topic`,
  },
  ...["/bank", "/variants", "/theory", "/review"].map(
    (section): LegacyPage => ({
      source: `${section}/:path*`,
      destination: `${legacyExam}${section}/:path*`,
    }),
  ),
  { source: "/stats", destination: `${legacyExam}/stats` },
  { source: "/v/:code", destination: `${legacyExam}/v/:code` },
  { source: "/tasks/:topic/:id", destination: `${legacyExam}/bank/:id` },
  ...Object.entries(legacyTopics).map(
    ([slug, topic]): LegacyPage => ({
      source: "/tasks",
      has: [{ type: "query", key: "topic", value: slug }],
      destination: `${legacyExam}/bank/topic/${topic}`,
    }),
  ),
  { source: "/(tasks|training)/:path*", destination: `${legacyExam}/bank` },
  {
    source: "/exams/:exam(ftn-p1)",
    destination: `${legacyExam}/about`,
  },
  { source: "/(exams|calculator)", destination: "/ftn" },
  { source: "/faculties/ftn", destination: "/ftn" },
  {
    source: "/(diagnostic|simulation)/:path*",
    destination: `${legacyExam}/variants`,
  },
  {
    source: "/history/:path*",
    destination: `${legacyExam}/variants?tab=history`,
  },
  { source: "/cabinet", destination: `${legacyExam}/stats` },
  { source: "/prep", destination: legacyExam },
  { source: "/launch", destination: "/" },
];
