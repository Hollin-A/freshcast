import { expect, fn } from "storybook/test";
import { IconBell } from "@tabler/icons-react";
import preview from "#.storybook/preview";
import { IconButton } from "./icon-button";

const variants = ["primary", "secondary", "outline", "gray", "none", "destructive"] as const;
const sizes = ["xs", "sm", "md", "lg"] as const;

const meta = preview.meta({
  component: IconButton,
  args: { "aria-label": "Notifications", children: <IconBell aria-hidden />, onClick: fn() },
  argTypes: {
    variant: { control: "select", options: variants },
    size: { control: "select", options: sizes },
  },
});

export const Default = meta.story({
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Notifications" }));
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
});

export const Variants = meta.story({
  render: (args) => (
    <div className="flex flex-wrap items-center gap-2">
      {variants.map((variant) => (
        <IconButton key={variant} {...args} variant={variant} aria-label={`Notifications, ${variant}`} />
      ))}
    </div>
  ),
});

export const Sizes = meta.story({
  render: (args) => (
    <div className="flex items-center gap-2">
      {sizes.map((size) => (
        <IconButton key={size} {...args} variant="gray" size={size} aria-label={`Notifications, ${size}`} />
      ))}
    </div>
  ),
});

export const Disabled = meta.story({
  args: { disabled: true, variant: "primary" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Notifications" })).toBeDisabled();
  },
});
