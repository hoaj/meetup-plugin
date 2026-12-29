// The shared mapping of Meetup's events and groups, and the commands' own logic, from minimal answers (no request reaches Meetup).
import { describe, expect, test } from "bun:test";
import type { CommandCtx } from "../src/runtime/command";
import { Failure } from "../src/runtime/envelope";
import { dayBound, eventIdOf, eventOf, groupOf, localTime, urlnameOf, type Event, type MeetupEvent, type MeetupGroup } from "../src/lib/meetup";

type Out = { events: Event[]; nextCursor: string | null };
import eventSearch, { PAUSE } from "../src/commands/event-search";

PAUSE.ms = 0;
import groupEvents from "../src/commands/group-events";

const ev = (over: Partial<MeetupEvent> = {}): MeetupEvent => ({
  id: "317799598",
  title: "E",
  dateTime: "2027-01-07T17:30:00+01:00",
  endTime: "2027-01-07T19:30:00+01:00",
  eventUrl: "https://www.meetup.com/g/events/317799598/",
  eventType: "PHYSICAL",
  group: { id: "1", name: "G", urlname: "g", timezone: "Europe/Copenhagen" },
  ...over,
});
type Sent = { op: string; vars: Record<string, unknown> };
const ctx = (answers: Record<string, unknown>, sent: Sent[] = []): CommandCtx => ({
  call: (async (op: { name: string }, vars: Record<string, unknown>) => {
    sent.push({ op: op.name, vars });
    return answers[op.name];
  }) as CommandCtx["call"],
  session: { ids: {} },
  note: () => {},
});
const page = (nodes: MeetupEvent[], endCursor: string | null = null) => ({ pageInfo: { hasNextPage: endCursor !== null, endCursor }, totalCount: nodes.length, edges: nodes.map((node) => ({ node })) });
const place = { data: { result: [{ city: "Copenhagen", country: "dk", lat: 55.68, lon: 12.57, name: "Copenhagen, Denmark", timeZone: "Europe/Copenhagen" }] } };
const failsAsInput = async (p: Promise<unknown>) => {
  const e = await p.catch((x) => x);
  expect(e).toBeInstanceOf(Failure);
  expect((e as Failure).kind).toBe("input");
};

describe("eventOf", () => {
  test("keeps the event's own wall-clock time and gives UTC beside it", () => {
    const e = eventOf(ev());
    expect(e.start).toBe("2027-01-07T17:30:00");
    expect(e.startUtc).toBe("2027-01-07T16:30:00.000Z");
    expect(e.end).toBe("2027-01-07T19:30:00");
    expect(e.timezone).toBe("Europe/Copenhagen");
    expect(e.locationType).toBe("offline");
  });
  test("a UTC time becomes the group's local time", () => {
    expect(eventOf(ev({ dateTime: "2026-12-29T19:30:00Z", endTime: null })).start).toBe("2026-12-29T20:30:00");
  });
  test("an online event has no venue, though Meetup gives a made-up one", () => {
    const e = eventOf(ev({ eventType: "ONLINE", isOnline: true, venue: { name: "Online event", lat: -8.52, lon: 179.19 } }));
    expect(e.venue).toBeNull();
    expect(e.locationType).toBe("online");
  });
  test("no fee is free; a fee gives price and currency", () => {
    expect(eventOf(ev()).isFree).toBe(true);
    expect(eventOf(ev()).priceMin).toBe(0);
    const paid = eventOf(ev({ feeSettings: { amount: 75, currency: "dkk" } }));
    expect([paid.isFree, paid.priceMin, paid.priceMax, paid.currency]).toEqual([false, 75, 75, "DKK"]);
  });
  test("country code becomes a name, counts and hosts are kept, empty strings are null", () => {
    const e = eventOf(
      ev({
        venue: { name: "Bibliotek", address: "", city: "København", country: "dk", lat: 55.6, lon: 12.5 },
        going: { totalCount: 38 },
        waitlist: { totalCount: 2 },
        maxTickets: 0,
        eventHosts: [{ name: "A" }, { name: " " }],
        howToFindUs: "",
        series: { description: "Every week on Thursday" },
      }),
    );
    expect(e.venue).toMatchObject({ name: "Bibliotek", fullAddress: null, country: "Denmark", countryCode: "DK", latitude: 55.6 });
    expect([e.guestCount, e.waitlistCount, e.capacity]).toEqual([38, 2, null]);
    expect(e.hosts).toEqual([{ name: "A" }]);
    expect(e.howToFindUs).toBeNull();
    expect([e.recurring, e.seriesDescription]).toEqual([true, "Every week on Thursday"]);
  });
  test("a group with no ratings has no rating", () => {
    const e = eventOf(ev({ group: { id: "1", name: "G", urlname: "g", stats: { eventRatings: { average: 0, totalRatings: 0 } } } }));
    expect(e.group).toMatchObject({ rating: null, url: "https://www.meetup.com/g/" });
  });
});

