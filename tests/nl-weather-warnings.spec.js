import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`native warnings update and expire at ${width}px`, async ({ page }) => {
    await page.clock.install();
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/tests/fork.html");
    await page.waitForFunction(() => window.panel?.home);
    await page.evaluate(async () => {
      const panel = window.panel, entity_id = "sensor.synthetic_knmi";
      const alert = code => ({ code, headline: "KNMI Windstoten", description: "Pas op voor wind.", details: "Synthetic warning details.", onset: new Date(Date.now() - 3600000).toISOString(), expires: new Date(Date.now() + 10000).toISOString() });
      panel.hass = { ...panel.hass, entities: { ...panel.hass.entities, [entity_id]: { entity_id, platform: "nl_weather", translation_key: "weather_alert", device_id: "synthetic_device" } }, states: { ...panel.hass.states, [entity_id]: { entity_id, state: "Windstoten", attributes: { alert_count: 3, alerts: [alert("yellow"), alert("orange"), alert("red")] } } } };
      panel.userConfig = { ...panel.userConfig, wxAnim: "outside", home: { ...panel.userConfig.home, weather: "weather.home" } };
      panel.applyConfig();
      panel.addEventListener("hass-more-info", event => { window.warningInfoEntity = event.detail.entityId; });
      await panel.updateComplete;
      panel.openPopup({ type: "weather" });
    });
    const warnings = page.locator(".popup .pwarn");
    await expect(warnings.locator("b")).toHaveText(["Code rood: KNMI Windstoten", "Code oranje: KNMI Windstoten", "Code geel: KNMI Windstoten"]);
    await expect(warnings.first()).toContainText("Synthetic warning details.");
    await expect(warnings.first()).toHaveAttribute("style", "--wc:#f44336");
    await warnings.first().click();
    expect(await page.evaluate(() => window.warningInfoEntity)).toBe("sensor.synthetic_knmi");
    await page.locator(".popup .pwarns").screenshot({ path: `test-results/knmi-native-${width}.png` });
    await page.clock.fastForward(16000);
    await expect(warnings).toHaveCount(0);
    await page.evaluate(() => window.setState("unavailable", "sensor.synthetic_knmi"));
    await expect(page.locator(".popup .warning-unavailable")).toContainText("Waarschuwingen niet beschikbaar");
    await page.evaluate(async () => {
      const panel = window.panel, original = panel.hass.states["sensor.synthetic_knmi"];
      panel.hass = { ...panel.hass, states: { ...panel.hass.states, [original.entity_id]: { ...original, state: "none", attributes: { alerts: [], alert_count: 0 } } } };
      await panel.updateComplete;
    });
    await expect(warnings).toHaveCount(0);
    await page.evaluate(async () => {
      const panel = window.panel, original = panel.hass.states["sensor.synthetic_knmi"];
      panel.hass = { ...panel.hass, states: { ...panel.hass.states, [original.entity_id]: { ...original, state: "warning", attributes: { alerts: [{ code: "invalid" }] } } } };
      await panel.updateComplete;
    });
    await expect(page.locator(".popup .warning-unavailable")).toHaveCount(1);
  });
}

test("native warning source is selectable and saved in ordinary settings", async ({ page }) => {
  await page.goto("/tests/fork.html");
  await page.waitForFunction(() => window.panel?.home);
  await page.evaluate(async () => {
    const panel = window.panel;
    const states = { ...panel.hass.states }, entities = { ...panel.hass.entities };
    for (const name of ["first", "second"]) {
      const entity_id = `sensor.synthetic_${name}`;
      states[entity_id] = { entity_id, state: "none", attributes: { alerts: [], alert_count: 0 } };
      entities[entity_id] = { entity_id, device_id: name, platform: "nl_weather", translation_key: "weather_alert" };
    }
    panel.hass = { ...panel.hass, states, entities };
    panel.userConfig = { ...panel.userConfig, wxAnim: "outside" };
    panel.applyConfig();
    panel.route = { path: "/-/settings", prefix: "" };
  });
  const select = page.locator("label.f").filter({ hasText: "Weerinfo: waarschuwingen" }).locator("select");
  await select.selectOption("sensor.synthetic_second");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("mock:hacasa_nova_fork"))?.outWarn)).toBe("sensor.synthetic_second");
});
