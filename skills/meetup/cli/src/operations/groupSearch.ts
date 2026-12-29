// From captures/group-search/groupSearch.shape.json: groups near a point that match search words.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { connection, group, GROUP_FIELDS, PAGE_SIZE } from "../lib/meetup";

export default defineOperation({
  name: "groupSearch",
  effect: "read",
  graphql: `query groupSearch($first: Int, $after: String, $query: String!, $lat: Float!, $lon: Float!, $radius: Float, $topicCategoryId: ID) {
  results: groupSearch(first: $first, after: $after, filter: { query: $query, lat: $lat, lon: $lon, radius: $radius, topicCategoryId: $topicCategoryId }) {
    pageInfo { hasNextPage endCursor }
    totalCount
    edges { node { ${GROUP_FIELDS} } }
  }
}`,
  variables: z.object({
    first: z.number().int().positive(),
    after: z.string().min(1).optional(),
    query: z.string().min(1),
    lat: z.number(),
    lon: z.number(),
    radius: z.number().positive().optional(),
    topicCategoryId: z.string().min(1).optional(),
  }),
  response: z.object({ data: z.object({ results: connection(group) }) }),
  needs: {
    first: { value: PAGE_SIZE },
    query: { value: "running" },
    lat: { from: "getLocationSearch", pick: (r) => r.data.result[0]?.lat },
    lon: { from: "getLocationSearch", pick: (r) => r.data.result[0]?.lon },
  },
});
