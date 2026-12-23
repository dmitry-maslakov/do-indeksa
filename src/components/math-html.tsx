import { cn } from "cn";
import { preloadFonts } from "./math-fonts";

interface MathHtmlProps {
  html: string;
  className?: string;
  as?: "div" | "span";
  "aria-hidden"?: boolean;
}

export function MathHtml({
  html,
  className,
  as: Tag = "div",
  ...aria
}: MathHtmlProps) {
  if (html.includes('class="katex')) preloadFonts();
  return (
    <Tag
      {...aria}
      className={cn("math-text", className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
