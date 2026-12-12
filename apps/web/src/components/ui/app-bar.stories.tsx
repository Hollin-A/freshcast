import { expect } from "storybook/test";
import { IconArrowLeft, IconBell, IconMenu2 } from "@tabler/icons-react";
import preview from "#.storybook/preview";
import { AppBar } from "./app-bar";
import { Avatar } from "./avatar";
import { IconButton } from "./icon-button";

const meta = preview.meta({
  component: AppBar,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
  args: {
    title: "Sales history",
    supportingText: "Last 30 days",
    leading: (
      <IconButton aria-label="Back">
        <IconArrowLeft aria-hidden />
      </IconButton>
    ),
    trailing: (
      <IconButton aria-label="Notifications" size="sm">
        <IconBell aria-hidden />
      </IconButton>
    ),
  },
});

export const Small = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Sales history" })).toBeVisible();
  },
});

export const Large = meta.story({ args: { variant: "large" } });

export const Center = meta.story({
  args: {
    variant: "center",
    title: "Settings",
    supportingText: undefined,
    leading: (
      <IconButton aria-label="Menu">
        <IconMenu2 aria-hidden />
      </IconButton>
    ),
    trailing: (
      <>
        <IconButton aria-label="Notifications" size="sm">
          <IconBell aria-hidden />
        </IconButton>
        <Avatar name="Amara's Bakery" />
      </>
    ),
  },
});
