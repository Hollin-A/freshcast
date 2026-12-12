import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { Avatar } from "./avatar";

const meta = preview.meta({
  component: Avatar,
  args: { name: "Amara's Bakery" },
});

export const Default = meta.story({
  play: async ({ canvas }) => {
    const avatar = canvas.getByRole("img", { name: "Amara's Bakery" });
    await expect(avatar).toHaveTextContent("A");
  },
});

export const LowercaseName = meta.story({ args: { name: "  sunrise café" } });
