# Referral gate: design note

Kept under .github so GitHub Pages does not publish it (the Pages artifact
leaves out .git and .github).

## The ask

Taylor Hou, 2026-12-31: set pm-in-a-box.org up similar to dynasty.computer,
but instead of people getting started themselves at once, require a referral
from an existing Box owner or their agent.

## What dynasty.computer does that we mirror

- One page tells the whole story, top to bottom: a short headline, one line
  on what it takes off your hands, four short points, the price, and one
  button.
- Example chats: what it looks like to hand the work over in Google Chat,
  Slack and WhatsApp, as short conversations.
- How it works in three steps: message it like anyone on the team, it does
  the work on a computer and says when it is done, you decide what it can see
  and do.
- The form sits at the bottom of the same page, and every button on the page
  scrolls to it. The form is short.

## What changes on pm-in-a-box.org

- Home: the hero gets four short points and the price line under the button,
  as dynasty.computer has. New sections "Example chats" and "How it works"
  (three steps) follow the hero. The "invite-only" section becomes "How
  invitations work". The request form is added at the bottom of the home
  page (#request), and the home page buttons scroll to it. Every existing
  section stays.
- Every "Apply for early access" button on every page becomes "Request an
  invitation". Home buttons go to /#request; all other pages keep pointing
  at /early-access/#apply, so links already shared keep working.
- Early access page: the same form, retitled "Request an invitation". The
  "How to join" line says invitations go out by referral.
- Compare page: only the button wording; its check in scripts/check-site.mjs
  is updated to the new wording.
- Legal pages: only the header button label. Their text is not touched.

Nothing new is claimed. The example chats use only work the site already
describes (vacant units, delinquency reminders, the Monday numbers), with no
names, no customers and no figures. No testimonials.

## The referral flow

1. A visitor presses "Request an invitation".
2. The form asks for first and last name, company, email, phone, number of
   units, property management software, where the team communicates, who
   referred them, and an optional message. A line above the referral field
   says invitations go out by referral from an existing Box owner or their
   super employee.
3. Referral filled in: the button reads "Request an invitation". Left empty:
   the button reads "Join the waiting list", and the form says so plainly.
4. Confirmation: with a referral, "Your invitation request is in. We check
   every referral and will be in touch by email." Without, "You're on the
   waiting list. Invitations go out by referral first; we will be in touch
   by email if a place opens." No time is promised.

## Where a request goes

The same HubSpot form the site already uses ("PM in a Box: early access
application", portal 4279861). That form today has firstname, lastname,
company, email, phone, software__c, team_chat_platform,
team_chat_platform_other and your_message. It has no field for units or
for the referrer, and the contact object has no "referred by" property (the
one that exists is on deals).

So, with no HubSpot change, the units, the referrer and the kind of request
("Invitation request" or "Waiting list") are written as the first lines of
your_message. Every request therefore reaches HubSpot complete today.

One place to wire later, in script.js: OWN_HUBSPOT_FIELDS. When someone
adds contact properties for units (units_under_management exists already)
and for the referrer to the HubSpot form, their names go there and the
values are also sent as their own fields. Until then the list is empty and
nothing else changes.

Who is told about a new request is set in HubSpot (the form's notification
settings or a workflow), not in this site. Sending each request to Taylor
and the sales thread needs that setting, or a watch on new submissions.

## Preview safety

On any host other than pm-in-a-box.org, the form sends nothing: it shows the
confirmation with a line saying it is a preview. The preview copy can be
tried without making contacts in HubSpot.
