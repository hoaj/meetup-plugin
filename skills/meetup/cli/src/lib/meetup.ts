// What Meetup's event and group answers share: the GraphQL selections every Operation asks for, their Zod shapes, and
// the flat `Event` and `Group` every command prints (named as luma-plugin names the same things).
import { z } from "zod";
import { inputFailure } from "../runtime/command";

/** Events or groups a page of a list asks for (Meetup gives up to 100). */
export const PAGE_SIZE = 100;

/** The group fields every event carries. Attendee and member lists are never asked for. */
const GROUP_OF_EVENT = `group { id name urlname link timezone city country isPrivate
      stats { memberCounts { all } eventRatings { average totalRatings } } topicCategory { name } }`;

/** One event, as every list and the event page give it. */
export const EVENT_FIELDS = `id title description dateTime endTime eventUrl eventType status isOnline maxTickets howToFindUs createdTime
    venue { name address city state country postalCode lat lon }
    feeSettings { amount currency }
    going { totalCount }
    waitlist: rsvps(filter: { rsvpStatus: [WAITLIST] }) { totalCount }
    rsvpSettings { rsvpsClosed }
    topics { edges { node { name } } }
    featuredEventPhoto { highResUrl }
    eventHosts { name }
    series { description }
    ${GROUP_OF_EVENT}`;

/** One group, as group search and the group page give it. */
export const GROUP_FIELDS = `id name urlname link description city state country lat lon timezone foundedDate isPrivate joinMode
    stats { memberCounts { all } eventRatings { average totalRatings } }
    topicCategory { name }
    organizer { name }
    proNetwork { name }
    socialNetworks { service url }
    keyGroupPhoto { highResUrl }
    upcoming: events(filter: { status: [ACTIVE] }, first: 1) { totalCount }`;

const text = z.string().nullish();
const count = z.object({ totalCount: z.number() }).nullish();
const stats = z
  .object({
    memberCounts: z.object({ all: z.number().nullish() }).nullish(),
    eventRatings: z.object({ average: z.number().nullish(), totalRatings: z.number().nullish() }).nullish(),
  })
  .nullish();

export const event = z.object({
  id: z.string().min(1),
  title: z.string(),
  description: text,
  dateTime: z.string().min(1),
  endTime: text,
  eventUrl: z.string().min(1),
  eventType: text,
  status: text,
  isOnline: z.boolean().nullish(),
  maxTickets: z.number().nullish(),
  howToFindUs: text,
  createdTime: text,
  venue: z
    .object({ name: text, address: text, city: text, state: text, country: text, postalCode: text, lat: z.number().nullish(), lon: z.number().nullish() })
    .nullish(),
  feeSettings: z.object({ amount: z.number().nullish(), currency: text }).nullish(),
  going: count,
  waitlist: count,
  rsvpSettings: z.object({ rsvpsClosed: z.boolean().nullish() }).nullish(),
  topics: z.object({ edges: z.array(z.object({ node: z.object({ name: z.string() }) })) }).nullish(),
  featuredEventPhoto: z.object({ highResUrl: text }).nullish(),
  eventHosts: z.array(z.object({ name: text })).nullish(),
  series: z.object({ description: text }).nullish(),
  group: z
    .object({
      id: z.string().min(1),
      name: z.string(),
      urlname: z.string().min(1),
      link: text,
      timezone: text,
      city: text,
      country: text,
      isPrivate: z.boolean().nullish(),
      stats,
      topicCategory: z.object({ name: text }).nullish(),
    })
    .nullish(),
});
export type MeetupEvent = z.infer<typeof event>;

