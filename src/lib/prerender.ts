export interface ExamStaticParams {
  params: { locale: string; faculty: string; exam: string };
}

export const prerendered = <T>(own: T[], all: T[]) =>
  own.length > 0 ? own : all.slice(0, 1);
