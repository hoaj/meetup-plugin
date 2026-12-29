// From captures/event-search/getLocationSearch.shape.json: a place name to its point and time zone.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "getLocationSearch",
  effect: "read",
  graphql: `query getLocationSearch($query: String) {
  result: locationSearch(query: $query) { city country lat lon name state timeZone }
}`,
  variables: z.object({ query: z.string().min(1) }),
  response: z.object({
    data: z.object({
      result: z.array(
        z.object({
          city: z.string().nullish(),
          country: z.string().nullish(),
          lat: z.number(),
          lon: z.number(),
          name: z.string().nullish(),
          state: z.string().nullish(),
          timeZone: z.string().nullish(),
        }),
      ),
    }),
  }),
  needs: { query: { value: "Copenhagen" } },
});
