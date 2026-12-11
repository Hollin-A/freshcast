"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionLabel } from "@/components/ui/section-label";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/hooks/use-dashboard";
import { useQueryClient } from "@tanstack/react-query";
import { ForecastDetail } from "@/components/shared/forecast-detail";

export function DashboardClient() {
  const { data, isLoading } = useDashboard();
  const queryClient = useQueryClient();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-4 px-4">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  if (!data) return null;

  if (!data.hasAnySales) {
    return (
      <div className="mx-4 rounded-lg border border-border-primary bg-surface-container-layer-1 p-8 text-center">
        <p className="text-lg font-medium text-text-headings">No sales logged yet</p>
        <p className="mt-1 text-sm text-text-body">
          Log your first sales to see insights here
        </p>
        <div className="mt-5 flex flex-col items-center gap-3">
          <Link href="/sales">
            <Button size="lg">Log your first sale</Button>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            disabled={loadingDemo}
            onClick={async () => {
              setLoadingDemo(true);
              try {
                const res = await fetch("/api/demo", { method: "POST" });
                if (!res.ok) {
                  const body = await res.json();
                  toast.error(body.error?.message || "Failed to load demo data");
                  return;
                }
                toast.success("Demo data loaded!");
                queryClient.invalidateQueries({ queryKey: ["dashboard"] });
                queryClient.invalidateQueries({ queryKey: ["sales"] });
                queryClient.invalidateQueries({ queryKey: ["products"] });
              } catch {
                toast.error("Something went wrong");
              } finally {
                setLoadingDemo(false);
              }
            }}
          >
            {loadingDemo ? "Loading demo..." : "Try with demo data"}
          </Button>
          <p className="text-xs text-text-body">
            Sample data to preview the full dashboard experience
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {selectedProduct && data.forecast && (() => {
        const pred = data.forecast.predictions.find((p) => p.product === selectedProduct);
        const weeklyProduct = data.weeklyForecast?.find((w) => w.product === selectedProduct);
        if (!pred) return null;
        return (
          <ForecastDetail
            product={pred.product}
            predictedQuantity={pred.predictedQuantity}
            unit={pred.unit}
            confidence={pred.confidence}
            forecastDate={data.forecast.forecastDate}
            weeklyData={weeklyProduct}
            pastWeek={pred.pastWeek}
            breakdown={pred.breakdown}
            dataPoints={data.forecast.dataPoints}
            onClose={() => setSelectedProduct(null)}
          />
        );
      })()}
      {data.totalEntries < 30 && (
        <PredictionProgressBar entries={data.totalEntries} />
      )}
      {data.forecast && data.forecast.predictions.length > 0 && (
        <ForecastHero forecast={data.forecast} onSelectProduct={setSelectedProduct} />
      )}
      <TodayStatus data={data.todaySummary} />
      <WeekStory data={data.weekSummary} />
      {data.topProducts.length > 0 && (
        <TopProducts products={data.topProducts} />
      )}
      {data.insights.length > 0 && (
        <Insights insights={data.insights} lastUpdated={data.lastUpdated} />
      )}
    </div>
  );
}

function PredictionProgressBar({ entries }: { entries: number }) {
  const tiers = [
    { min: 0, max: 4, label: "Log 5 days to unlock predictions", color: "bg-data-bar" },
    { min: 5, max: 14, label: "Basic predictions active", color: "bg-data-bar" },
    { min: 15, max: 29, label: "Predictions improving", color: "bg-data-highlight" },
    { min: 30, max: Infinity, label: "Predictions are reliable", color: "bg-data-highlight" },
  ];

  const currentTier = tiers.find((t) => entries >= t.min && entries <= t.max) || tiers[0];
  const progress = Math.min((entries / 30) * 100, 100);

  return (
    <div className="mx-4 rounded-lg border border-border-primary bg-surface-container-layer-1 px-4 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-text-headings">{currentTier.label}</span>
        <span className="text-xs text-text-body">{entries} entries</span>
      </div>
      <div className="relative h-1.5 rounded-full bg-data-track">
        <div
          className={`h-full rounded-full transition-all duration-500 ${currentTier.color}`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

function ForecastHero({
  forecast,
  onSelectProduct,
}: {
  forecast: {
    forecastDate: string;
    predictions: {
      product: string;
      productId: string;
      predictedQuantity: number;
      unit: string | null;
      confidence: number;
      holidayAdjusted?: boolean;
      pastWeek?: number[];
      recentAvg?: number;
      trend?: string;
      breakdown?: { weekdayAvg: number; recentAvg: number; holidayMultiplier: number };
    }[];
    dataPoints: number;
    holiday?: { name: string; type: string } | null;
  };
  onSelectProduct: (product: string) => void;
}) {
  const dateLabel = new Date(forecast.forecastDate).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  // Compute overall trend for subtitle
  const trendsWithAvg = forecast.predictions
    .filter((p) => p.recentAvg && p.recentAvg > 0)
    .map((p) => ((p.predictedQuantity - (p.recentAvg || 0)) / (p.recentAvg || 1)) * 100);
  const avgTrend = trendsWithAvg.length > 0
    ? Math.round(trendsWithAvg.reduce((s, v) => s + v, 0) / trendsWithAvg.length)
    : 0;

  function handlePrepList() {
    const lines = forecast.predictions
      .slice(0, 10)
      .map((p) => `${p.product}: ~${p.predictedQuantity} ${p.unit || "units"}`)
      .join("\n");
    const text = `Prep list for ${dateLabel}\n\n${lines}`;
    navigator.clipboard.writeText(text).then(() => {
      toast.success("Prep list copied to clipboard");
    });
  }

  function handleShare() {
    const lines = forecast.predictions
      .slice(0, 10)
      .map((p) => `${p.product}: ~${p.predictedQuantity} ${p.unit || "units"}`)
      .join("\n");
    const text = `Freshcast prep list for ${dateLabel}\n\n${lines}`;
    if (navigator.share) {
      navigator.share({ title: "Freshcast Prep List", text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text).then(() => {
        toast.success("Copied to clipboard");
      });
    }
  }

  return (
    <div className="mx-4 relative overflow-hidden rounded-lg bg-linear-to-br from-surface-inverse to-surface-inverse-raised p-5 text-text-on-action">
      <div className="flex items-start justify-between relative">
        <div>
          <SectionLabel tone="highlight">Prep for tomorrow</SectionLabel>
          <p className="mt-1 text-title-md font-medium tracking-tight">
            {dateLabel}
          </p>
          <p className="mt-0.5 text-body-sm text-text-on-action/60">
            {forecast.holiday
              ? `📅 ${forecast.holiday.name}`
              : avgTrend !== 0
                ? `Expect ${Math.abs(avgTrend)}% ${avgTrend > 0 ? "above" : "below"} average`
                : "Based on your recent patterns"}
          </p>
        </div>
        {forecast.holiday && (
          <Badge variant="warning" className="shrink-0">
            {forecast.holiday.type === "pre-holiday" ? "High day" : forecast.holiday.type}
          </Badge>
        )}
      </div>
      <div className="my-5 h-px bg-text-on-action/12" />
      <div className="flex flex-col gap-3.5">
        {forecast.predictions.slice(0, 5).map((p, i) => {
          const sparkData = p.pastWeek ?? [];
          const sparkMax = Math.max(...sparkData, 1);
          return (
            <button
              key={i}
              onClick={() => onSelectProduct(p.product)}
              className="flex w-full items-center gap-3 text-left"
            >
              <div className="min-w-0 flex-1">
                <p className="text-body-md font-medium text-text-on-action">{p.product}</p>
                <p className="text-label-md text-text-on-action/70 tracking-wide">
                  vs 7d avg · {Math.round(p.confidence * 100)}% confident
                </p>
              </div>
              {sparkData.length > 0 && (
                <div className="flex items-end gap-px" style={{ width: 56, height: 22 }}>
                  {sparkData.map((v, si) => (
                    <div
                      key={si}
                      className="flex-1 rounded-xxs bg-data-surface-inverse"
                      style={{ height: `${Math.max((v / sparkMax) * 100, 8)}%` }}
                    />
                  ))}
                </div>
              )}
              <div className="text-right min-w-[80px]">
                <span className="text-2xl font-medium tracking-tight text-text-highlight">
                  {p.predictedQuantity}
                </span>
                <p className="text-label-md text-text-on-action/60">
                  {p.unit || "units"}
                  {p.trend && <ForecastTrend trend={p.trend} />}
                </p>
              </div>
            </button>
          );
        })}
      </div>
      <div className="my-5 h-px bg-text-on-action/12" />
      <div className="flex gap-2.5">
        <button
          onClick={handlePrepList}
          className="flex h-11 flex-1 items-center justify-center rounded-full bg-text-highlight font-semibold text-sm text-text-on-highlight"
        >
          Use as prep list
        </button>
        <button
          onClick={handleShare}
          className="flex h-11 items-center justify-center rounded-full border border-text-on-action/30 px-5 text-sm font-medium text-text-on-action"
        >
          Share
        </button>
      </div>
    </div>
  );
}

function TodayStatus({
  data,
}: {
  data: {
    date: string;
    totalItems: number;
    totalQuantity: number;
    items: { product: string; quantity: number; unit: string | null }[];
  };
}) {
  const dayLabel = new Date(data.date).toLocaleDateString("en-US", { weekday: "long" });

  if (data.totalItems === 0) {
    return (
      <div className="mx-4 rounded-lg border border-border-primary bg-surface-container-layer-1 p-4">
        <div className="flex items-center justify-between">
          <div>
            <SectionLabel>Today · {dayLabel}</SectionLabel>
            <p className="mt-1 text-lg font-medium text-text-headings">
              You haven&apos;t logged yet
            </p>
            <p className="mt-0.5 text-body-sm text-text-body">
              30 seconds to keep your forecast sharp.
            </p>
          </div>
          <Link href="/sales">
            <Button size="sm">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M12 2v20M2 12h20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/>
              </svg>
              Log
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-4 rounded-lg border border-border-primary bg-surface-container-layer-1 p-4">
      <SectionLabel>Today · {dayLabel}</SectionLabel>
      <p className="mt-1 text-lg font-medium text-text-headings">
        {data.totalItems} product{data.totalItems !== 1 ? "s" : ""} · {Math.round(data.totalQuantity)} units
      </p>
      <div className="mt-3 flex flex-col gap-1">
        {data.items.map((item, i) => (
          <div key={i} className="flex justify-between text-sm">
            <span className="text-text-headings">{item.product}</span>
            <span className="text-xs font-semibold text-text-headings">
              {item.quantity} <span className="text-text-labels">{item.unit || ""}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function WeekStory({
  data,
}: {
  data: {
    totalQuantity: number;
    previousWeekQuantity: number;
    changePercent: number;
    dailyBreakdown: { date: string; totalQuantity: number }[];
  };
}) {
  const isUp = data.changePercent > 0;
  const maxQty = Math.max(...data.dailyBreakdown.map((d) => d.totalQuantity), 1);
  const peakIdx = data.dailyBreakdown.reduce(
    (best, d, i) => (d.totalQuantity > (data.dailyBreakdown[best]?.totalQuantity ?? 0) ? i : best),
    0
  );
  const peakDay = data.dailyBreakdown[peakIdx];
  const peakDayName = peakDay
    ? new Date(peakDay.date).toLocaleDateString("en-US", { weekday: "long" })
    : "";

  return (
    <div className="mx-4 rounded-lg border border-border-primary bg-surface-container-layer-1 p-4">
      <div className="flex items-start justify-between">
        <div>
          <SectionLabel>This week&apos;s rhythm</SectionLabel>
          {peakDayName && (
            <p className="mt-1.5 text-title-md font-medium leading-tight tracking-tight text-text-headings">
              {peakDayName} is your<br />biggest day.
            </p>
          )}
        </div>
        {data.previousWeekQuantity > 0 && (
          <Badge variant={isUp ? "success" : "destructive"}>
            {isUp ? <TrendingUp aria-hidden /> : <TrendingDown aria-hidden />}
            <span className="sr-only">{isUp ? "Up" : "Down"}</span>
            {Math.abs(data.changePercent)}%
          </Badge>
        )}
      </div>
      <div className="mt-4 grid grid-cols-7 items-end gap-1" style={{ height: 90 }}>
        {data.dailyBreakdown.map((day, i) => {
          const pct = maxQty > 0 ? (day.totalQuantity / maxQty) * 100 : 0;
          const isPeak = i === peakIdx;
          return (
            <div key={day.date} className="flex h-full flex-col items-center justify-end">
              <div
                className={`w-full rounded-t-xs ${isPeak ? "bg-data-highlight" : "bg-data-bar"}`}
                style={{ height: `${Math.max(pct, 3)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-1">
        {data.dailyBreakdown.map((day, i) => {
          const label = new Date(day.date).toLocaleDateString("en-US", { weekday: "narrow" });
          const isPeak = i === peakIdx;
          return (
            <span
              key={day.date}
              className={`text-center text-label-md font-semibold ${isPeak ? "text-text-action" : "text-text-labels"}`}
            >
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function TopProducts({
  products,
}: {
  products: {
    product: string;
    totalQuantity: number;
    unit: string | null;
    rank: number;
  }[];
}) {
  const maxQty = products[0]?.totalQuantity || 1;

  return (
    <div className="mx-4 rounded-lg border border-border-primary bg-surface-container-layer-1 p-4">
      <SectionLabel>Top this week</SectionLabel>
      <div className="mt-3.5 flex flex-col gap-3">
        {products.map((p, idx) => {
          const width = Math.max((p.totalQuantity / maxQty) * 100, 8);
          return (
            <div key={p.rank}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="font-medium text-text-headings">{p.product}</span>
                <span className="text-xs font-semibold text-text-headings">
                  {p.totalQuantity} <span className="text-text-labels">{p.unit || ""}</span>
                </span>
              </div>
              <div className="h-1 rounded-full bg-data-track">
                <div
                  className={`h-full rounded-full ${idx === 0 ? "bg-data-highlight" : "bg-data-bar"}`}
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Insights({
  insights,
  lastUpdated,
}: {
  insights: { type: string; content: string; metadata?: Record<string, unknown> | null }[];
  lastUpdated?: string;
}) {
  const timeLabel = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase()
    : null;

  return (
    <div className="mx-4 rounded-lg border border-border-primary bg-surface-container-layer-1 p-4">
      <SectionLabel
        className="items-center"
        trailing={
          timeLabel ? <span className="text-label-md text-text-labels">updated {timeLabel}</span> : null
        }
      >
        What Freshcast noticed
      </SectionLabel>
      <div className="mt-3 flex flex-col gap-3.5">
        {insights.map((insight, i) => {
          const description = (insight.metadata as Record<string, unknown> | null)?.description as string | undefined;
          const direction = insightDirection(insight);
          return (
            <div key={i} className="flex gap-3">
              {direction === "up" ? (
                <TrendingUp aria-label="Up" className="mt-0.5 size-5 shrink-0 text-text-success" />
              ) : direction === "down" ? (
                <TrendingDown aria-label="Down" className="mt-0.5 size-5 shrink-0 text-text-error" />
              ) : (
                <div className="w-[3px] shrink-0 rounded-full bg-data-bar" />
              )}
              <div>
                <p className="text-base font-medium tracking-tight text-text-headings">
                  {insight.content}
                </p>
                {description && (
                  <p className="mt-0.5 text-body-sm text-text-body">{description}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}



type InsightDirection = "up" | "down" | null;

// A rise in sales is good news and a drop is bad news (ADR-024 §5). The
// direction comes from the Insight's metadata, never from its wording.
function insightDirection(insight: {
  type: string;
  metadata?: Record<string, unknown> | null;
}): InsightDirection {
  const metadata = insight.metadata ?? {};
  let change: unknown;
  if (insight.type === "TREND") {
    change = metadata.change;
  } else if (insight.type === "COMPARISON") {
    const { thisTotal, prevTotal } = metadata;
    if (typeof thisTotal === "number" && typeof prevTotal === "number") {
      change = thisTotal - prevTotal;
    }
  }
  if (typeof change !== "number" || change === 0) return null;
  return change > 0 ? "up" : "down";
}

// A Forecast's trend against its recent average, such as "+8%" or "-4%", on
// the inverse card.
function ForecastTrend({ trend }: { trend: string }) {
  const isDown = trend.trim().startsWith("-");
  const Icon = isDown ? TrendingDown : TrendingUp;
  return (
    <span
      className={`ml-1 inline-flex items-center gap-0.5 ${
        isDown ? "text-text-error-inverse" : "text-text-success-inverse"
      }`}
    >
      <Icon aria-hidden className="size-3" />
      {trend}
    </span>
  );
}
