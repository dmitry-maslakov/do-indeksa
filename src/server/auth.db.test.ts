import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { account } from "@/db/schema";
import { seedUser } from "@/db/seed.fixture";
import { auth } from "./auth";
import { db } from "./db";

const tokens = {
  accessToken: "access",
  refreshToken: "refresh",
  idToken: "id",
  accessTokenExpiresAt: new Date(),
  refreshTokenExpiresAt: new Date(),
};

it("stores no Google tokens when an account is created or updated", async () => {
  const { internalAdapter } = await auth.$context;
  const userId = await seedUser();
  const key = { providerId: "google", accountId: randomUUID() };
  const stored = async () =>
    (await db.select().from(account).where(eq(account.userId, userId)))[0];
  const kept = {
    ...key,
    scope: "openid",
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  };

  const { id } = await internalAdapter.createAccount({
    userId,
    ...key,
    scope: "openid",
    ...tokens,
  });
  expect(await stored()).toMatchObject(kept);

  await db.update(account).set(tokens).where(eq(account.id, id));
  await internalAdapter.updateAccount(id, { accessToken: "new" });
  expect(await stored()).toMatchObject(kept);
});
