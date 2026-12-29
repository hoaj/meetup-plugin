// The site this CLI skill wraps. Written by add-skill, then edited by the agent from the Capture.
// Never store personal data.
import { defineSite, type Auth } from "./runtime/site";

// Every GraphQL mutation Meetup's pages carry (their scripts, December 2026). The plugin only reads public events
// and groups: it never acts for anyone on Meetup.
const mutations: Record<string, string[]> = {
  "RSVPing to an event or changing an RSVP: the user decides that on Meetup": ["rsvpToEvent", "openEventRsvps", "closeEventRsvps"],
  "Joining a group or changing a membership: the user decides that on Meetup": ["joinGroup", "markGroupMemberAsActive", "updateGroupMemberRole"],
  "Sending a message or an email to members: the plugin never writes to people": ["sendMemberEmail"],
  "Paying for an event or a subscription: the user always pays on Meetup": [
    "createEventFeeOrder",
    "captureEventFeePayment",
    "cancelOrganizerSubscription",
    "updateOrganizerSubscription",
    "unpauseStripeMemberSubscription",
    "saveSubscriptionCancelReasons",
  ],
  "Creating, editing or deleting an event or a group: only organizers do that, on Meetup": [
    "saveUnifiedEvent",
    "unsaveUnifiedEvent",
    "publishEventDraft",
    "announceEvent",
    "deleteEvent",
    "featureEvent",
    "unfeatureEvent",
    "updateGroup",
    "generateGroupEventUploadUrl",
  ],
  "Signing in, signing up or changing an account: the plugin has no account": [
    "login",
    "loginWithThirdPartyService",
    "refreshTokensMutation",
    "registerMemberWithEmail",
    "registerMemberWithThirdPartyService",
    "sendForgotPasswordEmail",
    "resendVerificationCode",
    "checkSiftVerificationCode",
    "reverifyMember",
    "acceptTerms",
    "generateMemberProfilePhotoUploadUrl",
    "removeMemberPhotos",
  ],
  "Posting feedback, a report or a survey answer: the plugin never writes on Meetup": [
    "reportAbuse",
    "submitFeedback",
    "updateFeedback",
    "suppressFeedback",
    "respondToSentimentSurvey",
    "recordMemberAction",
  ],
};

export default defineSite({
  plugin: "meetup",
  skill: "meetup",
  repo: "hoaj/meetup-plugin",
  version: "0.1.0",
  generatedWith: "0.36.0",
  origin: "https://www.meetup.com",
  graphqlPath: "/gql2",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // /gql2 answers 403 with an empty body to a request without the client name the site's own pages send.
  headers: { "apollographql-client-name": "nextjs-web" },
  // Non-GET requests the pages send that change no data (token refresh, post-login), so
  // check --writes lets them through; every other non-GET is aborted while a trigger runs.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says: what the maintainer decided
  // it must never do. { method?, path, why } or { graphql, why }; see the generator's reference/contracts.md.
  never: [
    ...Object.entries(mutations).flatMap(([why, names]) => names.map((graphql) => ({ graphql, why }))),
    { graphql: "getEventByIdForAttendees", why: "Reading an event's list of attendees: the plugin never collects members" },
    { path: "/*/events/*/attendees*", why: "Reading an event's list of attendees: the plugin never collects members" },
    { path: "/*/members*", why: "Reading a group's list of members: the plugin never collects members" },
    { path: "/members/*", why: "Reading a member's profile: the plugin never collects members" },
    { path: "/api/*", why: "Meetup's robots.txt asks robots to keep out of /api/" },
    { path: "/meetup_api*", why: "Meetup's robots.txt asks robots to keep out of /meetup_api" },
  ],
  accounts: async () => [],
});
