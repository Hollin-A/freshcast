import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-xl border border-border-primary bg-surface-container-layer-1 px-4 py-2 text-base text-text-headings transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-text-headings placeholder:text-text-labels focus-visible:border-border-secondary focus-visible:ring-3 focus-visible:ring-border-secondary/12 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-container-layer-3/50 disabled:opacity-50 aria-invalid:border-border-error aria-invalid:ring-3 aria-invalid:ring-border-error/20 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Input }
