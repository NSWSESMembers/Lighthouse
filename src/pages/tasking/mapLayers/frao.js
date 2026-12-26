import BeaconClient from "../../../shared/BeaconClient";
import L from "leaflet";
import { fetchWindow } from "../utils/configFilters.js";

const NSW_LGA_QUERY_URL =
    "https://six.lighthouse-extension.com/arcgis/rest/services/public/NSW_Administrative_Boundaries/MapServer/1/query";


async function fetchFRAOSAsync(startDate, endDate, apiHost, userId, token) {
    console.log("Fetching FRAOS from Beacon");
    const response = await BeaconClient.frao.search(startDate, endDate, { host: apiHost, userId, token });
    return { ok: true, data: response };
}

/**
 * Choose the boundary features for a FRAO's councils from a broad
 * `lganame LIKE '%NAME%'` result. Beacon's names don't always match the
 * boundary service exactly (PARRAMATTA vs CITY OF PARRAMATTA, SUTHERLAND vs
 * SUTHERLAND SHIRE), but a substring match alone also pulls in unrelated
 * councils (LIVERPOOL -> LIVERPOOL PLAINS, SYDNEY -> UNINCORPORATED - SYDNEY
 * HARBOUR AREA). So: an exact name match wins; only a council with no exact
 * match falls back to the features whose name contains it.
 */
export function pickLgaFeatures(lgas, features) {
    const nameOf = (f) => String(f?.properties?.lganame ?? "").toUpperCase();
    const picked = new Set();
    for (const lga of lgas) {
        const name = String(lga).toUpperCase();
        const exact = features.filter(f => nameOf(f) === name);
        const matches = exact.length ? exact : features.filter(f => nameOf(f).includes(name));
        matches.forEach(f => picked.add(f));
    }
    return features.filter(f => picked.has(f));
}

async function FRAOToUnionAsync(lgas) {
    // lgas: array of strings
    const names = lgas.map(lga => String(lga).toUpperCase());

    // Build ArcGIS "IN" clause: lganame IN ('PARRAMATTA','CUMBERLAND',...)
    const where = names
        .map(n => {
            const esc = String(n).replace(/'/g, "''");
            return `lganame LIKE '%${esc}%'`;
        })
        .join(' OR ');
    const params = new URLSearchParams({
        f: "geojson",
        where,
        outFields: "*",
        returnGeometry: "true",
    });

    const url = `${NSW_LGA_QUERY_URL}?${params.toString()}`;

    try {
        const resp = await fetch(url);
        if (!resp.ok) {
            const text = await resp.text();
            console.error("NSW LGA query failed", resp.status, text);
            return { message: "NSW LGA query failed", status: resp.status };
        }

        const geojson = await resp.json();

        const features = pickLgaFeatures(names, geojson.features || []);
        if (features.length === 0) {
            return { message: "No LGAs found for supplied values", where };
        }

        return {
            type: "FeatureCollection",
            features,
        };

    } catch (err) {
        console.error("Error talking to NSW LGA service", err);
        return { message: "Error talking to NSW LGA service", error: String(err) };
    }
}

export function renderFRAOSLayer(vm, map, getToken, apiHost, params) {
    vm.mapVM.registerPollingLayer("fraos", {
        label: "Active FRAOs",
        menuGroup: "NSW SES Geoservices",
        refreshMs: 600000, // 10 min
        visibleByDefault: localStorage.getItem(`ov.fraos`) || false,
        fetchFn: async () => {
            // Ends now: no look-ahead for FRAOs.
            const { start } = fetchWindow(vm.config);
            const end = new Date();

            const t = await getToken(); // blocks until token is ready
            const res = await fetchFRAOSAsync(
                start,
                end,
                apiHost,
                params.userId,
                t
            );
            if (!res.ok) throw new Error("frao fetch failed: " + res.status);

            const activeFRAOs = res.data.results.filter(frao => frao.EndTime === null);

            // Only return FRAO + list of LGAs, no polygons yet
            const fraosForDrawing = activeFRAOs.map(frao => ({
                ...frao,
                lgas: frao.LgaMappings.map(m => m.LgaName),
            }));

            return fraosForDrawing;
        },

        drawFn: (layerGroup, data) => {
            if (!data) return;

            // Clear existing layers
            layerGroup.clearLayers();

            // Token to invalidate older draw runs (if layer refreshes while we’re still waiting on SIX)
            const drawRunId = Symbol("frao-draw-run");
            renderFRAOSLayer._lastDrawRunId = drawRunId;

            const getPastelColor = (index) => {
                const hue = (index * 137.508) % 360;
                // Avoid light green, blue, and cyan hues by shifting the hue range
                const adjustedHue = (hue >= 60 && hue <= 240) ? (hue + 120) % 360 : hue;
                return `hsl(${adjustedHue}, 60%, 80%)`;
            };

            // Returned so the layer status waits for the boundaries before
            // counting what was drawn.
            return Promise.all(data.map((f, idx) => {
                if (!f || !Array.isArray(f.lgas) || f.lgas.length === 0) return null;

                const color = getPastelColor(idx);

                // For each FRAO, call SIX and draw as soon as it returns
                return FRAOToUnionAsync(f.lgas)
                    .then((polygonGeoJson) => {
                        // If a newer draw run started, ignore this result
                        if (renderFRAOSLayer._lastDrawRunId !== drawRunId) return;
                        if (!polygonGeoJson || polygonGeoJson.message) return;

                        const polygon = L.geoJSON(polygonGeoJson, {
                            pane: 'pane-lowest',
                            style: {
                                color,
                                weight: 2,
                                fillColor: color,
                                fillOpacity: 0.35,
                            },
                        });

                        layerGroup.addLayer(polygon);

                        const bounds = polygon.getBounds();
                        if (bounds && bounds.isValid && bounds.isValid()) {
                            const center = bounds.getCenter();
                            const labelText = `${f.Zone.Code} FRAO ${f.FRAONumber}`;

                            const labelMarker = L.marker(center, {
                                interactive: false,
                                pane: 'pane-lowest-plus',
                                icon: L.divIcon({
                                    className: "frao-label",
                                    html: labelText,
                                }),
                            });

                            layerGroup.addLayer(labelMarker);
                        }
                    })
                    .catch((err) => {
                        console.error("Error fetching/drawing FRAO polygon from SIX", err);
                    });
            }));
        }

    });

    // if the HQ filter changes we need to redraw the boundaries
    vm.config.incidentFilters.subscribe(() => {
        const online = vm.mapVM.onlineLayers.get("unit-boundary");
        const isVisible = online && map.hasLayer(online.layerGroup);
        if (!isVisible) return;
        vm.mapVM.refreshPollingLayer("unit-boundary");
    });
}