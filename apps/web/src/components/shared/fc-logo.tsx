import Image from "next/image";
import { cn } from "@/lib/utils";

// The lockup's aspect ratio in packages/brand/logo (1950.42 × 587.94).
const ASPECT = 1950.42 / 587.94;

interface FCLogoProps {
  /** Height in CSS pixels; the width follows the lockup's ratio. */
  height?: number;
  /**
   * "appearance" shows the green tile in light and the white tile in dark.
   * "reversed" is the white lockup for a green background, such as the
   * launch screen, in both Appearances.
   */
  variant?: "appearance" | "reversed";
  className?: string;
}

// The images are copies of packages/brand/logo, generated into public/brand
// with the App's icons (#100).
export function FCLogo({ height = 32, variant = "appearance", className }: FCLogoProps) {
  const width = Math.round(height * ASPECT);
  const image = (src: string, visibility?: string) => (
    <Image
      src={src}
      alt="Freshcast"
      width={width}
      height={height}
      unoptimized
      priority
      className={cn(visibility, className)}
    />
  );

  if (variant === "reversed") return image("/brand/lockup-reversed.svg");
  return (
    <>
      {image("/brand/lockup.svg", "dark:hidden")}
      {image("/brand/lockup-dark.svg", "hidden dark:block")}
    </>
  );
}
