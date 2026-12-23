import "server-only";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { returnServerError } from "next-safe-action";

export const isFromThisRelease = async () =>
  ((await headers()).get("x-deployment-id") || "") ===
  (process.env.NEXT_DEPLOYMENT_ID || "");

export async function requireThisRelease() {
  if (!(await isFromThisRelease())) returnServerError("outdated");
}

export async function refreshPage() {
  if (await isFromThisRelease()) refresh();
}
