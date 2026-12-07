import preview from "#.storybook/preview";
import { SectionLabel } from "./section-label";

const meta = preview.meta({
  component: SectionLabel,
  args: { children: "Top this week" },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story();

export const Highlight = meta.story({
  args: { tone: "highlight", children: "Prep for tomorrow" },
  decorators: [
    (Story) => (
      <div className="rounded-2xl bg-inverse p-5">
        <Story />
      </div>
    ),
  ],
});

export const Success = meta.story({ args: { tone: "success", children: "Once saved" } });

export const WithTrailing = meta.story({
  args: {
    children: "Parsed items",
    trailing: <span className="text-[13px] font-semibold text-primary">3 items</span>,
  },
});
