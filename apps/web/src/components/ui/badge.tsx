import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap transition-all [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-button-surface-primary/10 text-primary-strong border-border-secondary/25",
        secondary:
          "bg-surface-container-layer-3 text-soft-foreground border-border-primary",
        destructive:
          "bg-button-surface-destructive/10 text-text-error border-border-error/25",
        outline:
          "border-border-primary text-text-headings",
        ghost:
          "hover:bg-surface-container-layer-3 hover:text-soft-foreground",
        link: "text-text-action underline-offset-4 hover:underline",
        success: "bg-surface-success/10 text-success-foreground border-border-success/25",
        warning: "bg-surface-warning/12 text-warning-foreground border-border-warning/30",
        inverse: "bg-surface-inverse text-inverse-foreground border-surface-inverse",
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
