import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getLocationSearch from "../operations/getLocationSearch";
import recommendedEventsWithSeries from "../operations/recommendedEventsWithSeries";
import eventSearchWithSeries from "../operations/eventSearchWithSeries";
import topicCategories from "../operations/topicCategories";
import { dayBound, eventOf, eventOut, PAGE_SIZE } from "../lib/meetup";
import { categoryArg, categoryOf, nearArg, placeOf, placeOut, typeArg } from "../lib/search";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date as YYYY-MM-DD");

export default defineCommand({
  name: "event search",
  summary:
    "Public Meetup events in a city or near a point, 100 a page, optionally by search words, category, type, dates, distance or a least number going; most relevant or soonest first",
  args: z.object({
    city: z.string().min(1).optional().describe("a place name, e.g. Copenhagen, \"Austin, TX\" or Berlin"),
    country: z.string().regex(/^[A-Za-z]{2}$/, "a two-letter country code").optional().describe("with --city: the country's two-letter code, e.g. dk, us, de, when the name is in several"),
    near: nearArg,
    query: z.string().min(1).optional().describe("search words, e.g. python, running or board games"),
    category: categoryArg,
    type: typeArg,
    from: date.optional().describe("first day, YYYY-MM-DD, in the place's own time (default: now)"),
    to: date.optional().describe("last day, YYYY-MM-DD, in the place's own time"),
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
      after: cursor,
      doConsolidateEvents: false,
    };
    const start = from ? dayBound(from, place.timezone) : undefined;
    const end = to ? dayBound(to, place.timezone, true) : undefined;
    // recommendedEvents takes a zoned time (2027-01-10T00:00:00+01:00[Europe/Copenhagen]), eventSearch a plain one
    const zoned = (t: string | undefined) => (t ? `${t}[${place.timezone ?? "UTC"}]` : undefined);
    const page = query
      ? (await call(eventSearchWithSeries, { ...filter, query, startDateRange: start, endDateRange: end })).data.results
      : (await call(recommendedEventsWithSeries, { ...filter, startDateRange: zoned(start), endDateRange: zoned(end) })).data.result;
    return {
      place,
      category: cat?.name ?? null,
      events: page.edges.map((x) => eventOf(x.node)).filter((e) => minGoing === undefined || (e.guestCount ?? 0) >= minGoing),
      nextCursor: page.pageInfo.hasNextPage && page.pageInfo.endCursor ? page.pageInfo.endCursor : null,
    };
  },
});
