import { expect, fn } from "storybook/test";
import { IconCircleCheck } from "@tabler/icons-react";
import preview from "#.storybook/preview";
import { Button } from "./button";

const variants = ["primary", "secondary", "outline", "gray", "none", "destructive"] as const;
const sizes = ["xs", "sm", "md", "lg"] as const;

const meta = preview.meta({
  component: Button,
  args: { children: "Save sales", onClick: fn() },
  argTypes: {
    variant: { control: "select", options: variants },
    size: { control: "select", options: sizes },
  },
});

export const Default = meta.story({
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save sales" }));
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
});

export const Variants = meta.story({
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {variants.map((variant) => (
        <Button key={variant} {...args} variant={variant}>
          {variant}
        </Button>
      ))}
    </div>
  ),
});

export const Sizes = meta.story({
  render: (args) => (
    <div className="flex items-center gap-2">
      {sizes.map((size) => (
        <Button key={size} {...args} size={size}>
          <IconCircleCheck aria-hidden />
          {size}
        </Button>
      ))}
    </div>
  ),
});

export const Disabled = meta.story({
  args: { disabled: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Save sales" })).toBeDisabled();
  },
});

// Tab to the button: focus is an outline with an offset (ADR-024 §5)
export const Focused = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "Save sales" })).toHaveFocus();
  },
});
