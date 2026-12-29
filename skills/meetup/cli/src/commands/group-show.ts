import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import groupHome from "../operations/groupHome";
import { groupOf, groupOut, urlnameOf } from "../lib/meetup";

export default defineCommand({
  name: "group show",
  summary: "One public Meetup group: where it is, when it was founded, members, rating, category, topics, organizer, links and how many events it has",
  args: z.object({
    group: z.string().min(1).describe("the group's name in its address or its page, e.g. runcph or https://www.meetup.com/runcph/"),
  }),
  uses: [groupHome],
  output: groupOut.extend({ topics: z.array(z.string()), pastEventCount: z.number().nullable() }),
  run: async ({ group }, { call }) => {
    const urlname = urlnameOf(group);
    const g = (await call(groupHome, { urlname })).data.groupByUrlname;
    if (!g) inputFailure(`Meetup has no public group "${urlname}".`);
    return { ...groupOf(g), topics: (g.activeTopics ?? []).map((t) => t.name), pastEventCount: g.past?.totalCount ?? null };
  },
});
