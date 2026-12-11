import { useState, type ReactNode } from "react";
import { definePreview } from "@storybook/nextjs-vite";
import addonA11y from "@storybook/addon-a11y";
import addonThemes, { withThemeByDataAttribute } from "@storybook/addon-themes";
import addonMsw from "msw-storybook-addon";
import { SessionProvider } from "next-auth/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fontVariables } from "@/app/fonts";
import messages from "@/messages/en.json";
import { createHandlers } from "@/test/msw/handlers";
import { session } from "@/test/msw/fixtures/session";
import "@/app/globals.css";

// Mirrors components/providers.tsx. SessionProvider starts from the fixture
// session, and the MSW handlers answer its refetches.
function StoryProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      }),
  );
  return (
    <SessionProvider session={session}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    </SessionProvider>
  );
}

// Portalled content (Sheet, Select) renders into <body>, so the font
// variables go on <html> as in the root layout.
document.documentElement.classList.add(...fontVariables.split(" "), "antialiased");

export default definePreview({
  addons: [addonA11y(), addonThemes(), addonMsw()],

  parameters: {
    nextjs: { appDirectory: true },
    // Any accessibility violation fails the run, in both Appearances
    // (ADR-024 §4). An exception is for one story or one rule only, with a
    // comment linking an open issue.
    a11y: { test: "error" },
  },

  // Every story gets the Legacy API mocks; a story can override endpoints in
  // its own beforeEach with msw.use(...).
  beforeEach({ msw }) {
    msw.use(...createHandlers());
  },

  decorators: [
    // Sets <html data-appearance="light|dark">, the attribute the App sets
    // for the Appearance (ADR-024).
    withThemeByDataAttribute({
      themes: { light: "light", dark: "dark" },
      defaultTheme: "light",
      attributeName: "data-appearance",
    }),
    (Story) => (
      <StoryProviders>
        <Story />
      </StoryProviders>
    ),
  ],
});
