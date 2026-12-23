import { cn } from "cn";
import { contentLang } from "@/lib/site";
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
      lang={contentLang}
      className={cn("math-text", className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
