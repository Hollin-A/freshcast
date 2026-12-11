"use client"

import { Radio as RadioPrimitive } from "@base-ui/react/radio"
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group"

import { cn } from "@/lib/utils"

// Figma's Radio buttons: a 20px ring in a 40px round state layer that tints
// on hover. Label the group (aria-labelledby) and wrap each Radio in a
// <label> with its text.
function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      className={cn("flex flex-col gap-1", className)}
      {...props}
    />
  )
}

function Radio({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot="radio"
      className={cn(
        "group/radio inline-flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:not-data-disabled:bg-surface-container-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus data-disabled:cursor-not-allowed",
        className
      )}
      {...props}
    >
      <span className="flex size-5 items-center justify-center rounded-full border-2 border-border-control group-data-checked/radio:border-border-secondary group-data-disabled/radio:border-icon-empty">
        <RadioPrimitive.Indicator className="size-2.5 rounded-full bg-button-surface-primary group-data-disabled/radio:bg-icon-empty data-unchecked:hidden" />
      </span>
    </RadioPrimitive.Root>
  )
}

export { RadioGroup, Radio }
