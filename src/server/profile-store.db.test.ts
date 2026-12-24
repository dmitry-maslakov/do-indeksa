import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { seedProfile, seedUser } from "@/db/seed.fixture";
import { ensureProfileOf, profileIdsOf, tokenHashOf } from "./profile-store";

it("creates one profile for an account signing in twice at once", async () => {
  const userId = await seedUser();
  const ensured = await Promise.all([
    ensureProfileOf(userId, randomUUID()),
    ensureProfileOf(userId),
  ]);
  const [id] = await profileIdsOf(userId);
  expect(id).toBeDefined();
  expect(ensured.map((profile) => profile.id)).toEqual([id, id]);
  expect(ensured.filter(({ created }) => created === "account")).toHaveLength(
    1,
  );
});

it("leaves the guest profile for the account to take over", async () => {
  const userId = await seedUser();
  const token = randomUUID();
  const id = await seedProfile({ tokenHash: tokenHashOf(token) });
  expect(await ensureProfileOf(userId, token)).toEqual({ id });
  expect(await profileIdsOf(userId)).toEqual([]);
});
