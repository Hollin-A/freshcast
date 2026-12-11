"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"

// Figma's Basic dialog: title and description, an optional hero icon, a
// divider, and up to two actions. Compose it as
// <Dialog><DialogTrigger/><DialogContent><DialogHeader icon>…</DialogHeader><DialogFooter>…</DialogFooter></DialogContent></Dialog>.

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogClose = DialogPrimitive.Close

function DialogContent({ className, children, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop
        data-slot="dialog-backdrop"
        className="fixed inset-0 min-h-dvh bg-surface-scrim transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-[-webkit-touch-callout:none]:absolute"
      />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 flex w-[calc(100vw-3rem)] max-w-78 -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg bg-surface-page outline-none transition-[scale,opacity] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

function DialogHeader({
  icon,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  // A hero icon centres the icon, title and description
  icon?: React.ReactNode
}) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2.5 px-6 pt-6", icon && "items-center text-center", className)}
      {...props}
    >
      {icon && (
        <span aria-hidden className="flex text-text-action [&_svg:not([class*='size-'])]:size-7">
          {icon}
        </span>
      )}
      <div className="flex w-full flex-col gap-4">{children}</div>
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-title-md font-medium text-text-headings", className)}
      {...props}
    />
  )
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-left text-body-md text-text-body", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "mt-4 flex items-center justify-end gap-2 border-t border-border-separator px-6 py-5",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
}
