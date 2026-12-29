import { z } from "zod";
import { defineCommand } from "../runtime/command";
import getLocationSearch from "../operations/getLocationSearch";
import groupSearch from "../operations/groupSearch";
import topicCategories from "../operations/topicCategories";
import { groupOf, groupOut, PAGE_SIZE } from "../lib/meetup";
import { categoryArg, categoryOf, nearArg, placeOf, placeOut } from "../lib/search";

export default defineCommand({
  name: "group search",
  summary: "Public Meetup groups in a city or near a point that match search words, 100 a page, optionally in one category or within a distance",
  args: z.object({
    query: z.string().min(1).describe("search words, e.g. running, python or expats"),
    city: z.string().min(1).optional().describe("a place name, e.g. Copenhagen, \"Austin, TX\" or Berlin"),
    country: z.string().regex(/^[A-Za-z]{2}$/, "a two-letter country code").optional().describe("with --city: the country's two-letter code, e.g. dk, us, de, when the name is in several"),
    near: nearArg,
    category: categoryArg,
    radius: z.coerce.number().positive().max(100).optional().describe("how far from the place, in miles as Meetup counts"),
    cursor: z.string().min(1).optional().describe("the next page: nextCursor from the call before, with the same other flags"),
  }),
  uses: [getLocationSearch, topicCategories, groupSearch],
  output: z.object({ place: placeOut, category: z.string().nullable(), groups: z.array(groupOut), nextCursor: z.string().nullable() }),
  run: async ({ query, city, country, near, category, radius, cursor }, { call }) => {
    const place = await placeOf({ city, country, near }, call);
    const cat = category ? await categoryOf(category, call) : null;
    const page = (
      await call(groupSearch, { query, lat: place.latitude, lon: place.longitude, radius, topicCategoryId: cat?.id, first: PAGE_SIZE, after: cursor })
    ).data.results;
    return {
      place,
      category: cat?.name ?? null,
      groups: page.edges.map((x) => groupOf(x.node)),
      nextCursor: page.pageInfo.hasNextPage && page.pageInfo.endCursor ? page.pageInfo.endCursor : null,
    };
  },
});
