interface RankedPlace {
  difficulty: number[];
}

export type Place = { topic: string } | RankedPlace;

export const topicsOf = (places: Place[]) =>
  places.flatMap((p) => ("topic" in p ? [p.topic] : []));

export const rankedOf = <P extends Place>(places: P[]) =>
  places.filter((p): p is Extract<P, RankedPlace> => "difficulty" in p);
