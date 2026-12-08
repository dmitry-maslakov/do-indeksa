export interface ExamContent {
  topic: string;
  exams?: string[];
}

interface ExamScope {
  id: string;
  topics?: string[];
}

export const servesExam = (
  examId: string,
  { exams }: Pick<ExamContent, "exams">,
) => exams?.includes(examId) ?? true;

export const isOwn = ({ id, topics }: ExamScope, content: ExamContent) =>
  (topics?.includes(content.topic) ?? true) && servesExam(id, content);
