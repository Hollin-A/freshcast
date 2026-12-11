"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// Figma's Action Buttons: Type is the variant, Size the size. Figma's
// "Dissabled" type is the disabled state of every variant here.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-round border border-transparent font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:pointer-events-none disabled:border-transparent disabled:bg-surface-disabled disabled:text-text-on-disabled [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-button-surface-primary text-button-text-primary-on-action hover:bg-button-surface-primary-hover active:bg-button-surface-primary-pressed",
        secondary:
          "bg-button-surface-secondary text-button-text-secondary-on-action hover:bg-button-surface-secondary-hover active:bg-button-surface-secondary-pressed",
        outline:
          "border-border-primary bg-button-surface-outline text-button-text-normal-on-action hover:bg-button-surface-outline-hover active:bg-button-surface-outline-pressed",
        gray: "bg-button-surface-gray text-button-text-normal-on-action hover:bg-button-surface-gray-hover active:bg-button-surface-gray-pressed",
        none: "text-button-text-normal-on-action hover:bg-button-surface-none-hover active:bg-button-surface-none-pressed",
        destructive:
          "bg-button-surface-destructive text-text-on-action hover:bg-button-surface-destructive-hover active:bg-button-surface-destructive-pressed",
      },
      size: {
        lg: "h-14 gap-2 px-6 text-button-lg [&_svg:not([class*='size-'])]:size-6",
        md: "h-11 gap-2 px-5 text-button-md [&_svg:not([class*='size-'])]:size-6",
        sm: "h-10 gap-2 px-4 text-button-md [&_svg:not([class*='size-'])]:size-5",
        xs: "h-8 gap-1 px-3 text-button-md [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
)

function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
