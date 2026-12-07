import { execFileSync } from "node:child_process";
import path from "node:path";
import bcrypt from "bcryptjs";
import { createPrismaClient } from "@freshcast/db";
import { onboarded } from "../src/test/msw/fixtures/onboarded";
import { startApiStub } from "./api-stub";
import { E2E_API_PORT, E2E_DATABASE_URL, E2E_OWNER, E2E_TIMEZONE } from "./env";

// Migrates the throwaway database, seeds the one owner the journeys log in
// as, and starts the API stub. Server Components read the session and the
// seeded owner from the database, and the Business from the API stub; the
// browser's /api calls go to the MSW handlers. The business name and type
// come from the `onboarded` fixture to keep all three in step. The returned
// function stops the stub after the run.
export default async function globalSetup() {
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    cwd: path.resolve(import.meta.dirname, "../../../packages/db"),
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
    stdio: "inherit",
  });

  const prisma = createPrismaClient(E2E_DATABASE_URL);
  try {
    const passwordHash = await bcrypt.hash(E2E_OWNER.password, 10);
    const business = {
      name: onboarded.business.name,
      type: onboarded.business.type,
      timezone: E2E_TIMEZONE,
      onboarded: true,
    };
    await prisma.user.upsert({
      where: { email: E2E_OWNER.email },
      update: { name: E2E_OWNER.name, passwordHash, business: { update: business } },
      create: {
        email: E2E_OWNER.email,
        name: E2E_OWNER.name,
        passwordHash,
        emailVerified: new Date(),
        business: { create: business },
      },
    });
  } finally {
    await prisma.$disconnect();
  }

  return startApiStub(E2E_API_PORT);
}
