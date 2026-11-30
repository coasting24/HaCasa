import assert from "node:assert/strict";
import { test } from "node:test";
import { kleenexSources, kleenexStates } from "../src/kleenex-pollen.js";
import { pollenSources, pollenCards } from "../src/pollen.js";
import { nativeFixture } from "./kleenex-fixture.js";

const now = new Date("2026-01-10T12:00:00Z");
const cards = fixture => pollenCards(kleenexStates(kleenexSources(fixture.states, fixture.entities).map(id => fixture.states[id]), fixture.states, fixture.entities, now, "UTC"), "nl");

test("native groups are auto-discovered and value/level pairs are deduplicated", () => {
  const fixture = nativeFixture();
  assert.deepEqual(pollenSources(fixture.states, fixture.entities), [fixture.ids.trees, fixture.ids.grass, fixture.ids.weeds]);
  assert.deepEqual(cards(fixture).map(card => [card.name, card.today, card.tomorrow]), [["Bomen", 1, 2], ["Grassen", 1, 2], ["Kruiden", 1, 2]]);
  assert.equal(cards(fixture)[0].details[0].tomorrow, 3);
  assert.equal(cards(fixture)[0].details[0].name, "Synthetic tree");
});

test("unrecognized sources cannot supply pollen data", () => {
  const fixture = nativeFixture();
  const entity_id = "sensor.unrelated";
  fixture.states[entity_id] = { entity_id, state: "3", attributes: { pollen_species: "trees", state_tomorrow: 3 } };
  fixture.entities[entity_id] = { entity_id, platform: "unrelated_provider", translation_key: "trees" };
  assert.deepEqual(pollenSources(fixture.states, fixture.entities, entity_id), []);
  assert.deepEqual(kleenexStates([fixture.states[entity_id]], fixture.states, fixture.entities, now, "UTC"), []);
  assert.deepEqual(pollenSources({ [entity_id]: fixture.states[entity_id] }, { [entity_id]: fixture.entities[entity_id] }), []);
});

test("arbitrary detail species are read from group attributes, without individual entities", () => {
  const fixture = nativeFixture();
  fixture.states[fixture.ids.trees].attributes.details.push({ name: "Another arbitrary species", level: "moderate", value: 0 });
  assert.deepEqual(cards(fixture)[0].details.map(detail => detail.name), ["Synthetic tree", "Another arbitrary species"]);
  fixture.states[fixture.ids.trees].attributes.details = [];
  fixture.states[fixture.ids.trees].attributes.forecast = [];
  assert.deepEqual(cards(fixture)[0].details, []);
});

test("raw concentrations and unrecognized levels are never treated as risk scores", () => {
  const fixture = nativeFixture();
  const attributes = fixture.states[fixture.ids.trees].attributes;
  attributes.level = "extreme";
  attributes.details[0].level = null;
  attributes.forecast = [];
  assert.equal(cards(fixture)[0].today, null);
  assert.deepEqual(cards(fixture)[0].details, []);
  assert.equal(cards(fixture)[0].tomorrow, null);
});

test("unavailable sources and stale current dates are not presented as low", () => {
  const fixture = nativeFixture();
  fixture.states[fixture.ids.trees].state = "unavailable";
  assert.deepEqual([cards(fixture)[0].today, cards(fixture)[0].tomorrow], [null, null]);
  fixture.states[fixture.ids.date].state = "2026-01-09";
  assert.equal(cards(fixture)[1].today, null);
  assert.equal(cards(fixture)[1].tomorrow, 2);
});

test("tomorrow is selected by date in the Home Assistant timezone, not array position", () => {
  const fixture = nativeFixture("2026-01-10", "2026-01-11");
  fixture.states[fixture.ids.trees].attributes.forecast.unshift({ date: "2026-01-12", level: "high" });
  const selected = kleenexSources(fixture.states, fixture.entities).map(id => fixture.states[id]);
  const values = kleenexStates(selected, fixture.states, fixture.entities, new Date("2026-01-11T04:30:00Z"), "America/New_York");
  assert.equal(values[0].state, "1");
  assert.equal(values[0].attributes.state_tomorrow, 2);
  fixture.states[fixture.ids.trees].attributes.forecast = [{ date: "2026-01-12", level: "high" }];
  assert.equal(cards(fixture)[0].tomorrow, null);
});

test("multiple devices never mix groups and a source can be selected without export", () => {
  const first = nativeFixture(undefined, undefined, "a"), second = nativeFixture(undefined, undefined, "b");
  const states = { ...first.states, ...second.states }, entities = { ...first.entities, ...second.entities };
  delete states[first.ids.grass];
  delete entities[first.ids.grass];
  delete states["sensor.a_grass_level"];
  delete entities["sensor.a_grass_level"];
  assert.deepEqual(kleenexSources(states, entities), [first.ids.trees, first.ids.weeds]);
  assert.deepEqual(pollenSources(states, entities, second.ids.trees), [second.ids.trees, second.ids.grass, second.ids.weeds]);
  assert.deepEqual(kleenexSources(states, entities, "sensor.deleted"), ["sensor.deleted"]);
});

test("level-only installations show current levels without inventing a forecast", () => {
  const fixture = nativeFixture();
  delete fixture.states[fixture.ids.trees];
  const card = cards(fixture)[0];
  assert.equal(card.today, 1);
  assert.equal(card.tomorrow, null);
  assert.deepEqual(card.details, []);
});
