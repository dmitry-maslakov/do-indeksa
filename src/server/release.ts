import "server-only";
import { headers } from "next/headers";

export const isFromThisRelease = async () =>
  ((await headers()).get("x-deployment-id") || "") ===
  (process.env.NEXT_DEPLOYMENT_ID || "");
