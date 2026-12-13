import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessResponse } from "@freshcast/shared";
import { loadAppLayout } from "../loaders/app-layout";
import { loadChatPage } from "../loaders/chat";
import { loadDashboardPage } from "../loaders/dashboard";
import { loadOnboardingPage } from "../loaders/onboarding";
import { loadProductsPage } from "../loaders/products";
import { loadSalesPage } from "../loaders/sales";
import { loadSalesHistoryPage } from "../loaders/sales-history";
import { loadSettingsPage } from "../loaders/settings";

type User = { id: string; name?: string | null; email?: string | null };

const state = vi.hoisted(() => ({
  user: null as User | null,
  business: null as BusinessResponse | null,
  emailVerified: null as Date | null,
}));

vi.mock("@/lib/auth", () => ({
  auth: async () => (state.user ? { user: state.user } : null),
}));
vi.mock("@/lib/server-api", () => ({
  getMyBusiness: async () => state.business,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: async () => ({ emailVerified: state.emailVerified }) } },
}));
// Next.js's redirect() throws to stop rendering; mirror that.
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
class Redirect extends Error {
  constructor(readonly to: string) {
    super(`redirect ${to}`);
  }
}

const business: BusinessResponse = {
  id: "biz_1",
  name: "Hilltop",
  type: "BUTCHER",
  locale: "en",
  timezone: "Australia/Melbourne",
  region: "AU-VIC",
} as BusinessResponse;

beforeEach(() => {
  state.user = { id: "user_1", name: "sam", email: "sam@example.com" };
  state.business = business;
  state.emailVerified = null;
});

const guardedPages = {
  chat: loadChatPage,
  dashboard: loadDashboardPage,
  products: loadProductsPage,
  sales: loadSalesPage,
  "sales history": loadSalesHistoryPage,
  settings: loadSettingsPage,
};

describe.each(Object.entries(guardedPages))("the %s page loader", (_, load) => {
  it("redirects a signed-out Vendor to /login", async () => {
    state.user = null;
    await expect(load()).rejects.toMatchObject({ to: "/login" });
  });

  it("redirects a Vendor without a Business to /onboarding", async () => {
    state.business = null;
    await expect(load()).rejects.toMatchObject({ to: "/onboarding" });
  });
});

describe("page loader props", () => {
  it("chat gets the Business name", async () => {
    await expect(loadChatPage()).resolves.toEqual({ businessName: "Hilltop" });
  });

  it("dashboard gets the Vendor's name and initial and the Business name", async () => {
    await expect(loadDashboardPage()).resolves.toEqual({
      vendorName: "sam",
      vendorInitial: "S",
      businessName: "Hilltop",
    });
  });

  it("dashboard falls back when the Vendor has no name", async () => {
    state.user = { id: "user_1", name: null };
    await expect(loadDashboardPage()).resolves.toMatchObject({ vendorName: "there", vendorInitial: "U" });
  });

  it("sales gets the Business type", async () => {
    await expect(loadSalesPage()).resolves.toEqual({ businessType: "BUTCHER" });
  });

  it("settings gets the Vendor, their email verification and the Business", async () => {
    state.emailVerified = new Date();
    await expect(loadSettingsPage()).resolves.toEqual({
      userName: "sam",
      userEmail: "sam@example.com",
      emailVerified: true,
      businessName: "Hilltop",
      businessType: "BUTCHER",
      timezone: "Australia/Melbourne",
      region: "AU-VIC",
    });
  });

  it("settings reports an unverified email", async () => {
    await expect(loadSettingsPage()).resolves.toMatchObject({ emailVerified: false });
  });
});

describe("the onboarding page loader", () => {
  it("redirects a signed-out Vendor to /login", async () => {
    state.user = null;
    await expect(loadOnboardingPage()).rejects.toMatchObject({ to: "/login" });
  });

  it("redirects a Vendor who has a Business to /dashboard", async () => {
    await expect(loadOnboardingPage()).rejects.toMatchObject({ to: "/dashboard" });
  });

  it("lets a Vendor without a Business onboard", async () => {
    state.business = null;
    await expect(loadOnboardingPage()).resolves.toBeUndefined();
  });
});

describe("the (app) layout loader", () => {
  it("redirects a signed-out Vendor to /login", async () => {
    state.user = null;
    await expect(loadAppLayout()).rejects.toMatchObject({ to: "/login" });
  });

  it("shows Chat with the Business name", async () => {
    await expect(loadAppLayout()).resolves.toEqual({ chatBusinessName: "Hilltop" });
  });

  it("hides Chat, without redirecting, for a Vendor without a Business", async () => {
    state.business = null;
    await expect(loadAppLayout()).resolves.toEqual({ chatBusinessName: null });
  });
});
