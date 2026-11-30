export function nativeFixture(today = "2026-01-10", tomorrow = "2026-01-11", device = "synthetic_device") {
  const states = {}, entities = {};
  const add = (key, state, attributes = {}) => {
    const entity_id = `sensor.${device}_${key}`;
    states[entity_id] = { entity_id, state, attributes: { friendly_name: `Renamed device ${key}`, ...attributes } };
    entities[entity_id] = { entity_id, platform: "kleenex_pollenradar", translation_key: key, device_id: device };
    return entity_id;
  };
  const ids = {};
  for (const group of ["trees", "grass", "weeds"]) {
    const name = { trees: "Synthetic tree", grass: "Synthetic grass", weeds: "Synthetic weed" }[group];
    ids[group] = add(group, "900", { unit_of_measurement: "ppm", level: "low", details: [{ name, value: 900, level: "low" }], forecast: [{ date: tomorrow, value: 900, level: "moderate", details: [{ name, value: 900, level: "very-high" }] }] });
    add(`${group}_level`, "low", { device_class: "enum", options: ["low", "moderate", "high", "very-high"] });
  }
  ids.date = add("date", today, { device_class: "date" });
  return { states, entities, ids };
}
