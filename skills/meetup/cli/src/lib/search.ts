// What event search and group search share: the place (a city by name, or a point) and the category.
import { z } from "zod";
import { inputFailure } from "../runtime/command";
import type { Call } from "../runtime/command";
import getLocationSearch from "../operations/getLocationSearch";
import topicCategories from "../operations/topicCategories";
import { countryName, fold } from "./meetup";

export const nearArg = z
  .string()
  .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/, "latitude,longitude, e.g. 55.676,12.568")
  .optional()
  .describe("a point as latitude,longitude, instead of --city, e.g. 56.157,10.211");

export const categoryArg = z
  .string()
  .min(1)
  .optional()
  .describe("one of Meetup's categories, by name, slug or id: technology, sports-fitness, \"Social Activities\", 546 (category list gives them all)");

export const typeArg = z.enum(["physical", "online", "hybrid"]).optional().describe("physical (in person), online or hybrid");

export const placeOut = z.object({
  name: z.string().nullable(),
  city: z.string().nullable(),
  countryCode: z.string().nullable(),
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string().nullable(),
});
export type Place = z.infer<typeof placeOut>;

export async function placeOf(a: { city?: string; country?: string; near?: string }, call: Call): Promise<Place> {
  if (!a.city === !a.near) inputFailure("Give --city or --near, one of them.");
  if (a.near) {
    const [lat, lon] = a.near.split(",").map(Number);
    if (Math.abs(lat!) > 90 || Math.abs(lon!) > 180) inputFailure(`--near ${a.near} is no point on Earth: give latitude,longitude.`);
    return { name: null, city: null, countryCode: null, latitude: lat!, longitude: lon!, timezone: null };
  }
  const found = (await call(getLocationSearch, { query: a.city! })).data.result;
  const want = a.country?.toLowerCase();
  const p = want ? found.find((x) => x.country?.toLowerCase() === want) : found[0];
  if (!p) {
    const where = want ? ` in ${countryName(want) ?? want.toUpperCase()}` : "";
    const others = found.slice(0, 5).map((x) => x.name).filter(Boolean).join("; ");
    inputFailure(`Meetup knows no place "${a.city}"${where}${others ? `; it knows: ${others}` : ""}. Give another name, --country, or --near latitude,longitude.`);
  }
  return {
    name: p.name ?? null,
    city: p.city ?? null,
    countryCode: p.country ? p.country.toUpperCase() : null,
    latitude: p.lat,
    longitude: p.lon,
    timezone: p.timeZone ?? null,
  };
}

export async function categoryOf(input: string, call: Call): Promise<{ id: string; name: string }> {
  const all = (await call(topicCategories, {})).data.topicCategories.edges.map((e) => e.node);
  const want = fold(input);
  const c = all.find((x) => x.id === input.trim() || fold(x.name) === want || fold(x.urlkey) === want);
  if (!c) return inputFailure(`Meetup has no category "${input}": give one of ${all.map((x) => x.urlkey).join(", ")}.`);
  return { id: c.id, name: c.name };
}
