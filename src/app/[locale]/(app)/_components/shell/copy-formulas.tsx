"use client";

import { useEffect } from "react";

const formulaAt = (node: Node) =>
  (node instanceof Element ? node : node.parentElement)?.closest(".katex");

function selectedContent(selection: Selection) {
  const range = selection.getRangeAt(0).cloneRange();
  const first = formulaAt(range.startContainer);
  const last = formulaAt(range.endContainer);
  if (first) range.setStartBefore(first);
  if (last) {
    const selectedPart = range.cloneRange();
    selectedPart.setStartBefore(last);
    if (selectedPart.toString()) range.setEndAfter(last);
    else range.setEndBefore(last);
  }
  const content = document.createElement("div");
  content.append(range.cloneContents());
  for (const node of content.querySelectorAll("[hidden], script, template"))
    node.remove();
  return content;
}

function textOf(content: HTMLElement) {
  for (const field of content.querySelectorAll("math-field")) field.remove();
  for (const math of content.querySelectorAll<HTMLElement>("[data-tex]"))
    math.closest(".katex")?.replaceWith(`$${math.dataset.tex}$`);
  content.className = "sr-only";
  document.body.append(content);
  const text = content.innerText;
  content.remove();
  return text;
}

function copyFormulas(event: ClipboardEvent) {
  const selection = getSelection();
  if (event.defaultPrevented || !event.clipboardData) return;
  if (!selection || selection.isCollapsed) return;
  const { target } = event;
  if (
    target instanceof Element &&
    target.closest("input, textarea, math-field")
  )
    return;
  const content = selectedContent(selection);
  if (!content.querySelector("[data-tex]")) return;
  event.preventDefault();
  event.clipboardData.setData("text/html", content.innerHTML);
  event.clipboardData.setData("text/plain", textOf(content));
}

export function CopyFormulas() {
  useEffect(() => {
    document.addEventListener("copy", copyFormulas);
    return () => document.removeEventListener("copy", copyFormulas);
  }, []);
  return null;
}
