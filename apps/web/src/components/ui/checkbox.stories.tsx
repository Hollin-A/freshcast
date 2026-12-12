import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { Checkbox } from "./checkbox";

const meta = preview.meta({
  component: Checkbox,
  args: { "aria-label": "Include weekends" },
});

export const Default = meta.story({
  play: async ({ canvas, userEvent }) => {
    const checkbox = canvas.getByRole("checkbox", { name: "Include weekends" });
    await expect(checkbox).not.toBeChecked();
    await userEvent.click(checkbox);
    await expect(checkbox).toBeChecked();
  },
});

export const Checked = meta.story({ args: { defaultChecked: true } });

export const Disabled = meta.story({
  render: () => (
    <div className="flex gap-2">
      <Checkbox aria-label="Disabled" disabled />
      <Checkbox aria-label="Disabled and checked" disabled defaultChecked />
    </div>
  ),
});

export const WithLabel = meta.story({
  render: () => (
    <label className="flex items-center gap-1 text-body-md text-text-headings">
      <Checkbox defaultChecked />
      Include weekends
    </label>
  ),
  play: async ({ canvas, userEvent }) => {
    const checkbox = canvas.getByRole("checkbox", { name: "Include weekends" });
    await userEvent.click(canvas.getByText("Include weekends"));
    await expect(checkbox).not.toBeChecked();
  },
});
