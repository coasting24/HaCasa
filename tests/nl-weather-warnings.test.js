import assert from "node:assert/strict";
import { test } from "node:test";
import { warningData, warningSource } from "../src/nl-weather-warnings.js";

const now = Date.parse("2026-01-10T12:00:00Z");
const alert = (changes = {}) => ({ code: "yellow", headline: "KNMI Windstoten", description: "Pas op voor wind.", details: "Voorbeeldtekst.", onset: "2026-01-10T11:00:00Z", expires: "2026-01-10T13:00:00Z", ...changes });
const source = (alerts = [], state = "warning") => ({ entity_id: "sensor.synthetic_warning", state, attributes: { alerts, alert_count: alerts?.length } });

test("native severity, colors, casing and full descriptions are preserved", () => {
  const result = warningData(source([alert(), alert({ code: "RED" }), alert({ code: "orange" })]), now, "nl-NL");
  assert.equal(result.status, "ok");
  assert.deepEqual(result.warnings.map(warning => [warning.level, warning.color]), [[3, "#f44336"], [2, "#ff9800"], [1, "#ffeb3b"]]);
  assert.equal(result.warnings[0].name, "Code rood: KNMI Windstoten");
  assert.equal(result.warnings[0].text, "Pas op voor wind.\n\nVoorbeeldtekst.");
  assert.equal(warningData(source([alert({ details: "Pas op voor wind." })]), now).warnings[0].text, "Pas op voor wind.");
});
test("empty and expired native lists are valid at the exact expiry boundary", () => {
  assert.deepEqual(warningData(source([], "none"), now), { status: "ok", warnings: [] });
  assert.deepEqual(warningData(source([alert({ expires: "2026-01-10T12:00:00Z" })]), now), { status: "ok", warnings: [] });
  assert.equal(warningData(source([alert()]), now + 3600000).warnings.length, 0);
});
test("future onsets and equivalent timezones are preserved and sorted correctly", () => {
  const result = warningData(source([alert({ onset: "2026-01-10T12:30:00Z" }), alert({ onset: "2026-01-10T12:00:00+01:00" })]), now);
  assert.equal(result.warnings.length, 2);
  assert.equal(result.warnings[0].start.toISOString(), "2026-01-10T11:00:00.000Z");
  assert.equal(result.warnings[1].start.getTime(), now + 1800000);
});
test("malformed native warnings never become an all-clear", () => {
  for (const change of [{ code: "unknown" }, { code: "constructor" }, { code: "__proto__" }, { expires: null }, { expires: "2026-01-10T14:00:00" }, { onset: "2026-02-30T11:00:00Z" }, { onset: "2026-01-10T25:00:00Z" }, { onset: "2026-01-10T13:00:00Z" }, { headline: [] }, { details: {} }]) assert.deepEqual(warningData(source([alert(change)]), now), { status: "invalid", warnings: [] });
  assert.equal(warningData(source([null]), now).status, "invalid");
  assert.equal(warningData(source("bad"), now).status, "invalid");
  const mismatch = source([]);
  mismatch.attributes.alert_count = 1;
  assert.equal(warningData(mismatch, now).status, "invalid");
});
test("invalid records do not hide valid severe warnings", () => {
  const result = warningData(source([alert({ code: "unrecognized" }), alert({ code: "red" })]), now);
  assert.equal(result.status, "invalid");
  assert.equal(result.warnings[0].level, 3);
});
test("missing and unavailable sources remain distinct from a valid empty list", () => {
  for (const state of [null, source([], "unknown"), source([alert()], "unavailable")]) assert.deepEqual(warningData(state, now), { status: "unavailable", warnings: [] });
  assert.equal(warningData({ state: "none", attributes: {} }, now).status, "invalid");
});
const registry = {
  "sensor.a": { entity_id: "sensor.a", platform: "nl_weather", translation_key: "weather_alert", device_id: "a" },
  "sensor.b": { entity_id: "sensor.b", platform: "nl_weather", translation_key: "weather_alert", device_id: "b" },
  "weather.synthetic": { entity_id: "weather.synthetic", device_id: "b" },
  "sensor.count": { entity_id: "sensor.count", platform: "nl_weather", translation_key: "weather_alert_count", device_id: "b" },
};
const states = { "sensor.a": source(), "sensor.b": source(), "sensor.count": { state: "0", attributes: {} } };
test("native discovery uses registry metadata and the weather device, not count sensors", () => {
  assert.equal(warningSource(states, registry), "sensor.a");
  assert.equal(warningSource(states, registry, undefined, "weather.synthetic"), "sensor.b");
  assert.equal(warningSource(states, registry, "sensor.a", "weather.synthetic"), "sensor.a");
  assert.equal(warningSource({}, registry), null);
});
test("explicit sources are not silently changed when they become unavailable", () => {
  assert.equal(warningSource(states, registry, "sensor.a", "weather.synthetic"), "sensor.a");
  assert.equal(warningSource(states, registry, "sensor.missing", "weather.synthetic"), "sensor.missing");
  assert.equal(warningSource({ ...states, "sensor.b": source([], "unavailable") }, registry, undefined, "weather.synthetic"), "sensor.b");
});
test("explicit sources and DWD weather warning fallback remain supported", () => {
  const dwd = { entity_id: "sensor.dwd", state: "1", attributes: { warning_count: 1, warning_1_name: "DWD Wind", warning_1_level: 2, warning_1_end: "2026-01-10T13:00:00Z" } };
  assert.equal(warningSource({ ...states, "sensor.dwd": dwd }, registry, "sensor.dwd"), "sensor.dwd");
  assert.equal(warningSource({ "sensor.dwd": dwd }, {}), "sensor.dwd");
  assert.equal(warningData(dwd, now).warnings[0].level, 2);
  assert.equal(warningData(dwd, now + 3600000).warnings.length, 0);
  assert.equal(warningSource({}, {}, "sensor.missing"), "sensor.missing");
});
