import { Shell } from "@/app/[locale]/(app)/_components/shell/shell";
import { examAt } from "../_components/exam-at";

export default async function ReadLayout({
  children,
  params,
}: LayoutProps<"/[locale]/[faculty]/[exam]">) {
  return (
    <Shell mode="read" exam={examAt(await params)}>
      {children}
    </Shell>
  );
}
