import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getEventHomeClientOnly from "../operations/getEventHomeClientOnly";
import { eventIdOf, eventOf, eventOut } from "../lib/meetup";

export default defineCommand({
  name: "event show",
  summary: "One public Meetup event: its time, place, price, group, hosts, topics and how many are going",
  args: z.object({
    id: z.string().min(1).describe("the event's id or page, e.g. 317799598 or https://www.meetup.com/runcph/events/317799598/"),
  }),
  uses: [getEventHomeClientOnly],
  output: eventOut,
  run: async ({ id }, { call }) => {
    const eventId = eventIdOf(id);
    const e = (await call(getEventHomeClientOnly, { eventId })).data.event;
    if (!e) inputFailure(`Meetup has no public event ${eventId}.`);
    return eventOf(e);
  },
});
