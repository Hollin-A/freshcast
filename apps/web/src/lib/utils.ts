import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// The Brand's type and radius scales (packages/brand/brand.css). Without them
// tailwind-merge reads `text-body-md` as a colour and drops it next to
// `text-text-headings`, and doesn't know `rounded-xxs` or `rounded-round`.
export const typeScale = [
  "display-lg", "display-md", "display-sm",
  "title-lg", "title-md", "title-sm",
  "body-lg", "body-md", "body-sm",
  "label-md",
  "button-lg", "button-md", "button-sm",
]

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: typeScale,
      radius: ["xxs", "round"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
