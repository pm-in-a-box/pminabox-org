// Tests the invitation form's field composition in script.js without a
// browser: the script runs against a page with no form, and the pure
// function it exposes is checked directly.
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";

const root = path.resolve(import.meta.dirname, "..");
const source = await readFile(path.join(root, "script.js"), "utf8");

function load(hostname) {
  const stubElement = null;
  const window = {
    location: { hostname, href: "https://" + hostname + "/" },
    addEventListener() {},
    scrollY: 0,
    innerWidth: 1200
  };
  const document = {
    getElementById: () => stubElement,
    querySelector: () => stubElement,
    querySelectorAll: () => [],
    body: { classList: { toggle() {} } },
    cookie: ""
  };
  vm.runInNewContext(source, { window, document, console });
  return window.pmboxInvite;
}

const live = load("pm-in-a-box.org");
assert.equal(live.isLive, true, "pm-in-a-box.org is live");
assert.equal(load("www.pm-in-a-box.org").isLive, true, "www is live");
assert.equal(load("abc123.dynasty.page").isLive, false, "a preview host sends nothing");
assert.equal(load("localhost").isLive, false, "a local server sends nothing");

const base = [
  { name: "firstname", value: "Pat" },
  { name: "lastname", value: "Lee" },
  { name: "company", value: "Example PM" },
  { name: "units_under_management", value: "250" },
  { name: "email", value: "pat@example.com" },
  { name: "phone", value: "555 010 0000" },
  { name: "software__c", value: "AppFolio" },
  { name: "team_chat_platform", value: "Slack" }
];
const byName = (fields) => Object.fromEntries(fields.map((field) => [field.name, field.value]));

// With a referral: an invitation request; referral and units go into the
// message, not as fields the HubSpot form does not have.
{
  const fields = live.composeFields([...base, { name: "referred_by", value: "Sam Doe, Doe Homes" }, { name: "your_message", value: "Hello" }]);
  const sent = byName(fields);
  assert.equal(sent.your_message, "Request: invitation (referred)\nReferred by: Sam Doe, Doe Homes\nUnits: 250\n\nHello");
  assert.equal("referred_by" in sent, false);
  assert.equal("units_under_management" in sent, false);
  assert.equal(sent.firstname, "Pat");
  assert.equal(sent.software__c, "AppFolio");
  assert.ok(fields.every((field) => field.objectTypeId === "0-1"));
  assert.equal(fields.filter((field) => field.name === "your_message").length, 1);
}

// Without a referral and without a message: the waiting list.
{
  const sent = byName(live.composeFields(base));
  assert.equal(sent.your_message, "Request: waiting list (no referral)\nUnits: 250");
}

// Once a field is wired on the HubSpot form, it is also sent on its own.
{
  const sent = byName(live.composeFields([...base, { name: "referred_by", value: "Sam" }], ["units_under_management"]));
  assert.equal(sent.units_under_management, "250");
  assert.equal("referred_by" in sent, false);
  assert.match(sent.your_message, /Units: 250/);
}

// Every field the form sends is on the HubSpot form today
// (form 033dec63, read 2026-12-31): nothing it would refuse.
{
  const onHubSpotForm = new Set(["firstname", "lastname", "company", "email", "phone", "software__c", "team_chat_platform", "team_chat_platform_other", "your_message"]);
  const fields = live.composeFields([...base, { name: "referred_by", value: "Sam" }, { name: "team_chat_platform_other", value: "x" }]);
  for (const field of fields) assert.ok(onHubSpotForm.has(field.name), "not on the HubSpot form: " + field.name);
}

console.log("Invitation form tests passed.");
