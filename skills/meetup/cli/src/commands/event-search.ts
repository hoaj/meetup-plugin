import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getLocationSearch from "../operations/getLocationSearch";
import recommendedEventsWithSeries from "../operations/recommendedEventsWithSeries";
import eventSearchWithSeries from "../operations/eventSearchWithSeries";
import topicCategories from "../operations/topicCategories";
import { dayBound, eventOf, eventOut, PAGE_SIZE } from "../lib/meetup";
import { categoryArg, categoryOf, nearArg, placeOf, placeOut, typeArg } from "../lib/search";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date as YYYY-MM-DD");

/** Between two days' searches in one call, to be gentle with Meetup. */
export const PAUSE = { ms: 300 };
/** Empty days one call skips at most, so a call ends within half a minute; then it answers no events and a cursor. */
export const DAYS_PER_CALL = 31;

/**
 * With --to, the cursor is the day being read and Meetup's own cursor in it. Meetup's search over a longer period leaves out
 * later events of a series (its totalCount says so too, with doConsolidateEvents false), so a period is searched a day at a time.
 */
const dayCursor = { write: (day: string, after?: string) => Buffer.from(JSON.stringify({ day, after })).toString("base64url"), read: (c: string) => {
  try {
    const v = JSON.parse(Buffer.from(c, "base64url").toString());
    if (typeof v.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.day)) return v as { day: string; after?: string };
  } catch {}
  return inputFailure("--cursor is not one this search gave: pass nextCursor from the call before, with the same other flags.");
} };

const nextDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const todayIn = (zone: string | null) => new Date().toLocaleDateString("sv-SE", { timeZone: zone ?? "UTC" });

export default defineCommand({
  name: "event search",
  summary:
    "Public Meetup events in a city or near a point, 100 a page, optionally by search words, category, type, dates, distance or a least number going; most relevant or soonest first. With --to, a day at a time: every event of the period, also each date of a series, soonest day first",
  args: z.object({
    city: z.string().min(1).optional().describe("a place name, e.g. Copenhagen, \"Austin, TX\" or Berlin"),
    country: z.string().regex(/^[A-Za-z]{2}$/, "a two-letter country code").optional().describe("with --city: the country's two-letter code, e.g. dk, us, de, when the name is in several"),
    near: nearArg,
    query: z.string().min(1).optional().describe("search words, e.g. python, running or board games"),
    category: categoryArg,
    type: typeArg,
    from: date.optional().describe("first day, YYYY-MM-DD, in the place's own time (default: now)"),
    to: date.optional().describe("last day, YYYY-MM-DD, in the place's own time; the search then goes a day at a time, so a series' every date is in"),
    radius: z.coerce.number().positive().max(100).optional().describe("how far from the place, in miles as Meetup counts (Meetup's default is about 50)"),
    minGoing: z.coerce.number().int().nonnegative().optional().describe("only events with at least this many going"),
    sort: z.enum(["relevance", "date"]).optional().describe("relevance (default) or date, soonest first"),
    cursor: z.string().min(1).optional().describe("the next page: nextCursor from the call before, with the same other flags"),
  }),
  uses: [getLocationSearch, topicCategories, recommendedEventsWithSeries, eventSearchWithSeries],
  output: z.object({
    place: placeOut,
    category: z.string().nullable(),
    events: z.array(eventOut),
    nextCursor: z.string().nullable(),
  }),
  run: async ({ city, country, near, query, category, type, from, to, radius, minGoing, sort, cursor }, { call }) => {
    if (from && to && from > to) inputFailure("--from is after --to.");
    const place = await placeOf({ city, country, near }, call);
    const cat = category ? await categoryOf(category, call) : null;
    const filter = {
      lat: place.latitude,
      lon: place.longitude,
      topicCategoryId: cat?.id,
      eventType: type ? (type.toUpperCase() as "PHYSICAL" | "ONLINE" | "HYBRID") : undefined,
      radius,
      sortField: sort === "date" ? ("DATETIME" as const) : ("RELEVANCE" as const),
      first: PAGE_SIZE,
      doConsolidateEvents: false,
    };
    // recommendedEvents takes a zoned time (2027-01-10T00:00:00+01:00[Europe/Copenhagen]), eventSearch a plain one
    const zoned = (t: string | undefined) => (t ? `${t}[${place.timezone ?? "UTC"}]` : undefined);
    const ask = async (start: string | undefined, end: string | undefined, after: string | undefined) => {
      const page = query
        ? (await call(eventSearchWithSeries, { ...filter, after, query, startDateRange: start, endDateRange: end })).data.results
        : (await call(recommendedEventsWithSeries, { ...filter, after, startDateRange: zoned(start), endDateRange: zoned(end) })).data.result;
      return {
        events: page.edges.map((x) => eventOf(x.node)).filter((e) => minGoing === undefined || (e.guestCount ?? 0) >= minGoing),
        after: page.pageInfo.hasNextPage && page.pageInfo.endCursor ? page.pageInfo.endCursor : null,
      };
    };
    const out = (events: ReturnType<typeof eventOf>[], nextCursor: string | null) => ({ place, category: cat?.name ?? null, events, nextCursor });

    if (!to) {
      const page = await ask(from ? dayBound(from, place.timezone) : undefined, undefined, cursor);
      return out(page.events, page.after);
    }
    // a day at a time, skipping empty days, until a page has events or the period ends
    const first = from ?? todayIn(place.timezone);
    let { day, after } = cursor ? dayCursor.read(cursor) : { day: first, after: undefined as string | undefined };
    for (let asked = 0; day <= to; asked++) {
      if (asked === DAYS_PER_CALL) return out([], dayCursor.write(day));
      if (asked) await Bun.sleep(PAUSE.ms);
      // today without --from starts now, as Meetup's search does
      const start = day === first && !from ? undefined : dayBound(day, place.timezone);
      const page = await ask(start, dayBound(day, place.timezone, true), after);
      if (page.after) return out(page.events, dayCursor.write(day, page.after));
      day = nextDay(day);
      after = undefined;
      if (page.events.length) return out(page.events, day <= to ? dayCursor.write(day) : null);
    }
    return out([], null);
  },
});
