import { Injectable } from "@nestjs/common";
import { Prisma } from "@freshcast/db";
import type { Insight } from "@freshcast/shared";
import type { SessionBusiness } from "../auth/auth-context.js";
import type { CalendarSnapshot } from "../calendar/business-calendar.js";
import { BusinessDate } from "../calendar/business-date.js";
import { Clock } from "../calendar/clock.js";
import { InjectScopedPrisma, type ScopedPrismaClient } from "../database/scoped-prisma.js";
import { SalesHistory } from "../sales-history/sales-history.js";
import { InsightGenerator } from "./insight-generator.js";
import { weekFigures } from "./week-figures.js";

export interface TodaysInsights {
  insights: Insight[];
  generatedAt: Date;
}

const INSIGHT_FIELDS = { id: true, type: true, content: true, generationMethod: true, metadata: true, createdAt: true } as const;

/**
 * Today's Insights, generated on the first read of the Business's day and
 * stored for the rest of it: a read-through cache (ADR-023 §6).
 */
@Injectable()
export class Insights {
  constructor(
    @InjectScopedPrisma() private readonly db: ScopedPrismaClient,
    private readonly salesHistory: SalesHistory,
    private readonly generator: InsightGenerator,
    private readonly clock: Clock
  ) {}

  async today(business: SessionBusiness, calendar: CalendarSnapshot): Promise<TodaysInsights> {
    const stored = await this.stored(calendar);
    if (stored.length > 0) {
      const generatedAt = new Date(Math.max(...stored.map((i) => i.createdAt.getTime())));
      return { insights: stored.map(toResponse), generatedAt };
    }

    const [thisWeek, previousWeek] = await Promise.all([
      this.salesHistory.read(calendar.trailing(7)),
      this.salesHistory.read(calendar.trailing(7, { weeksBack: 1 })),
    ]);
    const week = weekFigures(thisWeek, previousWeek);
    if (week.thisWeek.length === 0) return { insights: [], generatedAt: this.clock.now() };

    const generated = await this.generator.generate(week);
    // Stored with the Clock's time, so later reads report the same `generatedAt` as this one.
    const generatedAt = this.clock.now();
    if (generated.length > 0) {
      await this.db.dailyInsight.createMany({
        data: generated.map((insight) => ({
          businessId: business.id,
          date: BusinessDate.toDbDate(calendar.today),
          type: insight.type,
          content: insight.content,
          generationMethod: insight.generationMethod,
          metadata: insight.metadata ? (insight.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
          createdAt: generatedAt,
        })),
        // One Insight of each type a day (@@unique([businessId, date, type])): the
        // first is kept, and a concurrent first read doesn't fail.
        skipDuplicates: true,
      });
    }

    return { insights: (await this.stored(calendar)).map(toResponse), generatedAt };
  }

  /** In the order they were generated: one insert gives them one `createdAt`, and cuids increase. */
  private stored(calendar: CalendarSnapshot) {
    return this.db.dailyInsight.findMany({
      where: { date: { gte: BusinessDate.toDbDate(calendar.today) } },
      select: INSIGHT_FIELDS,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }
}

type StoredInsight = Awaited<ReturnType<Insights["stored"]>>[number];

function toResponse({ id, type, content, generationMethod, metadata }: StoredInsight): Insight {
  return {
    id,
    type,
    content,
    generationMethod: generationMethod as Insight["generationMethod"],
    ...(metadata !== null && { metadata: metadata as Record<string, unknown> }),
  };
}