describe("groupOf", () => {
  const g: MeetupGroup = {
    id: "1",
    name: "G",
    urlname: "g",
    link: "https://www.meetup.com/g",
    country: "dk",
    joinMode: "OPEN",
    socialNetworks: [
      { service: "FACEBOOK", url: "http://www.facebook.com/groups/x" },
      { service: "TWITTER", url: "http://" },
      { service: "OTHER", url: "" },
    ],
  };
  test("drops placeholder links and lowercases enums", () => {
    const out = groupOf(g);
    expect(out.socialLinks).toEqual([{ service: "facebook", url: "http://www.facebook.com/groups/x" }]);
    expect([out.joinMode, out.country, out.countryCode]).toEqual(["open", "Denmark", "DK"]);
  });
});

describe("addresses", () => {
  test("an event's id from its page or alone", () => {
    expect(eventIdOf("https://www.meetup.com/runcph/events/317799598/?eventOrigin=x")).toBe("317799598");
    expect(eventIdOf("meetup.com/runcph/events/qhxfgtyjcfbcc")).toBe("qhxfgtyjcfbcc");
    expect(eventIdOf("317799598")).toBe("317799598");
  });
  test("a group's name from its page, a localized page or alone", () => {
    expect(urlnameOf("https://www.meetup.com/runcph/events/?type=past")).toBe("runcph");
    expect(urlnameOf("meetup.com/da-DK/runcph/")).toBe("runcph");
    expect(urlnameOf("copenhagen_expat_meetup")).toBe("copenhagen_expat_meetup");
  });
  test("anything else is an input failure", () => {
    expect(() => eventIdOf("not an event!")).toThrow(Failure);
    expect(() => urlnameOf("https://www.meetup.com/")).toThrow(Failure);
  });
});

describe("times", () => {
  test("a day's bounds carry the zone's offset that day", () => {
    expect(dayBound("2027-01-10", "Europe/Copenhagen")).toBe("2027-01-10T00:00:00+01:00");
    expect(dayBound("2027-07-10", "Europe/Copenhagen", true)).toBe("2027-07-10T23:59:59+02:00");
    expect(dayBound("2027-01-10", "America/New_York")).toBe("2027-01-10T00:00:00-05:00");
    expect(dayBound("2027-01-10", null)).toBe("2027-01-10T00:00:00Z");
  });
  test("localTime keeps an offset time's wall clock when no zone is known", () => {
    expect(localTime("2027-01-07T17:30:00+01:00", null)).toBe("2027-01-07T17:30:00");
  });
});

