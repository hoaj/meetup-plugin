---
name: meetup
description: "Use when the user asks for public events or groups on Meetup (meetup.com): events in a city or near a point, by search words, category (technology, sports, social…), type (in person, online, hybrid), dates, distance or how many are going; one event with its venue, price, hosts, topics and RSVP counts; a group's profile (members, rating, organizer, links) or its upcoming and past events; or groups that match search words. Read only."
---
<!-- version: 0.1.2 -->

# meetup

- `bin/meetup` (`bin/meetup.exe` on Windows) in this skill's folder is a CLI for https://www.meetup.com; below, `meetup` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `meetup-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `meetup category list` |  | Meetup's categories, for --category of event search and group search |
| `meetup event search` | `[--city <city>]` a place name, e.g. Copenhagen, "Austin, TX" or Berlin<br>`[--country <country>]` with --city: the country's two-letter code, e.g. dk, us, de, when the name is in several<br>`[--near <near>]` a point as latitude,longitude, instead of --city, e.g. 56.157,10.211<br>`[--query <query>]` search words, e.g. python, running or board games<br>`[--category <category>]` one of Meetup's categories, by name, slug or id: technology, sports-fitness, "Social Activities", 546 (category list gives them all)<br>`[--type <physical\|online\|hybrid>]` physical (in person), online or hybrid<br>`[--from <from>]` first day, YYYY-MM-DD, in the place's own time (default: now)<br>`[--to <to>]` last day, YYYY-MM-DD, in the place's own time; the search then goes a day at a time, so a series' every date is in<br>`[--radius <n>]` how far from the place, in miles as Meetup counts (Meetup's default is about 50)<br>`[--min-going <n>]` only events with at least this many going<br>`[--sort <relevance\|date>]` relevance (default) or date, soonest first<br>`[--cursor <cursor>]` the next page: nextCursor from the call before, with the same other flags | Public Meetup events in a city or near a point, 100 a page, optionally by search words, category, type, dates, distance or a least number going; most relevant or soonest first. With --to, a day at a time: every event of the period, also each date of a series, soonest day first |
| `meetup event show` | `--id <id>` the event's id or page, e.g. 317799598 or https://www.meetup.com/runcph/events/317799598/ | One public Meetup event: its time, place, price, group, hosts, topics and how many are going |
| `meetup group events` | `--group <group>` the group's name in its address or its page, e.g. runcph or https://www.meetup.com/runcph/<br>`[--past]` the group's past events instead, latest first<br>`[--cursor <cursor>]` the next page: nextCursor from the call before, with the same other flags | A public Meetup group's events, 100 a page: upcoming soonest first, or with --past the ones before now, latest first |
| `meetup group search` | `--query <query>` search words, e.g. running, python or expats<br>`[--city <city>]` a place name, e.g. Copenhagen, "Austin, TX" or Berlin<br>`[--country <country>]` with --city: the country's two-letter code, e.g. dk, us, de, when the name is in several<br>`[--near <near>]` a point as latitude,longitude, instead of --city, e.g. 56.157,10.211<br>`[--category <category>]` one of Meetup's categories, by name, slug or id: technology, sports-fitness, "Social Activities", 546 (category list gives them all)<br>`[--radius <n>]` how far from the place, in miles as Meetup counts<br>`[--cursor <cursor>]` the next page: nextCursor from the call before, with the same other flags | Public Meetup groups in a city or near a point that match search words, 100 a page, optionally in one category or within a distance |
| `meetup group show` | `--group <group>` the group's name in its address or its page, e.g. runcph or https://www.meetup.com/runcph/ | One public Meetup group: where it is, when it was founded, members, rating, category, topics, organizer, links and how many events it has |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/meetup` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `meetup-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `meetup help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `meetup-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `meetup-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `meetup-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `meetup check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
<!-- never:start -->
- RSVPing to an event or changing an RSVP: the user decides that on Meetup. The CLI never sends `GraphQL rsvpToEvent`; the user does it on the site.
- RSVPing to an event or changing an RSVP: the user decides that on Meetup. The CLI never sends `GraphQL openEventRsvps`; the user does it on the site.
- RSVPing to an event or changing an RSVP: the user decides that on Meetup. The CLI never sends `GraphQL closeEventRsvps`; the user does it on the site.
- Joining a group or changing a membership: the user decides that on Meetup. The CLI never sends `GraphQL joinGroup`; the user does it on the site.
- Joining a group or changing a membership: the user decides that on Meetup. The CLI never sends `GraphQL markGroupMemberAsActive`; the user does it on the site.
- Joining a group or changing a membership: the user decides that on Meetup. The CLI never sends `GraphQL updateGroupMemberRole`; the user does it on the site.
- Sending a message or an email to members: the plugin never writes to people. The CLI never sends `GraphQL sendMemberEmail`; the user does it on the site.
- Paying for an event or a subscription: the user always pays on Meetup. The CLI never sends `GraphQL createEventFeeOrder`; the user does it on the site.
- Paying for an event or a subscription: the user always pays on Meetup. The CLI never sends `GraphQL captureEventFeePayment`; the user does it on the site.
- Paying for an event or a subscription: the user always pays on Meetup. The CLI never sends `GraphQL cancelOrganizerSubscription`; the user does it on the site.
- Paying for an event or a subscription: the user always pays on Meetup. The CLI never sends `GraphQL updateOrganizerSubscription`; the user does it on the site.
- Paying for an event or a subscription: the user always pays on Meetup. The CLI never sends `GraphQL unpauseStripeMemberSubscription`; the user does it on the site.
- Paying for an event or a subscription: the user always pays on Meetup. The CLI never sends `GraphQL saveSubscriptionCancelReasons`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL saveUnifiedEvent`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL unsaveUnifiedEvent`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL publishEventDraft`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL announceEvent`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL deleteEvent`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL featureEvent`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL unfeatureEvent`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL updateGroup`; the user does it on the site.
- Creating, editing or deleting an event or a group: only organizers do that, on Meetup. The CLI never sends `GraphQL generateGroupEventUploadUrl`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL login`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL loginWithThirdPartyService`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL refreshTokensMutation`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL registerMemberWithEmail`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL registerMemberWithThirdPartyService`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL sendForgotPasswordEmail`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL resendVerificationCode`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL checkSiftVerificationCode`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL reverifyMember`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL acceptTerms`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL generateMemberProfilePhotoUploadUrl`; the user does it on the site.
- Signing in, signing up or changing an account: the plugin has no account. The CLI never sends `GraphQL removeMemberPhotos`; the user does it on the site.
- Posting feedback, a report or a survey answer: the plugin never writes on Meetup. The CLI never sends `GraphQL reportAbuse`; the user does it on the site.
- Posting feedback, a report or a survey answer: the plugin never writes on Meetup. The CLI never sends `GraphQL submitFeedback`; the user does it on the site.
- Posting feedback, a report or a survey answer: the plugin never writes on Meetup. The CLI never sends `GraphQL updateFeedback`; the user does it on the site.
- Posting feedback, a report or a survey answer: the plugin never writes on Meetup. The CLI never sends `GraphQL suppressFeedback`; the user does it on the site.
- Posting feedback, a report or a survey answer: the plugin never writes on Meetup. The CLI never sends `GraphQL respondToSentimentSurvey`; the user does it on the site.
- Posting feedback, a report or a survey answer: the plugin never writes on Meetup. The CLI never sends `GraphQL recordMemberAction`; the user does it on the site.
- Reading an event's list of attendees: the plugin never collects members. The CLI never sends `GraphQL getEventByIdForAttendees`; the user does it on the site.
- Reading an event's list of attendees: the plugin never collects members. The CLI never sends `/*/events/*/attendees*`; the user does it on the site.
- Reading a group's list of members: the plugin never collects members. The CLI never sends `/*/members*`; the user does it on the site.
- Reading a member's profile: the plugin never collects members. The CLI never sends `/members/*`; the user does it on the site.
- Meetup's robots.txt asks robots to keep out of /api/. The CLI never sends `/api/*`; the user does it on the site.
- Meetup's robots.txt asks robots to keep out of /meetup_api. The CLI never sends `/meetup_api*`; the user does it on the site.
<!-- never:end -->
