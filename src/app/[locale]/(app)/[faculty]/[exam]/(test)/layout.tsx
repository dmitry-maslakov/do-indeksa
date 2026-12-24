import { Shell } from "@/app/[locale]/(app)/_components/shell/shell";
import { examAt } from "../_components/exam-at";

export default async function TestLayout({
  children,
  params,
}: LayoutProps<"/[locale]/[faculty]/[exam]">) {
  return (
    <Shell mode="test" exam={examAt(await params)}>
      {children}
    </Shell>
  );
}
