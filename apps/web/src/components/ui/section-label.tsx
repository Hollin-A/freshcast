import { cn } from "@/lib/utils";

const tones = {
  muted: "text-muted-foreground",
  highlight: "text-highlight",
  success: "text-success-foreground",
} as const;

interface SectionLabelProps {
  children: React.ReactNode;
  /** `highlight` is for labels on inverse cards. */
  tone?: keyof typeof tones;
  /**
   * Content at the end of the label's row, styled by the caller. Passing it,
   * even as `null`, wraps the label in a baseline-aligned row; `className`
   * then applies to the row.
   */
  trailing?: React.ReactNode;
  className?: string;
}

/** The small uppercase label above a page title or at the top of a card. */
export function SectionLabel({ children, tone = "muted", trailing, className }: SectionLabelProps) {
  const hasRow = trailing !== undefined;
  const label = (
    <p
      className={cn(
        "text-[11px] font-bold uppercase tracking-wider",
        tones[tone],
        !hasRow && className,
      )}
    >
      {children}
    </p>
  );

  if (!hasRow) return label;

  return (
    <div className={cn("flex items-baseline justify-between", className)}>
      {label}
      {trailing}
    </div>
  );
}
