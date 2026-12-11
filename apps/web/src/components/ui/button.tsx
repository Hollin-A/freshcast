"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:border-border-focus focus-visible:ring-3 focus-visible:ring-border-focus/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-border-error aria-invalid:ring-3 aria-invalid:ring-border-error/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-button-surface-primary text-text-on-action hover:bg-button-surface-primary-hover active:bg-button-surface-primary-pressed",
        outline:
          "border-border-primary bg-surface-container-layer-1 text-text-headings hover:bg-surface-container-layer-3",
        secondary:
          "bg-surface-container-layer-3 text-text-headings border-border-primary hover:bg-border-primary",
        ghost:
          "hover:bg-surface-container-layer-3 hover:text-text-headings",
        destructive:
          "bg-button-surface-destructive text-text-on-action hover:bg-button-surface-destructive-hover active:bg-button-surface-destructive-pressed focus-visible:ring-border-error/20",
        link: "text-text-action underline-offset-4 hover:underline",
        inverse: "bg-surface-inverse text-text-on-action hover:bg-surface-inverse-raised",
      },
      size: {
        default: "h-10 gap-2 px-4",
        xs: "h-7 gap-1 px-3 text-xs",
        sm: "h-8 gap-1.5 px-3 text-body-sm",
        lg: "h-12 gap-2 px-5 text-base",
        icon: "size-10",
        "icon-xs": "size-7",
        "icon-sm": "size-8",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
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
