# Native Kleenex pollen and KNMI warnings

No bridge, helper entities, exports or API credentials are required. Install and configure the upstream integrations separately:

- [Kleenex Pollenradar](https://github.com/MarcoGos/kleenex_pollenradar)
- [NL Weather](https://github.com/PaulVanSchayck/ha-nl-weather)

Choose Weather info as the weather-card style in HaCasa. Sources are discovered through Home Assistant entity registry metadata. For multiple locations, choose the desired Kleenex Trees source and warning sensor in Settings. Pollen groups from different devices are never mixed; warnings prefer the weather device.

## Pollen

Three fixed-height cards show Trees, Grass and Weeds, including tomorrow when supplied by Kleenex. Elevated individual species appear beside a vertical divider with internal scrolling. Labels never include the integration or device name. All species supplied in group details are supported, including species without enabled individual entities. Low detail species are omitted, not marked unavailable.

Only native Kleenex sources are accepted. Risk levels are normalized, not raw concentrations. Forecasts are provider forecasts, not measured pollen counts. HA timezone determines today/tomorrow; stale or unavailable data stay unknown rather than falsely low. Previous DWD pollen discovery is intentionally removed; legacy bridge export fields are not consumed.

## Warnings

Native NL Weather alerts retain KNMI codes, text and validity times. Red precedes orange and yellow. Expired alerts disappear on the existing 15-second refresh clock. Malformed or unavailable sources show an explicit notice, never a false all-clear. DWD warning sources remain supported. More-info opens the original source entity.

## Validation

Run `npm ci`, `npm test`, `npm run i18n:check`, `npx playwright install chromium`, and `npm run test:browser`. Synthetic fixtures follow upstream integration schemas; browser coverage includes 390px and 1280px layouts, source settings, expiry, missing sources, and recovery. No live HA installation or personal location is required.