export const group = z.object({
  id: z.string().min(1),
  name: z.string(),
  urlname: z.string().min(1),
  link: text,
  description: text,
  city: text,
  state: text,
  country: text,
  lat: z.number().nullish(),
  lon: z.number().nullish(),
  timezone: text,
  foundedDate: text,
  isPrivate: z.boolean().nullish(),
  joinMode: text,
  stats,
  topicCategory: z.object({ name: text }).nullish(),
  organizer: z.object({ name: text }).nullish(),
  proNetwork: z.object({ name: text }).nullish(),
  socialNetworks: z.array(z.object({ service: text, url: text })).nullish(),
  keyGroupPhoto: z.object({ highResUrl: text }).nullish(),
  upcoming: count,
});
export type MeetupGroup = z.infer<typeof group>;

/** A page of a GraphQL connection. */
export const connection = <T extends z.ZodTypeAny>(node: T) =>
  z.object({
    pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: text }),
    totalCount: z.number().nullish(),
    edges: z.array(z.object({ node })),
  });

const handle = (s: string | null | undefined) => (s && s.trim() !== "" ? s.trim() : null);

const regions = new Intl.DisplayNames(["en"], { type: "region" });
/** `dk` → `Denmark`; null for no code or one Intl does not know. */
export function countryName(code: string | null | undefined): string | null {
  const c = handle(code)?.toUpperCase();
  if (!c || !/^[A-Z]{2}$/.test(c)) return null;
  try {
    const name = regions.of(c);
    return name && name !== c ? name : null;
  } catch {
    return null;
  }
}

/** A UTC instant (or one with an offset) as the wall-clock time in `zone`, `2027-01-07T17:30:00`. */
export function localTime(at: string, zone: string | null | undefined): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return at;
  // Meetup gives most times with the event's own offset: keep its wall-clock part
  if (!zone && /[+-]\d{2}:\d{2}$/.test(at)) return at.slice(0, 19);
  if (!zone) return d.toISOString().slice(0, 19);
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
        .formatToParts(d)
        .map((p) => [p.type, p.value]),
    );
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
  } catch {
    return at.slice(0, 19);
  }
}

/** The offset of `zone` at `utc`, as `+01:00`. */
function offsetOf(zone: string, utc: Date): string {
  const local = localTime(utc.toISOString(), zone);
  const minutes = Math.round((Date.parse(local + "Z") - utc.getTime()) / 60000);
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/** The start (or, with `end`, the last second) of day `YYYY-MM-DD` in `zone`, as `2027-01-10T00:00:00+01:00`. */
export function dayBound(day: string, zone: string | null, end = false): string {
  const clock = end ? "23:59:59" : "00:00:00";
  if (!zone) return `${day}T${clock}Z`;
  return `${day}T${clock}${offsetOf(zone, new Date(`${day}T12:00:00Z`))}`;
}

const LOCATION_TYPES: Record<string, string> = { PHYSICAL: "offline", ONLINE: "online", HYBRID: "hybrid" };

export const groupRefOut = z.object({
  id: z.string().min(1),
  name: z.string(),
  urlname: z.string().min(1),
  url: z.string().min(1),
  city: z.string().nullable(),
  countryCode: z.string().nullable(),
  timezone: z.string().nullable(),
  isPrivate: z.boolean().nullable(),
  memberCount: z.number().nullable(),
  rating: z.number().nullable(),
  ratingCount: z.number().nullable(),
  category: z.string().nullable(),
});

const groupUrl = (urlname: string, link: string | null | undefined) => handle(link) ?? `https://www.meetup.com/${urlname}/`;
const rating = (s: z.infer<typeof stats>) => {
  const n = s?.eventRatings?.totalRatings ?? null;
  return { rating: n ? (s?.eventRatings?.average ?? null) : null, ratingCount: n };
};

export const eventOut = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  name: z.string(),
  description: z.string().nullable(),
  start: z.string().min(1),
  end: z.string().nullable(),
  startUtc: z.string().min(1),
  endUtc: z.string().nullable(),
  timezone: z.string().nullable(),
  locationType: z.string().nullable(),
  status: z.string().nullable(),
  venue: z
    .object({
      name: z.string().nullable(),
      fullAddress: z.string().nullable(),
      city: z.string().nullable(),
      region: z.string().nullable(),
      country: z.string().nullable(),
      countryCode: z.string().nullable(),
      postalCode: z.string().nullable(),
      latitude: z.number().nullable(),
      longitude: z.number().nullable(),
    })
    .nullable(),
  howToFindUs: z.string().nullable(),
  group: groupRefOut.nullable(),
  hosts: z.array(z.object({ name: z.string() })),
  topics: z.array(z.string()),
  isFree: z.boolean(),
  priceMin: z.number().nullable(),
  priceMax: z.number().nullable(),
  currency: z.string().nullable(),
  guestCount: z.number().nullable(),
  waitlistCount: z.number().nullable(),
  capacity: z.number().nullable(),
  rsvpsClosed: z.boolean().nullable(),
  recurring: z.boolean(),
  seriesDescription: z.string().nullable(),
  coverUrl: z.string().nullable(),
  createdAt: z.string().nullable(),
});
export type Event = z.infer<typeof eventOut>;

