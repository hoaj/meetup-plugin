// From captures/event-search/recommendedEventsWithSeries.shape.json: the find page's events near a point. The page
// sends it as a persisted query (hash only); the CLI sends the query text, under the page's operation name.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { connection, event, EVENT_FIELDS, PAGE_SIZE } from "../lib/meetup";

export default defineOperation({
  name: "recommendedEventsWithSeries",
  effect: "read",
  graphql: `query recommendedEventsWithSeries($lat: Float!, $lon: Float!, $topicCategoryId: ID, $startDateRange: String, $endDateRange: String,
  $first: Int, $after: String, $eventType: EventType, $radius: Float, $sortField: RecommendedEventsSortField, $doConsolidateEvents: Boolean) {
  result: recommendedEvents(
    filter: { lat: $lat, lon: $lon, topicCategoryId: $topicCategoryId, startDateRange: $startDateRange, endDateRange: $endDateRange,
      eventType: $eventType, radius: $radius, doConsolidateEvents: $doConsolidateEvents }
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
    lat: z.number(),
    lon: z.number(),
    topicCategoryId: z.string().min(1).optional(),
    startDateRange: z.string().min(1).optional(),
    endDateRange: z.string().min(1).optional(),
    first: z.number().int().positive(),
    after: z.string().min(1).optional(),
    eventType: z.enum(["PHYSICAL", "ONLINE", "HYBRID"]).optional(),
    radius: z.number().positive().optional(),
    sortField: z.enum(["RELEVANCE", "DATETIME"]),
    doConsolidateEvents: z.boolean(),
  }),
  response: z.object({ data: z.object({ result: connection(event) }) }),
  needs: {
    lat: { from: "getLocationSearch", pick: (r) => r.data.result[0]?.lat },
    lon: { from: "getLocationSearch", pick: (r) => r.data.result[0]?.lon },
    first: { value: PAGE_SIZE },
    sortField: { value: "RELEVANCE" },
    doConsolidateEvents: { value: false },
  },
});
