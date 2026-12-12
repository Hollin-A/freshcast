"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { IconCheck } from "@tabler/icons-react"

import { cn } from "@/lib/utils"

// Figma's Checkboxes: a 20px box in a 40px round state layer that tints on
// hover. Wrap it in a <label> with its text, or give it an aria-label.
function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "group/checkbox inline-flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:not-data-disabled:bg-surface-container-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus data-disabled:cursor-not-allowed",
        className
      )}
      {...props}
    >
      <span className="flex size-5 items-center justify-center rounded-xs border-2 border-border-control group-data-checked/checkbox:border-transparent group-data-checked/checkbox:bg-button-surface-primary group-data-disabled/checkbox:border-icon-empty group-data-disabled/checkbox:group-data-checked/checkbox:bg-icon-empty">
        <CheckboxPrimitive.Indicator className="flex text-text-on-action data-unchecked:hidden">
          <IconCheck aria-hidden className="size-5" stroke={1.5} />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
