// From captures/event-search/eventSearchWithSeries.shape.json: events near a point that match search words. The find
// page sends it for a keyword search (a page robots.txt keeps robots out of); the Capture sent it from the allowed
// find page, with the query text the page's own script holds.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { connection, event, EVENT_FIELDS, PAGE_SIZE } from "../lib/meetup";

export default defineOperation({
  name: "eventSearchWithSeries",
  effect: "read",
  graphql: `query eventSearchWithSeries($query: String!, $lat: Float!, $lon: Float!, $startDateRange: DateTime, $endDateRange: DateTime,
  $eventType: EventType, $radius: Float, $topicCategoryId: ID, $sortField: KeywordSortField, $first: Int, $after: String, $doConsolidateEvents: Boolean) {
  results: eventSearch(
    filter: { query: $query, lat: $lat, lon: $lon, startDateRange: $startDateRange, endDateRange: $endDateRange, eventType: $eventType,
      radius: $radius, topicCategoryId: $topicCategoryId, doConsolidateEvents: $doConsolidateEvents }
    first: $first
    after: $after
    sort: { sortField: $sortField }
  ) {
    pageInfo { hasNextPage endCursor }
    totalCount
    edges { node { ${EVENT_FIELDS} } }
  }
}`,
  variables: z.object({
    query: z.string().min(1),
    lat: z.number(),
    lon: z.number(),
    startDateRange: z.string().min(1).optional(),
    endDateRange: z.string().min(1).optional(),
    eventType: z.enum(["PHYSICAL", "ONLINE", "HYBRID"]).optional(),
    radius: z.number().positive().optional(),
    topicCategoryId: z.string().min(1).optional(),
    sortField: z.enum(["RELEVANCE", "DATETIME"]),
    first: z.number().int().positive(),
    after: z.string().min(1).optional(),
    doConsolidateEvents: z.boolean(),
  }),
  response: z.object({ data: z.object({ results: connection(event) }) }),
  needs: {
    query: { value: "running" },
    lat: { from: "getLocationSearch", pick: (r) => r.data.result[0]?.lat },
    lon: { from: "getLocationSearch", pick: (r) => r.data.result[0]?.lon },
    sortField: { value: "RELEVANCE" },
    first: { value: PAGE_SIZE },
    doConsolidateEvents: { value: false },
  },
});