describe("event search", () => {
  test("a city is looked up; dates become zoned bounds; search words switch to keyword search", async () => {
    const sent: Sent[] = [];
    const c = ctx({ getLocationSearch: place, eventSearchWithSeries: { data: { results: page([ev()], "Mg==") } } }, sent);
    const out = (await eventSearch.run({ city: "Copenhagen", query: "running", from: "2027-01-10", sort: "date" } as never, c)) as Out;
    expect(sent.map((s) => s.op)).toEqual(["getLocationSearch", "eventSearchWithSeries"]);
    expect(sent[1]!.vars).toMatchObject({ query: "running", lat: 55.68, startDateRange: "2027-01-10T00:00:00+01:00", sortField: "DATETIME" });
    expect(out.nextCursor).toBe("Mg==");
  });
  test("with --to it searches a day at a time: Meetup's cursor within a day, empty days skipped, null after the last", async () => {
    const sent: Sent[] = [];
    // day 10: two pages; day 11: none; day 12: one event
    const byDay: Record<string, unknown> = {
      "2027-01-10:": page([ev({ id: "a" })], "Mg=="),
      "2027-01-10:Mg==": page([ev({ id: "b" })]),
      "2027-01-11:": page([]),
      "2027-01-12:": page([ev({ id: "c" })]),
    };
    const c: CommandCtx = {
      ...ctx({}),
      call: (async (op: { name: string }, vars: Record<string, unknown>) => {
        sent.push({ op: op.name, vars });
        return { data: { result: byDay[`${String(vars.startDateRange).slice(0, 10)}:${vars.after ?? ""}`] } };
      }) as CommandCtx["call"],
    };
    const args = { near: "55.6,12.5", from: "2027-01-10", to: "2027-01-12" };
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 5; i++) {
      const out = (await eventSearch.run({ ...args, ...(cursor && { cursor }) } as never, c)) as Out;
      seen.push(...out.events.map((e) => e.id));
      if (!out.nextCursor) break;
      cursor = out.nextCursor;
    }
    expect(seen).toEqual(["a", "b", "c"]);
    expect(sent.map((s) => [String(s.vars.startDateRange).slice(0, 10), String(s.vars.endDateRange).slice(0, 10), s.vars.after ?? null])).toEqual([
      ["2027-01-10", "2027-01-10", null],
      ["2027-01-10", "2027-01-10", "Mg=="],
      ["2027-01-11", "2027-01-11", null],
      ["2027-01-12", "2027-01-12", null],
    ]);
    expect(sent[0]!.vars).toMatchObject({ startDateRange: "2027-01-10T00:00:00Z[UTC]", endDateRange: "2027-01-10T23:59:59Z[UTC]" });
  });
  test("a long run of empty days ends the call with no events and a cursor to the next day", async () => {
    const sent: Sent[] = [];
    const c = ctx({ recommendedEventsWithSeries: { data: { result: page([]) } } }, sent);
    const out = (await eventSearch.run({ near: "55.6,12.5", from: "2027-01-01", to: "2027-12-31" } as never, c)) as Out;
    expect([sent.length, out.events.length]).toEqual([31, 0]);
    const next = (await eventSearch.run({ near: "55.6,12.5", from: "2027-01-01", to: "2027-12-31", cursor: out.nextCursor } as never, c)) as Out;
    expect(String(sent[31]!.vars.startDateRange).slice(0, 10)).toBe("2027-02-01");
    expect(next.nextCursor).not.toBeNull();
  });
  test("a cursor this search did not give is an input failure", async () => {
    await failsAsInput(eventSearch.run({ near: "55.6,12.5", from: "2027-01-10", to: "2027-01-12", cursor: "Mg==" } as never, ctx({})));
  });
  test("without search words it asks for events near the place, with zone-named bounds", async () => {
    const sent: Sent[] = [];
    const c = ctx({ recommendedEventsWithSeries: { data: { result: page([ev({ going: { totalCount: 3 } }), ev({ id: "2", going: { totalCount: 30 } })]) } } }, sent);
    const out = (await eventSearch.run({ near: "55.6,12.5", from: "2027-01-10", minGoing: 10, type: "online" } as never, c)) as Out;
    expect(sent.map((s) => s.op)).toEqual(["recommendedEventsWithSeries"]);
    expect(sent[0]!.vars).toMatchObject({ lat: 55.6, lon: 12.5, startDateRange: "2027-01-10T00:00:00Z[UTC]", eventType: "ONLINE", sortField: "RELEVANCE" });
    expect(out.events.map((e) => e.id)).toEqual(["2"]);
    expect(out.nextCursor).toBeNull();
  });
  test("--country picks the place in that country, or says which it knows", async () => {
    const c = ctx({ getLocationSearch: place });
    await failsAsInput(eventSearch.run({ city: "Copenhagen", country: "se" } as never, c));
    await failsAsInput(eventSearch.run({} as never, c));
    await failsAsInput(eventSearch.run({ city: "x", near: "1,2" } as never, c));
  });
});

describe("group events", () => {
  test("an unknown group is an input failure; --past asks for the past ones", async () => {
    const sent: Sent[] = [];
    await failsAsInput(groupEvents.run({ group: "nope" } as never, ctx({ getUpcomingGroupEvents: { data: { groupByUrlname: null } } })));
    const c = ctx({ getPastGroupEvents: { data: { groupByUrlname: { id: "1", events: page([ev()]) } } } }, sent);
    const out = (await groupEvents.run({ group: "https://www.meetup.com/g/", past: true } as never, c)) as Out;
    expect(sent[0]!.op).toBe("getPastGroupEvents");
    expect(sent[0]!.vars).toMatchObject({ urlname: "g" });
    expect(out.events).toHaveLength(1);
  });
});
