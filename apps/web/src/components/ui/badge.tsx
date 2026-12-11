import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2.5 py-0.5 text-label-md font-semibold uppercase tracking-wider whitespace-nowrap transition-all [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-button-surface-secondary text-button-text-secondary-on-action",
        secondary:
          "bg-surface-container-layer-3 text-text-headings border-border-primary",
        destructive:
          "bg-surface-error text-text-error border-border-error",
        outline:
          "border-border-primary text-text-headings",
        ghost:
          "hover:bg-surface-container-layer-3 hover:text-text-headings",
        link: "text-text-action underline-offset-4 hover:underline",
        success: "bg-surface-success text-text-success border-border-success",
        warning: "bg-surface-warning text-text-warning border-border-warning",
        inverse: "bg-surface-inverse text-text-on-action border-surface-inverse",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
