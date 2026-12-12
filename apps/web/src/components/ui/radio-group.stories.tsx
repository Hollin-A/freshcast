import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { Radio, RadioGroup } from "./radio-group";

const units = ["Pieces", "Kilograms", "Litres"];

const meta = preview.meta({
  component: RadioGroup,
  render: (args) => (
    <div>
      <p id="unit-label" className="text-body-md font-medium text-text-headings">
        Default unit
      </p>
      <RadioGroup aria-labelledby="unit-label" defaultValue="Pieces" {...args}>
        {units.map((unit) => (
          <label key={unit} className="flex items-center gap-1 text-body-md text-text-headings">
            <Radio value={unit} />
            {unit}
          </label>
        ))}
      </RadioGroup>
    </div>
  ),
});

export const Default = meta.story({
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("radio", { name: "Pieces" })).toBeChecked();
    await userEvent.click(canvas.getByText("Litres"));
    await expect(canvas.getByRole("radio", { name: "Litres" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Pieces" })).not.toBeChecked();
  },
});

export const Disabled = meta.story({ args: { disabled: true } });
