import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`native pollen layout stays fixed with long detail lists at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/tests/fork.html");
    await page.waitForFunction(() => window.panel?.home);
    await page.evaluate(async () => {
      const { nativeFixture } = await import("/tests/kleenex-fixture.js");
      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const fixture = nativeFixture(today, tomorrow), panel = window.panel;
      for (const state of Object.values(fixture.states)) if (state.attributes.forecast) state.attributes.forecast = [];
      panel.hass = { ...panel.hass, config: { ...panel.hass.config, time_zone: "UTC" }, entities: { ...panel.hass.entities, ...fixture.entities }, states: { ...panel.hass.states, ...fixture.states } };
      panel.userConfig = { ...panel.userConfig, wxAnim: "outside", home: { ...panel.userConfig.home, weather: "weather.home" } };
      panel.applyConfig();
      await panel.updateComplete;
      panel.openPopup({ type: "weather" });
    });
    const grid = page.locator(".popup .wkpi"), cards = grid.locator(".pollen-card");
    await expect(cards.locator(".pollen-title")).toHaveText(["Pollen · Bomen", "Pollen · Grassen", "Pollen · Kruiden"]);
    await expect(cards.locator(".pollen-detail")).toHaveCount(0);
    const height = await cards.first().evaluate(card => card.getBoundingClientRect().height);
    await page.evaluate(async () => {
      const panel = window.panel, entity_id = "sensor.synthetic_device_trees";
      const original = panel.hass.states[entity_id];
      const details = Array.from({ length: 9 }, (_, index) => ({ name: `Synthetic species ${index}`, level: "moderate", value: 900 }));
      panel.hass = { ...panel.hass, states: { ...panel.hass.states, [entity_id]: { ...original, attributes: { ...original.attributes, details } } } };
      await panel.updateComplete;
    });
    await expect(cards.first().locator(".pollen-detail")).toHaveCount(9);
    expect(await cards.first().evaluate(card => card.getBoundingClientRect().height)).toBe(height);
    const layout = await cards.first().locator(".pollen-details").evaluate(element => ({ scrolls: element.scrollHeight > element.clientHeight, borderLeft: getComputedStyle(element).borderLeftWidth, borderTop: getComputedStyle(element).borderTopWidth, fits: element.scrollWidth <= element.clientWidth }));
    expect(layout).toEqual({ scrolls: true, borderLeft: "1px", borderTop: "0px", fits: true });
    expect(await cards.first().locator(".pollen-summary").evaluate(element => element.scrollHeight <= element.clientHeight)).toBe(true);
    await cards.first().locator(".pollen-details").focus();
    await page.keyboard.press("End");
    await expect.poll(() => cards.first().locator(".pollen-details").evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    await grid.screenshot({ path: `test-results/pollen-scroll-${width}.png` });
  });
}

test("a missing selected native source stays unknown until the selection is cleared", async ({ page }) => {
  await page.goto("/tests/fork.html");
  await page.waitForFunction(() => window.panel?.home);
  await page.evaluate(async () => {
    const panel = window.panel;
    panel.userConfig = { ...panel.userConfig, outPollenNative: "sensor.no_longer_exists", home: { ...panel.userConfig.home, weather: "weather.home" } };
    panel.applyConfig();
    await panel.updateComplete;
    panel.openPopup({ type: "weather" });
  });
  const cards = page.locator(".popup .pollen-card");
  await expect(cards).toHaveCount(1);
  await expect(cards.locator("b")).toHaveText("—");
  await expect(cards).not.toContainText("laag");
  await page.evaluate(async () => {
    const panel = window.panel;
    panel.userConfig = { ...panel.userConfig, outPollenNative: undefined };
    panel.applyConfig();
    await panel.updateComplete;
  });
  await expect(cards).toHaveCount(0);
});
