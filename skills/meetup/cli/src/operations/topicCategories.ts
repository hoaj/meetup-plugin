// Meetup's categories. The find page has them written into its script; the CLI asks the API, which gives the same ids,
// so a new or renamed category reaches the CLI (and the daily check) without a release.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "topicCategories",
  effect: "read",
  graphql: `query topicCategories {
  topicCategories { edges { node { id name urlkey } } }
}`,
  variables: z.object({}),
  response: z.object({
    data: z.object({
      topicCategories: z.object({ edges: z.array(z.object({ node: z.object({ id: z.string().min(1), name: z.string().min(1), urlkey: z.string().min(1) }) })).min(1) }),
    }),
  }),
});
