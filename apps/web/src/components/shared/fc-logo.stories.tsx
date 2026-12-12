import preview from "#.storybook/preview";
import { FCLogo } from "./fc-logo";

const meta = preview.meta({
  component: FCLogo,
});

export const Default = meta.story();

export const Large = meta.story({ args: { height: 44 } });

export const Reversed = meta.story({
  args: { variant: "reversed", height: 44 },
  decorators: [
    (Story) => (
      <div className="bg-surface-inverse p-6">
        <Story />
      </div>
    ),
  ],
});
