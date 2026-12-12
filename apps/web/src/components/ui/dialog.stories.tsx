import { expect, screen, waitFor } from "storybook/test";
import { IconCheck } from "@tabler/icons-react";
import preview from "#.storybook/preview";
import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";

const meta = preview.meta({
  component: Dialog,
  args: { defaultOpen: true },
});

export const Default = meta.story({
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger render={<Button />}>Delete entry</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this entry?</DialogTitle>
          <DialogDescription>
            The sales in this entry come off your history and tomorrow&apos;s Forecast.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="gray" />}>Cancel</DialogClose>
          <DialogClose render={<Button variant="destructive" />}>Delete</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
  play: async ({ userEvent }) => {
    const dialog = await screen.findByRole("dialog", { name: "Delete this entry?" });
    await expect(dialog).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  },
});

export const WithIcon = meta.story({
  render: (args) => (
    <Dialog {...args}>
      <DialogContent>
        <DialogHeader icon={<IconCheck />}>
          <DialogTitle>Sales saved</DialogTitle>
          <DialogDescription>Tomorrow&apos;s Forecast now includes today&apos;s sales.</DialogDescription>
        </DialogHeader>
        <DialogFooter className="*:flex-1">
          <DialogClose render={<Button variant="gray" />}>Log more</DialogClose>
          <DialogClose render={<Button />}>Done</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
});
