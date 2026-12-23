import { getTranslations } from "next-intl/server";
import { Figure, type PairCellProps } from "@/features/admission/figure";

const columns = ["budget", "self"] as const;

export async function PairHeads({ className }: { className: string }) {
  const t = await getTranslations("Program");
  return columns.map((column) => (
    <th key={column} scope="col" className={className}>
      {t(column)}
    </th>
  ));
}

export const PairFigures = ({ pair, className, ...figure }: PairCellProps) =>
  columns.map((column) => (
    <td key={column} className={className}>
      <Figure {...figure} value={pair?.[column]} missing={pair?.missing} />
    </td>
  ));
