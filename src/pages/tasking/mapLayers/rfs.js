import L from "leaflet";
import { rfsAlertLevel, rfsIncidentRows, rfsIncidentShapes } from "../utils/rfsIncident.js";
import { escapeHtml, httpUrl, sanitizeFeedHtml } from "../../../shared/feedHtml.js";

/**
 * NSW RFS Fires Near Me: current fire incidents, with their alert level and
 * mapped fire area.
 * Source: https://www.rfs.nsw.gov.au/feeds/majorIncidents.json, fetched by
 * the background page (message type 'rfs').
 */

const FLAME = "M12 3c1 3.2 4.2 5 4.2 9.2a4.2 4.2 0 0 1-8.4 0c0-1.6.6-2.8 1.5-3.8.3 1 .9 1.7 1.7 2C10.5 8.2 11 5.6 12 3z";

/** The marker for an alert level as inline SVG: a warning triangle in the level's colour, or a blue diamond for no alert level. */
function iconSvg(level, size) {
    const body = level.shape === "triangle"
        ? `<path d="M14 2.5 26.5 25h-25z" fill="${level.colour}" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/>
           <path d="${FLAME}" fill="#111" transform="translate(5.6 8) scale(.7)"/>`
        : `<path d="M14 2.5 25.5 14 14 25.5 2.5 14z" fill="#fff" stroke="${level.colour}" stroke-width="2" stroke-linejoin="round"/>
           <path d="${FLAME}" fill="${level.colour}" transform="translate(4.4 4.2) scale(.8)"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true" style="display:block">${body}</svg>`;
}

function popupHtml(feature, level) {
    const p = feature.properties || {};
    const link = httpUrl(p.link);
    const rows = rfsIncidentRows(feature).map(
        ([label, value]) => `<strong>${escapeHtml(label)}:</strong> ${sanitizeFeedHtml(value)}`,
    );
    return `
    <div style="min-width:240px;max-width:360px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
        ${iconSvg(level, 30)}
        <div style="line-height:1.2;">
          <div style="font-weight:700;">${escapeHtml(p.title || "Fire incident")}</div>
          <div style="font-size:12px;opacity:.8;">Alert level: ${escapeHtml(level.name)}</div>
        </div>
      </div>
      ${rows.join("<br>")}
      <div style="margin-top:8px;font-size:12px;">
        Source: NSW Rural Fire Service${link ? ` · <a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">Fires Near Me</a>` : ""}
      </div>
    </div>`;
}

export function registerRfsFiresNearMeLayer(vm) {
    vm.mapVM.registerPollingLayer("rfs-fires", {
        label: "RFS Fires Near Me",
        menuGroup: "Warnings",
        refreshMs: 5 * 60 * 1000, // 5 min poll
        visibleByDefault: localStorage.getItem("ov.rfs-fires") || false,

        fetchFn: () =>
            new Promise((resolve, reject) => {
                chrome.runtime.sendMessage({ type: "rfs" }, function (response) {
                    if (!response || response.error || !Array.isArray(response.features)) {
                        reject(new Error("rfs-fires fetch failed: " + (response?.httpCode ?? "no response")));
                    } else {
                        resolve(response);
                    }
                });
            }),

        drawFn: (layerGroup, data) => {
            if (!data?.features?.length) return;

            data.features.forEach((feature) => {
                if (!feature?.properties) return;
                const { points, areas } = rfsIncidentShapes(feature);
                if (points.length === 0 && areas.length === 0) return;

                const level = rfsAlertLevel(feature);
                const html = popupHtml(feature, level);
                const popupOptions = { maxWidth: 380, pane: "pane-popup-top" };

                // The mapped fire area: grey like Fires Near Me, outlined in the alert level's colour.
                areas.forEach((rings) => {
                    layerGroup.addLayer(
                        L.polygon(rings, {
                            color: level.colour,
                            weight: 2,
                            fillColor: "#424242",
                            fillOpacity: 0.35,
                            pane: "pane-lowest-plus",
                        }).bindPopup(html, popupOptions),
                    );
                });

                points.forEach((latLng) => {
                    layerGroup.addLayer(
                        L.marker(latLng, {
                            icon: L.divIcon({
                                className: "lh-rfs-fire-icon",
                                html: iconSvg(level, 28),
                                iconSize: [28, 28],
                                iconAnchor: [14, 14],
                                popupAnchor: [0, -14],
                            }),
                            // Higher alert levels sit on top where incidents overlap.
                            zIndexOffset: level.rank * 1000,
                        }).bindPopup(html, popupOptions),
                    );
                });
            });
        },
    });
}
