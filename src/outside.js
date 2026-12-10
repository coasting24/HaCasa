// fork: "Outside", the weather card for when the background photo already shows the weather and the block next to the
// greeting says how it feels (config.wxAnim = "outside"). It holds what is worth knowing and shown nowhere else, the most
// pressing first: an official warning, pollen while they fly, UV from 3, the air when it is poor; then today's high / low,
// the wind and sunrise / sunset. The sources and the warning / pollen / UV / air parts are the original's (weather-info.js).
import { html, nothing } from "lit";
import { t, locale, timeOpts } from "./i18n.js";
import { num, unavailable } from "./util.js";
import { pressDir, wxDays } from "./cards.js";
import { wxIcon, nightAt, nightCond } from "./sky.js";
import { outsideSources, warnings, pollenToday, kleenexPollen, untilText, POLLEN_WORD, UV_WORD, AQI_WORD } from "./weather-info.js";

const hm = d => d.toLocaleTimeString(locale(), timeOpts());
const st = (p, id) => (id && p.hass.states[id]) || null;
const ok = s => s && !unavailable(s) && s.state !== "unknown";

/** the facts, most pressing first: { k, icon, label, value, hot } */
function facts(p, w, src) {
  const out = [], hass = p.hass, a = w?.attributes || {};
  // pollen: the strongest kind flying today
  const pol = [...pollenToday(p, src), ...kleenexPollen(p, src).flatMap(card => [card, ...card.details])].filter(row => row.today != null).sort((left, right) => right.today - left.today)[0];
  if (pol && pol.today > 0) out.push({ k: "pollen", icon: "mdi:flower-pollen-outline", label: t("Pollen"), value: `${pol.name} · ${POLLEN_WORD(pol.today)}`, hot: pol.today >= 1.5 });
  const uvs = st(p, src.uv), uv = ok(uvs) ? num(uvs.state) : num(a.uv_index);
  if (uv != null && uv >= 3) out.push({ k: "uv", icon: "mdi:sun-wireless-outline", label: "UV", value: `${Math.round(uv)} · ${UV_WORD(uv)}`, hot: uv >= 6 });
  const aqs = st(p, src.aqi), aqi = ok(aqs) ? num(aqs.state) : null;
  if (aqi != null && aqi > 50) out.push({ k: "aqi", icon: "mdi:weather-dust", label: t("Luchtkwaliteit"), value: `${AQI_WORD(aqi)} · ${Math.round(aqi)}`, hot: aqi > 100 });
  const { today } = wxDays(p), hi = num(today?.temperature), lo = num(today?.templow);
  if (hi != null) out.push({ k: "today", icon: "mdi:thermometer", label: t("Vandaag"), value: `${Math.round(hi)}°${lo != null ? ` / ${Math.round(lo)}°` : ""}` });
  const ws = num(a.wind_speed), wg = num(a.wind_gust_speed), wu = a.wind_speed_unit || t("km/u");
  if (ws != null) out.push({ k: "wind", icon: "mdi:weather-windy", label: t("Wind"), value: `${Math.round(ws)}${wg != null && wg > ws + 4 ? ` · ${t("vlagen {n}", { n: Math.round(wg) })}` : ""} ${wu}` });
  const sun = hass.states["sun.sun"], rise = sun && new Date(sun.attributes.next_rising), set = sun && new Date(sun.attributes.next_setting);
  if (sun && !isNaN(rise) && !isNaN(set)) out.push({ k: "sun", icon: "mdi:weather-sunset", label: t("Zon ↑ ↓"), value: `${hm(rise)} · ${hm(set)}` });
  if (aqi != null && aqi <= 50) out.push({ k: "aqi", icon: "mdi:weather-dust", label: t("Luchtkwaliteit"), value: `${AQI_WORD(aqi)} · ${Math.round(aqi)}` });
  return out;
}

/** where in the weather popup each fact of the card is shown in full */
const FOCUS = { pollen: "pollen", uv: "kpi-uv", aqi: "kpi-aqi", today: "week", wind: "kpi-wind", sun: "kpi-rise" };

