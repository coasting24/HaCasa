import assert from "node:assert/strict";
import { test } from "node:test";
import { pollenCards, pollenLabel } from "../src/pollen.js";

const make = (group, kind = "total", species = group, today = 1, tomorrow = 1) => ({
  entity_id: "sensor.synthetic", state: String(today), attributes: {
    friendly_name: "Renamed device", pollen_provider: "kleenex_pollenradar",
    pollen_group: group, pollen_kind: kind, pollen_species: species,
    state_tomorrow: tomorrow,
  },
});
const totals = () => [make("weeds"), make("trees"), make("grass")];

test("Kleenex totals stay in fixed group order with short translated labels", () => {
  assert.deepEqual(pollenCards(totals(), "nl").map(card => card.name), ["Bomen", "Grassen", "Kruiden"]);
  assert.equal(pollenLabel(make("trees"), "en-US"), "Trees");
});
test("arbitrary Kleenex species use their supplied group and name", () => {
  const cards = pollenCards([...totals(), make("weeds", "detail", "Arbitrary species", 2), make("trees", "detail", "Different species", 1, 3)], "nl");
  assert.deepEqual(cards.map(card => card.details.map(detail => detail.name)), [["Different species"], [], ["Arbitrary species"]]);
  assert.equal(pollenLabel(make("trees", "detail", "arbitrary species"), "nl"), "Arbitrary species");
});
test("only elevated details appear, including tomorrow-only risk and recovery", () => {
  for (const [today, tomorrow] of [[2, 1], [3, 1], [1, 2], [1, 3]]) assert.equal(pollenCards([...totals(), make("trees", "detail", "Synthetic species", today, tomorrow)])[0].details.length, 1);
  assert.equal(pollenCards([...totals(), make("trees", "detail", "Synthetic species")])[0].details.length, 0);
});
test("missing levels and totals never become low", () => {
  const card = pollenCards([make("trees", "detail", "Synthetic species", 2, null)])[0];
  assert.equal(card.today, null);
  assert.equal(card.details[0].tomorrow, null);
  assert.equal(pollenCards([make("trees", "total", "trees", "unavailable")])[0].today, null);
  assert.equal(pollenCards([make("trees", "total", "trees", 900, 900)])[0].today, null);
});
test("details sort by worst day and retain valid tomorrow data with missing today", () => {
  const future = make("trees", "detail", "Future species", "unknown", 3);
  future.attributes.pollen_forecast_available = true;
  const card = pollenCards([...totals(), make("trees", "detail", "Current species", 2), future])[0];
  assert.deepEqual(card.details.map(detail => detail.name), ["Future species", "Current species"]);
  assert.equal(card.details[0].today, null);
});
test("other providers, missing provider metadata and unknown groups are ignored", () => {
  const other = make("trees");
  other.attributes.pollen_provider = "unrelated_provider";
  assert.deepEqual(pollenCards([null, other, { state: "3", attributes: {} }, make("unknown")]), []);
});
