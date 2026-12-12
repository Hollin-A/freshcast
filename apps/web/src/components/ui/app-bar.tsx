import * as React from "react"

import { cn } from "@/lib/utils"

type AppBarProps = Omit<React.ComponentProps<"header">, "title"> & {
  title: React.ReactNode
  supportingText?: React.ReactNode
  // Usually an IconButton (back, menu) or the logo
  leading?: React.ReactNode
  // Usually IconButtons and an Avatar
  trailing?: React.ReactNode
  // "small" is Figma's Single line bar. "large" is its Double line bar, with
  // the title under the leading and trailing row. "center" is App bar-Home.
  variant?: "small" | "large" | "center"
}

// Figma's App bar: the top bar of a screen, with its title and actions.
function AppBar({
  title,
  supportingText,
  leading,
  trailing,
  variant = "small",
  className,
  ...props
}: AppBarProps) {
  const text = (
    <div
      className={cn(
        "flex min-w-0 flex-col",
        variant === "center" && "items-center text-center",
        variant === "large" ? "gap-1 px-4" : "flex-1"
      )}
    >
      <h1
        className={cn(
          "truncate text-text-headings",
          variant === "large" && "text-title-lg font-semibold",
          variant === "small" && "text-title-md font-semibold",
          variant === "center" && "text-body-lg font-medium"
        )}
      >
        {title}
      </h1>
      {supportingText && <p className="truncate text-body-sm text-text-body">{supportingText}</p>}
    </div>
  )

  const trailingSlot = (
    <div className="flex h-12 shrink-0 items-center justify-end gap-2">{trailing}</div>
  )

  if (variant === "large") {
    return (
      <header data-slot="app-bar" className={cn("flex flex-col gap-2 pb-3", className)} {...props}>
        <div className="flex h-16 items-center justify-between px-1 py-2">
          <div className="flex shrink-0 items-center">{leading}</div>
          {trailingSlot}
        </div>
        {text}
      </header>
    )
  }

  return (
    <header
      data-slot="app-bar"
      className={cn(
        "flex h-16 items-center gap-2 px-4 py-2",
        variant === "center" &&
          "justify-between border-b border-border-separator bg-surface-container-layer-1",
        className
      )}
      {...props}
    >
      {leading && <div className="flex shrink-0 items-center">{leading}</div>}
      {text}
      {trailingSlot}
    </header>
  )
}

export { AppBar }
