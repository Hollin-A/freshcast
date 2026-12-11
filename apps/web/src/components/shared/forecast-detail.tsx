"use client";

import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/section-label";

interface ForecastDetailProps {
  product: string;
  predictedQuantity: number;
  unit?: string;
  confidence: number;
  forecastDate: string;
  /** The Week-ahead forecast, tomorrow first. */
  weeklyData?: {
    days: { date: string; quantity: number }[];
  };
  pastWeek?: number[];
  breakdown?: {
    weekdayAvg: number;
    recentAvg: number;
    holidayMultiplier: number;
  };
  dataPoints?: number;
  onClose: () => void;
}

export function ForecastDetail({
  product,
  predictedQuantity,
  unit,
  confidence,
  forecastDate,
  weeklyData,
  pastWeek,
  breakdown,
  dataPoints,
  onClose,
}: ForecastDetailProps) {
  const dateLabel = new Date(forecastDate).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  const confidencePct = Math.round(confidence * 100);
  const unitLabel = unit || "units";
  const forecastDays = weeklyData?.days ?? [];
  const pastDays = pastWeek ?? [];

  // Build 14-day chart data: 7 past (actual) + 7 forecast
  const allBars = [
    ...pastDays.map((v) => ({ value: v, type: "past" as const })),
    ...forecastDays.map((d) => ({ value: d.quantity, type: "forecast" as const })),
  ];
  const chartMax = Math.max(...allBars.map((b) => b.value), 1);

  // Day labels for the chart
  const pastLabels = pastDays.length > 0
    ? Array.from({ length: pastDays.length }, (_, i) => {
        const d = new Date(forecastDate);
        d.setDate(d.getDate() - (pastDays.length - i));
        return d.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2);
      })
    : [];
  // A YYYY-MM-DD date's weekday, read in UTC so the viewer's timezone can't shift it.
  const forecastLabels = forecastDays.map((d) =>
    new Date(`${d.date}T00:00:00.000Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }).slice(0, 2)
  );
  const allLabels = [...pastLabels, ...forecastLabels];

  // Compute buffer suggestion from variance of past data
  const buffer = pastDays.length >= 3
    ? Math.max(1, Math.round(Math.sqrt(
        pastDays.reduce((s, v) => s + (v - (pastDays.reduce((a, b) => a + b, 0) / pastDays.length)) ** 2, 0) / pastDays.length
      )))
    : Math.max(1, Math.round(predictedQuantity * 0.1));

  // "Why this number" rows from real breakdown
  const whyRows: [string, string][] = [];
  if (breakdown) {
    whyRows.push(["7-day average", `${breakdown.recentAvg} ${unitLabel}`]);
    if (breakdown.weekdayAvg > 0) {
      const dayName = new Date(forecastDate).toLocaleDateString("en-US", { weekday: "long" });
      const weekdayPct = breakdown.recentAvg > 0
        ? Math.round(((breakdown.weekdayAvg - breakdown.recentAvg) / breakdown.recentAvg) * 100)
        : 0;
      whyRows.push([`${dayName} multiplier`, weekdayPct >= 0 ? `+${weekdayPct}%` : `${weekdayPct}%`]);
    }
    if (breakdown.holidayMultiplier !== 1.0) {
      const holidayPct = Math.round((breakdown.holidayMultiplier - 1) * 100);
      whyRows.push(["Holiday adjustment", holidayPct >= 0 ? `+${holidayPct}%` : `${holidayPct}%`]);
    }
  }
  whyRows.push(["Confidence", `${confidencePct}%${dataPoints ? ` · ${dataPoints} entries` : ""}`]);

  return (
    <div className="fixed inset-0 z-50 bg-surface-page overflow-auto">
      <div className="mx-auto max-w-md pb-10">
        <div className="flex items-center justify-between px-5 pt-14 pb-2">
          <button onClick={onClose} className="text-body-md text-text-headings">← Tomorrow</button>
          <button onClick={onClose} className="text-body-md font-semibold text-text-action">Close</button>
        </div>

        <div className="px-5 pt-2 pb-1">
          <SectionLabel>{product} · {unitLabel}</SectionLabel>
          <h1 className="mt-1 text-title-lg font-medium tracking-tight text-text-headings">
            Prep <span className="text-text-action">{predictedQuantity}</span> for tomorrow.
          </h1>
        </div>

        <p className="px-5 mt-1 text-sm leading-relaxed text-text-body">
          {dateLabel}. {confidencePct}% confident based on your recent sales patterns.
        </p>

        {/* 14-day chart */}
        {allBars.length > 0 && (
          <div className="mx-4 mt-5 rounded-lg border border-border-primary bg-surface-container-layer-1 p-5">
            <SectionLabel
              trailing={
                <div className="flex items-center gap-3">
                  {pastDays.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-sm bg-data-bar" />
                      <span className="text-label-md text-text-labels">actual</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <div className="h-2.5 w-2.5 rounded-sm" style={{
                      background: "repeating-linear-gradient(135deg, var(--data-highlight) 0 2px, color-mix(in srgb, var(--data-highlight) 40%, transparent) 2px 4px)",
                    }} />
                    <span className="text-label-md text-text-labels">forecast</span>
                  </div>
                </div>
              }
            >
              {pastDays.length > 0 ? "Past 7d → Next 7d" : "Next 7 days"}
            </SectionLabel>

            <div className="relative mt-4" style={{ height: 160 }}>
              <div
                className="grid items-end gap-1"
                style={{
                  gridTemplateColumns: `repeat(${allBars.length}, 1fr)`,
                  height: 140,
                  position: "relative",
                  zIndex: 1,
                }}
              >
                {allBars.map((bar, i) => {
                  const pct = (bar.value / chartMax) * 100;
                  const isTomorrow = bar.type === "forecast" && i === pastDays.length;
                  return (
                    <div key={i} className="relative flex h-full flex-col items-center justify-end">
                      {isTomorrow && (
                        <span className="absolute -top-4 text-label-md font-bold text-text-action whitespace-nowrap">
                          {bar.value} ↓
                        </span>
                      )}
                      <div
                        className="w-full rounded-sm"
                        style={{
                          height: `${Math.max(pct, 4)}%`,
                          background: bar.type === "past"
                            ? "var(--data-bar)"
                            : "repeating-linear-gradient(135deg, var(--data-highlight) 0 3px, color-mix(in srgb, var(--data-highlight) 45%, transparent) 3px 6px)",
                          opacity: bar.type === "past" ? 0.85 : 0.95,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              {/* Dashed divider between past and forecast */}
              {pastDays.length > 0 && forecastDays.length > 0 && (
                <div
                  className="absolute top-0 bottom-10"
                  style={{
                    left: `calc(${(pastDays.length / allBars.length) * 100}% - 1px)`,
                    borderLeft: "1px dashed var(--text-labels)",
                  }}
                />
              )}
              <div
                className="mt-2 grid gap-1"
                style={{ gridTemplateColumns: `repeat(${allBars.length}, 1fr)` }}
              >
                {allLabels.map((label, i) => {
                  const isTomorrow = i === pastDays.length;
                  return (
                    <span
                      key={i}
                      className={`text-center text-label-md ${isTomorrow ? "font-bold text-text-action" : "text-text-labels"}`}
                    >
                      {label}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Why this number */}
        <div className="mx-4 mt-3 rounded-lg border border-border-primary bg-surface-container-layer-1 p-4">
          <SectionLabel className="mb-3">Why {predictedQuantity}</SectionLabel>
          {whyRows.map(([k, v], i) => (
            <div
              key={k}
              className={`flex justify-between py-2.5 ${i > 0 ? "border-t border-border-primary" : ""}`}
            >
              <span className="text-sm text-text-headings">{k}</span>
              <span className="text-body-sm font-semibold text-text-headings">{v}</span>
            </div>
          ))}
        </div>

        {/* Prep card */}
        <div className="mx-4 mt-3 overflow-hidden rounded-lg">
          <div className="bg-surface-inverse p-5 text-text-on-action">
            <SectionLabel tone="highlight">Prep plan</SectionLabel>
            <p className="mt-1 text-xl font-medium tracking-tight">
              {predictedQuantity} {unitLabel} tomorrow
            </p>
            <p className="mt-0.5 text-body-sm text-text-on-action/60">
              We suggest ±{buffer} {unitLabel} buffer for walk-ins.
            </p>
          </div>
          <div className="flex gap-2 border border-t-0 border-border-primary bg-surface-container-layer-1 p-3.5">
            <Button className="flex-1" onClick={onClose}>Got it</Button>
            <Button variant="secondary" onClick={onClose}>Adjust</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
