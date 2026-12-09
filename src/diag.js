// fork: the diagnostics report (Settings → General → Diagnostics): what HaCasa sees, as plain text to paste into an issue or a
// chat when something does not show up. Meant to be shared in public, so it holds no names, addresses, entity ids, config
// entry ids, folder names or keywords: only versions, counts, yes/no and the kinds of source; error texts are scrubbed.
import { VERSION, SUFFIX, BUILT, COMMIT } from "./util.js";
import { muDiag } from "./integrations/musiclib.js";
import { phoDiag } from "./integrations/photolib.js";
import { mlibDiag } from "./integrations/medialib.js";

/** error texts can carry addresses or ids: those are replaced */
const scrub = s => String(s ?? "")
  .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"')]+/gi, "<url>")
  .replace(/\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b/g, "<ip>")
  .replace(/\b[a-z_]+\.[a-z0-9_]+\b/g, m => /^(media_player|sensor|binary_sensor|light|switch|camera|input_\w+|script|automation|weather|climate)\./.test(m) ? "<entity>" : m)
  .replace(/\b[0-9A-HJKMNP-TV-Z]{26}\b/g, "<id>").replace(/\b[0-9a-f]{32}\b/gi, "<id>")
  .slice(0, 160);
const yn = v => v ? "yes" : "no";
const os = () => { const u = navigator.userAgent; return [/iPad|iPhone|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? "iOS/iPadOS" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "macOS" : /Windows/.test(u) ? "Windows" : /Linux/.test(u) ? "Linux" : "other",
  /Home Assistant|HomeAssistant/.test(u) ? "companion app" : /Firefox\//.test(u) ? "Firefox" : /Edg\//.test(u) ? "Edge" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "browser"].join(", "); };

export async function diagReport(p) {
  const c = p.config || {}, comp = new Set(p.hass?.config?.components || []);
  const has = ["music_assistant", "mass_queue", "jellyha", "jellyfin", "plex", "immich", "synology_dsm", "google_photos", "media_source"].filter(d => comp.has(d));
  const L = [];
  L.push("HaCasa Nova diagnostics", `version: ${VERSION}${SUFFIX && !VERSION.endsWith(SUFFIX) ? SUFFIX : ""}`, `build: ${BUILT || "?"}${COMMIT ? " " + COMMIT : ""}`, `Home Assistant: ${p.hass?.config?.version || "?"}`,
    `language: ${c.language || "auto"} / HA ${p.hass?.locale?.language || p.hass?.language || "?"}`, `device: ${os()}, ${innerWidth}×${innerHeight}, dpr ${devicePixelRatio}`,
    `admin: ${yn(p.hass?.user?.is_admin)}`, `navigation: ${c.navMode || "rooms"}, rooms shown: ${p.rooms?.length ?? "?"}`,
    `integrations: ${has.join(", ") || "none of the media ones"}`, `settings keys: ${Object.keys(c).sort().join(", ")}`, "");
  try { const m = mlibDiag(p); L.push("[library]", `off: ${yn(m.off)}, sources picked: ${m.picked}`, `found: ${m.sources}`, ""); } catch (e) { L.push("[library]", "failed: " + scrub(e?.message || e), ""); }
  try {
    const m = await muDiag(p);
    L.push("[music]", `off: ${yn(m.off)}, players: ${m.players}, get_library service: ${yn(m.service)}`,
      `Music Assistant entries: ${scrub([].concat(m.ma).join(", ") || "none")}, entry found: ${yn(m.entry)}${m.entrySet ? " (set by hand)" : ""}`,
      `mass_queue entries: ${scrub([].concat(m.massQueue).join(", ") || "none")}${m.queueSet ? " (set by hand)" : ""}`);
    for (const [k, v] of Object.entries(m.views)) L.push(`  ${k}: ${scrub(v)}`);
    L.push("");
  } catch (e) { L.push("[music]", "failed: " + scrub(e?.message || e), ""); }
  try { const f = phoDiag(p); L.push("[photos]", `off: ${yn(f.off)}, sources: ${f.sources}`, `folders picked: ${f.folders || "all"}, min stars: ${f.stars || "-"}, keyword filter: ${yn(f.keyword)}`,
    `metadata: ${f.meta ? "on" : "off"} (${f.metaCached} cached), photos for the slideshow: ${f.shown}, on idle screen: ${yn(f.idle)}`); } catch (e) { L.push("[photos]", "failed: " + scrub(e?.message || e)); }
  return L.join("\n");
}
