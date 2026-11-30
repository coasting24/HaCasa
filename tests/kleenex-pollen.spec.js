import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`native Kleenex is discovered automatically at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/tests/fork.html");
    await page.waitForFunction(() => window.panel?.home);
    await page.evaluate(async () => {
      const { nativeFixture } = await import("/tests/kleenex-fixture.js");
      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const fixture = nativeFixture(today, tomorrow);
      for (const group of ["grass", "weeds"]) fixture.states[fixture.ids[group]].attributes.forecast[0].details[0].level = "low";
      const panel = window.panel;
      panel.hass = { ...panel.hass, config: { ...panel.hass.config, time_zone: "UTC" }, entities: { ...panel.hass.entities, ...fixture.entities }, states: { ...panel.hass.states, ...fixture.states } };
      panel.userConfig = { ...panel.userConfig, wxAnim: "outside", home: { ...panel.userConfig.home, weather: "weather.home" } };
      panel.applyConfig();
      await panel.updateComplete;
      panel.openPopup({ type: "weather" });
    });
    const cards = page.locator(".popup .pollen-card");
    await expect(cards.locator(".pollen-title")).toHaveText(["Pollen · Bomen", "Pollen · Grassen", "Pollen · Kruiden"]);
    await expect(cards.locator(".pollen-summary b")).toHaveText(["laag", "laag", "laag"]);
    await expect(cards.locator(".pollen-detail strong")).toHaveText(["Synthetic tree"]);
    await expect(cards.locator(".pollen-detail small")).toHaveAttribute("aria-label", /morgen hoog/);
    await expect(page.locator(".popup .wkpi")).not.toContainText("Renamed device");
    await expect(page.locator(".popup .wkpi")).not.toContainText("900");
    await page.locator(".popup .wkpi").screenshot({ path: `test-results/pollen-native-${width}.png` });
    await page.evaluate(async () => {
      const panel = window.panel;
      const id = "sensor.synthetic_device_trees";
      const original = panel.hass.states[id];
      panel.hass = { ...panel.hass, states: { ...panel.hass.states, [id]: { ...original, attributes: { ...original.attributes, level: "moderate", forecast: [] } } } };
      await panel.updateComplete;
    });
    await expect(cards.first().locator(".pollen-summary b")).toHaveText("matig");
    await expect(cards.first().locator(".pollen-forecast")).toContainText("—");
    await expect(cards.locator(".pollen-detail")).toHaveCount(0);
    await page.evaluate(() => window.setState("unavailable", "sensor.synthetic_device_trees"));
    await expect(cards.first().locator(".pollen-summary b")).toHaveText("—");
    await expect(cards).toHaveCount(3);
  });
}

test("native source is selectable in ordinary settings without a JSON import", async ({ page }) => {
  await page.goto("/tests/fork.html");
  await page.waitForFunction(() => window.panel?.home);
  await page.evaluate(async () => {
    const { nativeFixture } = await import("/tests/kleenex-fixture.js");
    const first = nativeFixture(undefined, undefined, "a"), second = nativeFixture(undefined, undefined, "b");
    const panel = window.panel;
    panel.hass = { ...panel.hass, entities: { ...panel.hass.entities, ...first.entities, ...second.entities }, states: { ...panel.hass.states, ...first.states, ...second.states } };
    panel.userConfig = { ...panel.userConfig, wxAnim: "outside" };
    panel.applyConfig();
    panel.route = { path: "/-/settings", prefix: "" };
  });
  const select = page.locator("label.f").filter({ hasText: "Weerinfo: pollen" }).locator("select");
  await select.selectOption("sensor.b_trees");
  expect(await page.evaluate(() => window.panel.draft.outPollenNative)).toBe("sensor.b_trees");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("mock:hacasa_nova_fork"))?.outPollenNative)).toBe("sensor.b_trees");
  await select.selectOption("");
  expect(await page.evaluate(() => window.panel.draft.outPollenNative)).toBeUndefined();
});
