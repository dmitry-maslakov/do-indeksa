import { notFound } from "next/navigation";
import { examByParams } from "@/features/catalog/exams";

export const examAt = (params: Parameters<typeof examByParams>[0]) =>
  examByParams(params) ?? notFound();
