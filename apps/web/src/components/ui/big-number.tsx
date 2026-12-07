import { cn } from "@/lib/utils";

interface BigNumberProps {
  value: string | number;
  unit?: string;
  trend?: string;
  className?: string;
}

export function BigNumber({ value, unit, trend, className }: BigNumberProps) {
  return (
    <div className={cn("flex items-baseline gap-1.5", className)}>
      <span className="font-serif text-[44px] font-medium tracking-tight leading-none text-text-headings">
        {value}
      </span>
      {unit && (
        <span className="text-[13px] font-semibold tracking-wide text-text-body">
          {unit}
        </span>
      )}
      {trend && (
        <span
          className={cn(
            "ml-1 font-mono text-[11px] font-semibold",
            trend.startsWith("+") ? "text-text-success" : "text-text-error"
          )}
        >
          {trend}
        </span>
      )}
    </div>
  );
}
