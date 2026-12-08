export interface ExamSource {
  faculty: string;
  year: number;
  position: number;
}

export function examSource(source: string): ExamSource | null {
  const [, faculty, year, position] =
    /^(\S+) prijemni (\d{4}), zadatak (\d+)/i.exec(source) ?? [];
  return faculty
    ? { faculty, year: Number(year), position: Number(position) }
    : null;
}
