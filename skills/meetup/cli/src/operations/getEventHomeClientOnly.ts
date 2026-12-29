// From captures/event-show/getEventHomeClientOnly.shape.json: one event, by its id.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { event, EVENT_FIELDS } from "../lib/meetup";

export default defineOperation({
  name: "getEventHomeClientOnly",
  effect: "read",
  graphql: `query getEventHomeClientOnly($eventId: ID!) {
  event(id: $eventId) { ${EVENT_FIELDS} }
}`,
  variables: z.object({ eventId: z.string().min(1) }),
  // null: no event has that id
  response: z.object({ data: z.object({ event: event.nullable() }) }),
  needs: { eventId: { from: "recommendedEventsWithSeries", pick: (r) => r.data.result.edges[0]?.node.id } },
});
