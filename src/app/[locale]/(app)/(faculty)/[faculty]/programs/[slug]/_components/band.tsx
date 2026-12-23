import { cn } from "cn";
import type { ReactNode } from "react";

export const wideBand = "lg:mx-[calc(50%-(--spacing(100)))]";

interface BandProps {
  id: string;
  title: string;
  meta?: ReactNode;
  wide?: boolean;
  className?: string;
  children: ReactNode;
}

export function Band({
  id,
  title,
  meta,
  wide,
  className,
  children,
}: BandProps) {
  return (
    <section id={id} aria-labelledby={`h-${id}`} className="mt-12 lg:mt-16">
      <h2
        id={`h-${id}`}
        className="text-balance font-semibold text-lg lg:text-[22px] lg:leading-7.5"
      >
        {title}
      </h2>
      {meta && (
        <div className="mt-1 text-[13px] text-muted-foreground">{meta}</div>
      )}
      <div className={cn("mt-4 min-w-0", wide && wideBand, className)}>
        {children}
      </div>
    </section>
  );
}
