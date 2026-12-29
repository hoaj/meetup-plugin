import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getUpcomingGroupEvents from "../operations/getUpcomingGroupEvents";
import getPastGroupEvents from "../operations/getPastGroupEvents";
import { eventOf, eventOut, PAGE_SIZE, urlnameOf } from "../lib/meetup";

export default defineCommand({
  name: "group events",
  summary: "A public Meetup group's events, 100 a page: upcoming soonest first, or with --past the ones before now, latest first",
  args: z.object({
    group: z.string().min(1).describe("the group's name in its address or its page, e.g. runcph or https://www.meetup.com/runcph/"),
    past: z.boolean().optional().describe("the group's past events instead, latest first"),
    cursor: z.string().min(1).optional().describe("the next page: nextCursor from the call before, with the same other flags"),
  }),
  uses: [getUpcomingGroupEvents, getPastGroupEvents],
  output: z.object({
    group: z.object({ id: z.string().min(1), urlname: z.string().min(1), url: z.string().min(1) }),
    events: z.array(eventOut),
    totalCount: z.number().nullable(),
    nextCursor: z.string().nullable(),
  }),
  run: async ({ group, past, cursor }, { call }) => {
    const urlname = urlnameOf(group);
    const now = new Date().toISOString();
    const g = past
      ? (await call(getPastGroupEvents, { urlname, beforeDateTime: now, after: cursor, first: PAGE_SIZE })).data.groupByUrlname
      : (await call(getUpcomingGroupEvents, { urlname, afterDateTime: now, after: cursor, first: PAGE_SIZE })).data.groupByUrlname;
    if (!g) inputFailure(`Meetup has no public group "${urlname}".`);
    const events = g.events.edges.map((x) => eventOf(x.node));
    return {
      group: { id: g.id, urlname: events[0]?.group?.urlname ?? urlname, url: events[0]?.group?.url ?? `https://www.meetup.com/${urlname}/` },
      events,
      totalCount: g.events.totalCount ?? null,
      nextCursor: g.events.pageInfo.hasNextPage && g.events.pageInfo.endCursor ? g.events.pageInfo.endCursor : null,
    };
  },
});
