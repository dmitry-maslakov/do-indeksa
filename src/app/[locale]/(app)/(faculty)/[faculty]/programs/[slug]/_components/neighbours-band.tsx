import { cn } from "cn";
import { getLocale, getTranslations } from "next-intl/server";
import { neighbours, type Program } from "@/features/admission/programs";
import { examWords } from "@/features/catalog/exam-words";
import { Link } from "@/i18n/navigation";
import { intentOf } from "@/lib/analytics-browser";
import { Band, wideBand } from "./band";
import { NeighbourLinks } from "./neighbour-links";

const row = "flex min-h-13 items-center py-3.5 text-[15px]";

export async function NeighboursBand({ program }: { program: Program }) {
  const list = neighbours(program);
  if (list.length === 0) return null;
  const similar = program.similar.map((s) => s.program);
  if (list.every(({ slug }) => similar.includes(slug)))
    return (
      <NeighbourLinks program={program} className={cn("mt-6", wideBand)} />
    );
  const t = await getTranslations("Program");
  const words = await examWords(program.exam, await getLocale());

  return (
    <Band name="neighbours" title={t("neighboursTitle", words)}>
      <ul className="border-t [&>li]:border-b">
        {list.map((neighbour, i) => (
          <li key={neighbour.slug}>
            {neighbour.linked ? (
              <Link
                href={`/${neighbour.faculty}/programs/${neighbour.slug}`}
                data-intent={intentOf({ via: "program_neighbours", rank: i })}
                className={cn(
                  row,
                  "text-data underline-offset-3 hover:underline",
                )}
              >
                {neighbour.name}
              </Link>
            ) : (
              <span className={row}>{neighbour.name}</span>
            )}
          </li>
        ))}
      </ul>
      <NeighbourLinks program={program} className="mt-4" />
    </Band>
  );
}
