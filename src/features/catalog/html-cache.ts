import "server-only";
import { LRUCache } from "lru-cache";

const globalForHtml = globalThis as unknown as {
  htmlCache?: LRUCache<string, string>;
};

globalForHtml.htmlCache ??= new LRUCache({
  maxSize: 16 * 1024 * 1024,
  sizeCalculation: (html, key) => 2 * (html.length + key.length),
});

export const { htmlCache } = globalForHtml;
