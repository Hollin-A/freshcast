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
      <span className="text-display-lg font-medium tracking-tight leading-none text-text-headings">
        {value}
      </span>
      {unit && (
        <span className="text-body-sm font-semibold tracking-wide text-text-body">
          {unit}
        </span>
      )}
      {trend && (
        <span
          className={cn(
            "ml-1 text-label-md font-semibold",
            trend.startsWith("+") ? "text-text-success" : "text-text-error"
          )}
        >
          {trend}
        </span>
      )}
    </div>
  );
}
