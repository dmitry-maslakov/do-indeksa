import { Shell } from "@/app/[locale]/(app)/_components/shell/shell";
import { examAt } from "../_components/exam-at";

export default async function ExamLayout({
  children,
  params,
}: LayoutProps<"/[locale]/[faculty]/[exam]">) {
  return (
    <Shell mode="exam" exam={examAt(await params)}>
      {children}
    </Shell>
  );
}