/** the active warnings as a line under the greeting: names and until when; a tap opens them in the weather popup */
export function outsideCard(p, w) {
  const src = outsideSources(p), warn = warnings(st(p, src.warn)), list = facts(p, w, src).slice(0, 4);
  const top = warn[0], until = warn.map(x => x.end).filter(Boolean).sort((x, y) => y - x)[0];
  return html`<div class="card wxout" ${pressDir(p, { tap: () => p.openPopup({ type: "weather" }), hold: src.warn && warn.length ? () => p.moreInfo(src.warn) : null })}>
    <div class="i">${wxIcon(nightCond(w?.state || "", nightAt(p.hass)), 36)}</div>
    <div class="c">${t("Weerinfo")}</div>
    ${top ? html`<button class="owarn" style=${`--wc:${top.color}`} @click=${() => p.openPopup({ type: "weather", focus: "warn" })}><ha-icon icon="mdi:alert-outline"></ha-icon><span>${warn.map(x => x.name).join(` ${t("en")} `)}${until ? html`<em> · ${t("tot {t}", { t: untilText(until) })}</em>` : nothing}</span></button>` : nothing}
    <div class="ofacts">${list.map(f => html`<button class=${f.hot ? "hot" : ""} @click=${() => p.openPopup({ type: "weather", focus: FOCUS[f.k] })}><small>${f.label}</small><b>${f.value}</b></button>`)}</div>
  </div>`;
}

/** the warnings at the top of the weather popup: one strip each, with its time and the DWD text; a tap opens the sensor */
export const outsideStyles = `
  .card.wxout{grid-template-rows:max-content 1fr max-content max-content;grid-template-areas:"i c" ". ." "w w" "f f"}
  .card.wxout .i{display:flex;align-items:center}   /* the same drawn weather icons as next to the greeting */
  .card.wxout:has(.owarn){grid-template-rows:max-content 0 max-content max-content}
  .card.wxout:has(.owarn) .owarn{margin:8px 0 8px}
  .card.wxout:has(.owarn) .ofacts{row-gap:4px}
  .card.wxout .owarn{grid-area:w;display:flex;align-items:center;gap:8px;margin-bottom:10px;padding:7px 10px;border-radius:10px;font-size:13px;font-weight:600;
    color:color-mix(in srgb,var(--wc) 80%,#fff);background:color-mix(in srgb,var(--wc) 16%,transparent);border:1px solid color-mix(in srgb,var(--wc) 30%,transparent);min-width:0}
  .card.wxout .owarn ha-icon{--mdc-icon-size:18px;flex:none}
  .card.wxout .owarn span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .card.wxout .owarn em{font-style:normal;font-weight:500;opacity:.85}
  .card.wxout .ofacts{grid-area:f;display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;min-width:0}
  .card.wxout .ofacts>button{min-width:0;text-align:left;font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;border-radius:6px}
  .card.wxout .ofacts>button:active{background:rgba(255,255,255,.08)}
  .card.wxout button.owarn{font:inherit;font-size:13px;font-weight:600;cursor:pointer;width:100%;text-align:left}
  .popup [data-sec].secflash{animation:secFlash 1.6s ease}
  @keyframes secFlash{0%,100%{box-shadow:none}20%,60%{box-shadow:0 0 0 2px rgba(255,210,122,.7)}}
  .card.wxout .ofacts small{display:block;font-size:11px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:var(--fg-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .card.wxout .ofacts b{display:block;font-size:14px;font-weight:600;color:var(--fg);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .card.wxout .ofacts .hot b{color:#ffd27a}
  @media (max-width:900px){   /* the small phone card: one column, fewer facts */
    .card.wxout .owarn{font-size:12px;padding:5px 8px;gap:6px;margin-bottom:6px}
    .card.wxout .owarn em{display:none}
    .card.wxout .ofacts{grid-template-columns:1fr;gap:4px}
    .card.wxout .ofacts>*:nth-child(n+3),.card.wxout .owarn~.ofacts>*:nth-child(n+2){display:none}
    .card.wxout .ofacts small{font-size:9px;letter-spacing:1px}
    .card.wxout .ofacts b{font-size:12px}
  }
`;
