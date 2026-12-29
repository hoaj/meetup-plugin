import { z } from "zod";
import { defineCommand } from "../runtime/command";
import topicCategories from "../operations/topicCategories";

export default defineCommand({
  name: "category list",
  summary: "Meetup's categories, for --category of event search and group search",
  args: z.object({}),
  uses: [topicCategories],
  output: z.object({ categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), slug: z.string().min(1) })).min(1) }),
  run: async (_args, { call }) => ({
    categories: (await call(topicCategories, {})).data.topicCategories.edges.map(({ node }) => ({ id: node.id, name: node.name, slug: node.urlkey })),
  }),
});