const iso = (at: string | null | undefined) => {
  const d = at ? new Date(at) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
};

export function eventOf(e: MeetupEvent): Event {
  const g = e.group;
  const zone = handle(g?.timezone);
  const v = e.venue;
  // An online event gives a made-up venue ("Online event" at a point in the Pacific)
  const online = e.eventType === "ONLINE" || (e.isOnline === true && e.eventType !== "HYBRID");
  const fee = e.feeSettings;
  const price = typeof fee?.amount === "number" ? fee.amount : null;
  const startUtc = iso(e.dateTime) ?? e.dateTime;
  const endUtc = iso(e.endTime);
  return {
    id: e.id,
    url: e.eventUrl,
    name: e.title,
    description: handle(e.description),
    start: localTime(e.dateTime, zone),
    end: e.endTime ? localTime(e.endTime, zone) : null,
    startUtc,
    endUtc,
    timezone: zone,
    locationType: e.eventType ? (LOCATION_TYPES[e.eventType] ?? e.eventType.toLowerCase()) : null,
    status: e.status ? e.status.toLowerCase() : null,
    venue:
      v && !online
        ? {
            name: handle(v.name),
            fullAddress: handle(v.address),
            city: handle(v.city),
            region: handle(v.state),
            country: countryName(v.country),
            countryCode: handle(v.country)?.toUpperCase() ?? null,
            postalCode: handle(v.postalCode),
            latitude: v.lat ?? null,
            longitude: v.lon ?? null,
          }
        : null,
    howToFindUs: handle(e.howToFindUs),
    group: g
      ? {
          id: g.id,
          name: g.name,
          urlname: g.urlname,
          url: groupUrl(g.urlname, g.link),
          city: handle(g.city),
          countryCode: handle(g.country)?.toUpperCase() ?? null,
          timezone: zone,
          isPrivate: g.isPrivate ?? null,
          memberCount: g.stats?.memberCounts?.all ?? null,
          ...rating(g.stats),
          category: handle(g.topicCategory?.name),
        }
      : null,
    hosts: (e.eventHosts ?? []).flatMap((h) => (handle(h.name) ? [{ name: handle(h.name)! }] : [])),
    topics: (e.topics?.edges ?? []).map((t) => t.node.name),
    isFree: !fee,
    priceMin: fee ? price : 0,
    priceMax: fee ? price : 0,
    currency: handle(fee?.currency)?.toUpperCase() ?? null,
    guestCount: e.going?.totalCount ?? null,
    waitlistCount: e.waitlist?.totalCount ?? null,
    capacity: e.maxTickets ? e.maxTickets : null,
    rsvpsClosed: e.rsvpSettings?.rsvpsClosed ?? null,
    recurring: !!e.series,
    seriesDescription: handle(e.series?.description),
    coverUrl: handle(e.featuredEventPhoto?.highResUrl),
    createdAt: iso(e.createdTime),
  };
}

