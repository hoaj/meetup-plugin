// From captures/group-events/getPastGroupEvents.shape.json: a group's past events, latest first.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { connection, event, EVENT_FIELDS, PAGE_SIZE } from "../lib/meetup";

export default defineOperation({
  name: "getPastGroupEvents",
  effect: "read",
  graphql: `query getPastGroupEvents($urlname: String!, $after: String, $beforeDateTime: DateTime, $first: Int) {
  groupByUrlname(urlname: $urlname) {
    id
    events(filter: { status: [ACTIVE, PAST, CANCELLED], beforeDateTime: $beforeDateTime }, sort: DESC, first: $first, after: $after) {
      pageInfo { hasNextPage endCursor }
      totalCount
      edges { node { ${EVENT_FIELDS} } }
    }
  }
}`,
  variables: z.object({ urlname: z.string().min(1), after: z.string().min(1).optional(), beforeDateTime: z.string().min(1), first: z.number().int().positive() }),
  // null: no group has that name
  response: z.object({ data: z.object({ groupByUrlname: z.object({ id: z.string().min(1), events: connection(event) }).nullable() }) }),
  needs: {
    urlname: { from: "recommendedEventsWithSeries", pick: (r) => r.data.result.edges[0]?.node.group?.urlname },
    beforeDateTime: { value: "2026-12-29T12:00:00Z" },
    first: { value: PAGE_SIZE },
  },
});
