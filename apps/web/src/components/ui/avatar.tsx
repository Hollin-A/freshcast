import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar"

import { cn } from "@/lib/utils"

type AvatarProps = Omit<AvatarPrimitive.Root.Props, "children"> & {
  // The person or Business the avatar stands for. Its first letter is shown,
  // and the whole name is the accessible name.
  name: string
}

// Figma's Generic avatar, Monogram style: the first letter of a name in a
// 40px tinted circle.
function Avatar({ name, className, ...props }: AvatarProps) {
  const letter = name.trim().charAt(0).toLocaleUpperCase()
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      role="img"
      aria-label={name}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-container-secondary text-body-lg font-medium text-text-action select-none",
        className
      )}
      {...props}
    >
      <AvatarPrimitive.Fallback aria-hidden>{letter}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  )
}

export { Avatar }