export const groupOut = z.object({
  id: z.string().min(1),
  name: z.string(),
  urlname: z.string().min(1),
  url: z.string().min(1),
  description: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  country: z.string().nullable(),
  countryCode: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  timezone: z.string().nullable(),
  founded: z.string().nullable(),
  isPrivate: z.boolean().nullable(),
  joinMode: z.string().nullable(),
  memberCount: z.number().nullable(),
  rating: z.number().nullable(),
  ratingCount: z.number().nullable(),
  category: z.string().nullable(),
  organizer: z.string().nullable(),
  proNetwork: z.string().nullable(),
  socialLinks: z.array(z.object({ service: z.string(), url: z.string() })),
  upcomingEventCount: z.number().nullable(),
  image: z.string().nullable(),
});
export type Group = z.infer<typeof groupOut>;

/** A social link Meetup's form left at its placeholder (`http://`) is no link. */
const realUrl = (u: string | null | undefined) => {
  const s = handle(u);
  return s && /^https?:\/\/[^/\s]+\.[^/\s]+/.test(s) ? s : null;
};

export function groupOf(g: MeetupGroup): Group {
  return {
    id: g.id,
    name: g.name,
    urlname: g.urlname,
    url: groupUrl(g.urlname, g.link),
    description: handle(g.description),
    city: handle(g.city),
    region: handle(g.state),
    country: countryName(g.country),
    countryCode: handle(g.country)?.toUpperCase() ?? null,
    latitude: g.lat ?? null,
    longitude: g.lon ?? null,
    timezone: handle(g.timezone),
    founded: iso(g.foundedDate),
    isPrivate: g.isPrivate ?? null,
    joinMode: g.joinMode ? g.joinMode.toLowerCase() : null,
    memberCount: g.stats?.memberCounts?.all ?? null,
    ...rating(g.stats),
    category: handle(g.topicCategory?.name),
    organizer: handle(g.organizer?.name),
    proNetwork: handle(g.proNetwork?.name),
    socialLinks: (g.socialNetworks ?? []).flatMap((s) => {
      const url = realUrl(s.url);
      return url ? [{ service: (handle(s.service) ?? "other").toLowerCase(), url }] : [];
    }),
    upcomingEventCount: g.upcoming?.totalCount ?? null,
    image: handle(g.keyGroupPhoto?.highResUrl),
  };
}

/** `https://www.meetup.com/runcph/events/317799598/?eventOrigin=x`, `meetup.com/runcph/events/317799598` or a bare id → `317799598`. */
export function eventIdOf(input: string): string {
  const s = input.trim();
  const m = s.match(/\/events\/([A-Za-z0-9]+)/);
  if (m) return m[1]!;
  if (/^[A-Za-z0-9]+$/.test(s)) return s;
  return inputFailure(`"${input}" is not a Meetup event: give its id (317799598) or its page (https://www.meetup.com/<group>/events/<id>/).`);
}

/** `https://www.meetup.com/runcph/`, `meetup.com/runcph/events/` or a bare `runcph` → `runcph`. */
export function urlnameOf(input: string): string {
  const s = input.trim().replace(/^https?:\/\//, "").replace(/[?#].*$/, "");
  const parts = s.split("/").filter(Boolean);
  if (/^(www\.)?meetup\.com$/i.test(parts[0] ?? "")) parts.shift();
  // a localized page: meetup.com/da-DK/runcph/
  if (/^[a-z]{2}-[A-Z]{2}$/.test(parts[0] ?? "")) parts.shift();
  const name = parts[0];
  if (name && /^[A-Za-z0-9_-]+$/.test(name)) return name;
  return inputFailure(`"${input}" is not a Meetup group: give its name in the address (runcph) or its page (https://www.meetup.com/runcph/).`);
}

export const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
