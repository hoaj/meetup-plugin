// From captures/group-show/groupHome.shape.json: one group's page, by the name in its address.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { group, GROUP_FIELDS } from "../lib/meetup";

export default defineOperation({
  name: "groupHome",
  effect: "read",
  graphql: `query groupHome($urlname: String!) {
  groupByUrlname(urlname: $urlname) {
    ${GROUP_FIELDS}
    activeTopics { name }
    past: events(filter: { status: [PAST] }, first: 1) { totalCount }
  }
}`,
  variables: z.object({ urlname: z.string().min(1) }),
  // null: no group has that name
  response: z.object({
    data: z.object({
      groupByUrlname: group
        .extend({
          activeTopics: z.array(z.object({ name: z.string() })).nullish(),
          past: z.object({ totalCount: z.number() }).nullish(),
        })
        .nullable(),
    }),
  }),
  needs: { urlname: { from: "groupSearch", pick: (r) => r.data.results.edges[0]?.node.urlname } },
});
