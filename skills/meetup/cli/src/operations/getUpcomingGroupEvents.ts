// From captures/group-events/getUpcomingGroupEvents.shape.json: a group's upcoming events, soonest first.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { connection, event, EVENT_FIELDS, PAGE_SIZE } from "../lib/meetup";

export default defineOperation({
  name: "getUpcomingGroupEvents",
  effect: "read",
  graphql: `query getUpcomingGroupEvents($urlname: String!, $after: String, $afterDateTime: DateTime, $first: Int) {
  groupByUrlname(urlname: $urlname) {
    id
    events(filter: { status: [ACTIVE, PAST, CANCELLED], afterDateTime: $afterDateTime }, sort: ASC, first: $first, after: $after) {
      pageInfo { hasNextPage endCursor }
      totalCount
      edges { node { ${EVENT_FIELDS} } }
    }
  }
}`,
  variables: z.object({ urlname: z.string().min(1), after: z.string().min(1).optional(), afterDateTime: z.string().min(1), first: z.number().int().positive() }),
  // null: no group has that name
  response: z.object({ data: z.object({ groupByUrlname: z.object({ id: z.string().min(1), events: connection(event) }).nullable() }) }),
  needs: {
    urlname: { from: "recommendedEventsWithSeries", pick: (r) => r.data.result.edges[0]?.node.group?.urlname },
    afterDateTime: { value: "2026-12-29T12:00:00Z" },
    first: { value: PAGE_SIZE },
  },
});
