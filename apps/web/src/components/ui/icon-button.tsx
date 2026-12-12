"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { buttonVariants } from "./button"

// Figma's Action-Icon button: the same types as Button, in a circle with a
// single Tabler icon. Pass the icon as children.
const iconButtonSizes = cva("px-0 gap-0", {
  variants: {
    size: {
      lg: "size-14 [&_svg:not([class*='size-'])]:size-6",
      md: "size-12 [&_svg:not([class*='size-'])]:size-6",
      sm: "size-10 [&_svg:not([class*='size-'])]:size-5",
      xs: "size-8 [&_svg:not([class*='size-'])]:size-5",
    },
  },
  defaultVariants: { size: "md" },
})

type IconButtonProps = Omit<ButtonPrimitive.Props, "aria-label"> &
  Pick<VariantProps<typeof buttonVariants>, "variant"> &
  VariantProps<typeof iconButtonSizes> & {
    // An icon has no text, so the name is required
    "aria-label": string
  }

function IconButton({ className, variant = "none", size = "md", ...props }: IconButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="icon-button"
      className={cn(buttonVariants({ variant }), iconButtonSizes({ size }), className)}
      {...props}
    />
  )
}

export { IconButton }
