/* eslint-disable @typescript-eslint/no-this-alias */
global.jQuery = $;

import { beaconSiteEnvironment, blockUnlessOpenedFromBeacon } from '../../shared/beaconEnvironments.js';
import BeaconClient from '../../shared/BeaconClient.js';
import { onBeaconAuthError } from '../../shared/BeaconClient/core/request.js';
import { isSimulationUnavailable } from '../../shared/cadenceSimulation.js';
const BeaconToken = require('../lib/shared_token_code.js');
import { startBeaconSignalRConnection, stopBeaconSignalRConnection, connectionStatus, connectionRecovered, getConnectionStatus, messageReceived } from './signalr/connection.js';
import { createCatchUpScheduler } from './signalr/catchUp.js';
import { setPushModeEnabled } from './signalr/pushMode.js';
import { tabDormancy } from './utils/tabDormancy.js';
import { createNewIncidentAlerter } from './utils/newIncidentAlert.js';
import { getSubject } from './signalr/subjects.js';

require('../lib/shared_chrome_code.js'); // side-effect


import { showAlert } from './components/windowAlert.js';
import { describeBeaconError } from './utils/beaconError.js';
import { fmtRelative } from './utils/common.js';

import { ResizeDividers } from './resize.js';
import { initPopupAutoPan } from './utils/popupAutoPan.js';
import { initPopupDrag } from './utils/popupDrag.js';
import { installDropdownPortal } from './utils/dropdownPortal.js';
import { guardMiniMapEcho } from './utils/miniMapEcho.js';
import { addOrUpdateJobMarker, removeJobMarker } from './markers/jobMarker.js';
import { attachAssetMarker, detachAssetMarker } from './markers/assetMarker.js';
import { attachUnmatchedAssetMarker, detachUnmatchedAssetMarker } from './markers/assetMarker.js';

import { MapVM } from './viewmodels/Map.js';

import { JobTimeline } from "./viewmodels/JobTimeline.js";
import { TeamTimeline } from "./viewmodels/TeamTimeline.js";

import { CreateOpsLogModalVM } from "./viewmodels/OpsLogModalVM.js";
import { SendSMSModalVM } from "./viewmodels/SMSTeamModalVM.js";
import { JobStatusConfirmModalVM } from "./viewmodels/JobStatusConfirmModalVM.js";
import { CallOffModalVM } from "./viewmodels/CallOffModalVM.js";
import { OpsLogResolveModalVM } from "./viewmodels/OpsLogResolveModalVM.js";
import { TrackableAssetsModalVM } from "./viewmodels/TrackableAssetsModalVM.js";
import { SimulatedExerciseVM } from "./viewmodels/SimulatedExerciseVM.js";
import IncidentImagesModalVM from "./viewmodels/IncidentImagesModalVM";

import { installAlerts, registerAlertRule } from './components/alerts.js';
import { LegendControl } from './components/legend.js';
import { SpotlightSearchVM } from "./components/spotlightSearch.js";
import { registerAcronymTextBinding } from "./components/acronymText.js";
import { matchesHotkeyEvent } from "./utils/hotkeyMatch.js";


import { Asset } from './models/Asset.js';
import { Tasking } from './models/Tasking.js';
import { Team, bumpDefaultAssetTick, setDefaultAssetApiUrl, setDefaultAssetTokenGetter } from './models/Team.js';
import { setDriveTimeTokenGetter } from './utils/driveTime.js';
import { Job } from './models/Job.js';
import { Sector } from './models/Sector.js';
import { Tag } from "./models/Tag.js";

import { Enum } from './utils/enum.js';

import { fetchSharedDefaults } from './utils/defaultAssetSync.js';
import { jobMatchesConfigFilters, teamMatchesConfigFilters, filterDescriptionsToEnumIds, fetchWindow } from './utils/configFilters.js';
import { computeMatchedAssetsForTeam, setTeamAssets, unlinkTeam, unlinkAsset, isAssetUnmatched } from './utils/assetTeamMatching.js';
import { compareByKey, compareJobsByKey } from './utils/tableSort.js';
import { buildJobSuggestionPool, buildTeamSuggestionPool, filterJobsBySearchTerm, filterTeamsBySearchTerm } from './utils/searchMatching.js';
import { createSearchSuggest } from './utils/searchSuggest.js';
import { createMarkerBatcher } from './utils/markerBatcher.js';
import { subscribeMembership } from './utils/arrayChanges.js';
import { selectJobsToDrop } from './utils/jobSweep.js';
import { mapJobNotificationToJobJson, withJobReceivedFallback } from './utils/pushNotificationMapping.js';
import { buildSmsRecipientsFromTeam, buildSmsPrefillFromTasking, buildSmsPrefillFromJob, buildSmsPrefillFromJobs } from './utils/smsHelpers.js';
import { decodeJwtSub } from './utils/jwt.js';
import { debounce } from './utils/debounce.js';
import { parseSearchParams } from './utils/urlParams.js';

import { ConfigVM, DEFAULT_MAP_MAX_ZOOM } from './viewmodels/Config.js';
import { initHqCoverageMap } from './components/hqCoverageMap.js';

import { installSlideVisibleBinding } from "./bindings/slideVisible.js";
import { installStatusFilterBindings } from "./bindings/statusFilters.js";
import { installRowVisibilityBindings } from "./bindings/rowVisibility.js";
import { installDragDropRowBindings } from "./bindings/dragDropRows.js";
import { installSortableArrayBindings } from "./bindings/sortableArray.js";
import { noBubbleFromDisabledButtonsBindings } from "./bindings/noBubble.js"
import { installFlashOnChangeBinding } from "./bindings/flashOnChange.js";
import { installRowTransitionBindings } from "./bindings/rowTransitions.js";
import "./bindings/fastTooltip.js";  // registers ko.bindingHandlers.fastTooltip
import "./bindings/holdHeight.js";   // registers ko.bindingHandlers.holdHeight
import "./bindings/holdToConfirm.js";  // registers ko.bindingHandlers.holdToConfirm
import "./bindings/fitInPane.js";    // registers ko.bindingHandlers.fitInPane
import "./bindings/dateTime24.js";   // registers ko.bindingHandlers.dateTime24
import "./bindings/bsDropdownOpen.js";  // registers ko.bindingHandlers.bsDropdownOpen
import "./bindings/compactBelow.js";  // registers ko.bindingHandlers.compactBelow

import { registerTransportCamerasLayer } from "./mapLayers/transport.js";
import { registerAircraftLayer } from "./mapLayers/aircraft.js";
import { registerEnrouteLinesLayer } from "./mapLayers/enrouteLines.js";
import { registerIncidentPhotosLayer } from "./mapLayers/incidentPhotos.js";
import { registerUnitBoundaryLayer } from "./mapLayers/geoservices.js";
import { registerSESZonesGridLayer } from "./mapLayers/geoservices.js";
import { registerSESClustersLayer } from "./mapLayers/geoservices.js";
import { registerSESUnitsZonesHybridGridLayer } from "./mapLayers/geoservices.js";
import { registerSESUnitLocationsLayer } from "./mapLayers/geoservices.js";
import { registerTransportIncidentsLayer } from "./mapLayers/transport.js";
import { renderFRAOSLayer } from "./mapLayers/frao.js";
import { registerHazardWatchWarningsLayer } from "./mapLayers/hazardwatch.js"
import { registerRfsFiresNearMeLayer } from "./mapLayers/rfs.js";
import { registerPowerBoundariesGridLayer } from "./mapLayers/power.js";
import { registerPowerOutagesLayers } from "./mapLayers/powerOutages.js";
import { registerWaterNSWBoundariesLayer, registerEPAContaminationSitesLayer } from "./mapLayers/waternsw.js";
import { registerFloodSmartLayers } from "./mapLayers/floodsmart.js";
import { registerCouncilCamerasLayers } from "./mapLayers/councilCameras.js";
import { basemapKeepBuffer } from "./utils/basemapKeepBuffer.js";
import { withEdgeBuffer } from "./utils/basemapEdgeBuffer.js";
import { layerStatusView, summarizeLayerStatuses } from "./utils/layerStatus.js";
import {
    PRESETS_STORAGE_KEY, PRESET_ICONS, MAX_PINNED, MAX_NAME_LENGTH,
    parsePresets, serialisePresets, cleanName, newPresetId,
    presetState, presetToggleChanges, setPinned, missingDefaults, restoreDefaults, isDefaultPresets, listNames,
} from "./utils/layerPresets.js";
import { captureMapLayers, applyMapLayers } from "./utils/sharedMapLayers.js";
import { registerNSWDeclaredDamsLayer } from "./mapLayers/dams.js";
import { registerBOMLandWarningsLayer } from "./mapLayers/bom.js";
import { registerRainRadarLayer } from "./mapLayers/rainviewer.js";
import { registerTerrainLayers } from "./mapLayers/terrain.js";
import { registerPastFloodLayers } from "./mapLayers/pastFloods.js";
import { registerCollabLayers, getWritableCollabLayers, startAddMarkerFlow } from "./mapLayers/collabLayer.js";
import {
    registerBOMRainfallLayer,
    registerBOMRadarLayer,
    registerBOMAllFloodLevelsLayer,
    registerBOMSatTrueColorLayer,
    registerBOMThunderstormTrackingLayer,
    registerBOMWindLayer,
    registerBOMMSLPLayer,
    registerBOMLightningLayer,
    registerBOMLightning24hLayer,
    registerBOMTsunamiLayer,
    registerBOMTropicalCycloneLayer,
    registerBOMFireDangerRatingLayer,
    registerBOMHeatwaveLayer,
    registerBOMHazardousSurfLayer,
    registerBOMCoastalHazardLayer,
    registerBOMRoadWeatherLayer,
    registerBOMSurfaceGustLayer,
    registerBOMSurfaceTempLayer,
    registerBOMFireBehaviourIndexLayer,
    registerBOMHazardousWindLayer,
    registerBOMFloodWarningBoundariesLayer,
    registerBOMFireWeatherDistrictsLayer,
    registerBOMSevereThunderstormWarningLayer,
    registerBOMSevereThunderstormCellsLayer,
    registerBOMVolcanicAshLayer,
    registerBOMSeaSurfaceTempLayer
} from "./mapLayers/weather.js";

import { fetchHqDetailsSummary } from './utils/hqSummary.js';
import { createRefreshScheduler } from './utils/refreshScheduler.js';
import { handleTaskingPush } from './signalr/taskingPush.js';

import { installModalHotkeys } from './components/modalHotKeys.js';
import { installMapContextMenu } from "./components/mapContextMenu.js";


import * as bootstrap from 'bootstrap5'; // gives you Modal, Tooltip, etc.


var $ = require('jquery');

var L = require('leaflet');
require('leaflet.vectorgrid');

var esri = require('esri-leaflet');

var MiniMap = require('leaflet-minimap');

var esriVector = require('esri-leaflet-vector');

import GeoSearchControl from 'leaflet-geosearch/lib/SearchControl';
import { AwsLambdaGeocoderProvider } from './utils/geocode.js';
import { needsHostPermission, requestHostPermission } from '../../shared/optionalHostPermission.js';



require('leaflet-easybutton');
require('leaflet-routing-machine');
require('leaflet-svg-shape-markers');



import 'leaflet.polylinemeasure';

//css order reasons... load this last
import '../../../styles/pages/tasking.css';
import '../../../styles/pages/darkmode.css';
import { dropCostlySiblingRules } from './utils/siblingRules.js';

// Before anything is drawn (see utils/siblingRules.js).
dropCostlySiblingRules();


let token = '';
let tokenExp = '';

let resolveTokenReady;
const tokenReady = new Promise((resolve) => {
    resolveTokenReady = resolve;
});



const defaultSvgIcon = L.divIcon({
    className: "default-svg-marker",
    html: `
    <svg width="26" height="42" viewBox="0 0 26 42" xmlns="http://www.w3.org/2000/svg">
      <path d="M13 0C5.8 0 0 5.8 0 13c0 9.7 13 29 13 29s13-19.3 13-29C26 5.8 20.2 0 13 0z"
            fill="#2A81CB"/>
      <circle cx="13" cy="13" r="5" fill="#ffffff"/>
    </svg>
  `,
    iconSize: [26, 42],
    iconAnchor: [13, 42],
    popupAnchor: [0, -36],
});

const defaultRedSvgIcon = L.divIcon({
    className: "default-svg-marker",
    html: `
    <svg width="26" height="42" viewBox="0 0 26 42" xmlns="http://www.w3.org/2000/svg">
      <path d="M13 0C5.8 0 0 5.8 0 13c0 9.7 13 29 13 29s13-19.3 13-29C26 5.8 20.2 0 13 0z"
            fill="#cb2a2aff"/>
      <circle cx="13" cy="13" r="5" fill="#ffffff"/>
    </svg>
  `,
    iconSize: [26, 42],
    iconAnchor: [13, 42],
    popupAnchor: [0, -36],
});

// Beacon member id (the JWT's `sub` claim), decoded from the access token
// purely for UI purposes -- deciding whether to show/hide the collaborative
// map layers' Edit/Delete-marker, Add-marker and Delete-layer controls for
// read-only/delete-restricted layers. This has to be `sub` specifically
// (not params.personId or params.userId) because it's what
// lambda/map-layers-v2's verifyBeaconToken.js hands the Lambda as the
// caller's *verified* identity -- the Lambda is the one that actually
// enforces these permissions from its own signature-checked copy of the
// token; decoding it again here just lets the UI predict that outcome
// instead of the user hitting a 403 after the fact. No verification happens
// client-side -- an untrusted decode would be pointless as a security
// control, which is exactly why enforcement lives server-side.
let currentMemberId = null;

// See utils/jwt.js for decodeJwtSub.

/** Sync getter for the current member id -- see currentMemberId above. */
function getMemberId() {
    return currentMemberId;
}

/**
 * Set the current token and wake any waiters.
 */
function setToken(newToken, newTokenExp) {
    token = newToken;
    tokenExp = newTokenExp;
    currentMemberId = decodeJwtSub(newToken);

    if (resolveTokenReady) {
        // First token arrival unblocks anyone awaiting getToken()
        resolveTokenReady(token);
        // Optional: keep future awaiters instant if they call before refresh:
        resolveTokenReady = null;
    }
}

/**
 * Async getter that only resolves once a token exists.
 */
async function getToken() {
    if (token) return token;     // already have one → return immediately
    return tokenReady;           // wait for first setToken() call
}


const params = getSearchParameters();
blockUnlessOpenedFromBeacon(params);
const apiHost = params.host
const sourceUrl = params.source

// Every BeaconClient call takes a trailing context object; this builds it from
// the page's host/userId plus a token (and any per-call extras like onProgress).
const beaconCtx = (tkn, extra) => ({ host: apiHost, userId: params.userId, token: tkn, ...extra });

// For CADence exercise calls: the newest Beacon token after the backend
// refuses one (see feedRequest in shared/cadenceSimulation.js). Re-reads the
// stored token, renewed if it's about to expire; a newer one reaches setToken.
const refreshCadenceToken = () => BeaconToken.freshBeaconToken(apiHost, params.source);

// Collaborative map layer markers are attributed to the Beacon Person
// record (params.personId), not the login/account id (params.userId) --
// these are separate id systems in Beacon's data model (see
// BeaconClient/people.js), so userId must never be used as a stand-in
// here even if personId happens to be missing.
const markerActorId = params.personId;

// Tell Team model which API URL to use for shared default-asset pushes
setDefaultAssetApiUrl(sourceUrl);
setDefaultAssetTokenGetter(() => getToken());
setDriveTimeTokenGetter(() => getToken());

var ko;
var myViewModel;


if (params.source === "https://trainbeacon.ses.nsw.gov.au") {
    document.body.classList.add("env-trainbeacon");
}

if (params.source === "https://devbeacon.ses.nsw.gov.au") {
    document.body.classList.add("env-devbeacon");
}

/////////DATA REFRESH CODE   

// --- Leaflet map with Esri basemap
const map = L.map('map', {
    zoomControl: true, // 1 / 10th of the original zoom step
    zoomSnap: .5,
    maxZoom: DEFAULT_MAP_MAX_ZOOM, // The "Zoom in as far as" config option replaces this
    // Faster debounce time while zooming
    wheelDebounceTime: 50,
    // Long-press opens the map context menu on touch. Leaflet only turns this
    // on for mobile Safari, but iPadOS browsers report a desktop Mac user agent.
    // Other touch browsers fire a native contextmenu on long-press already.
    tapHold: L.Browser.safari && L.Browser.touchNative
}).setView([-33.8688, 151.2093], 11);

// Keep popup auto-pan padding aware of whatever's actually docked in the
// map's corners (alerts banners, zoom/measure tools, legend, ...) so
// popups can't open underneath that floating chrome.
initPopupAutoPan(map);

// A grip on every popup to drag it out of the way; it snaps back on close.
initPopupDrag(map);


installMapContextMenu({
    map,
    geocodeEndpoint: 'https://lambda.lighthouse-extension.com/lad_v2/geocode',
    geocodeMarkerIcon: defaultSvgIcon,
    geocodeRedMarkerIcon: defaultRedSvgIcon,
    geocodeMaxResults: 10,
    getToken,
    onGeocodeResultClicked: (_r) => {
        // TODO: replace with real action
    },
    // myViewModel isn't constructed yet at this point in the file (see the
    // existing `var myViewModel;` module-level pattern below) -- these
    // callbacks only run later, on an actual right-click, by which point
    // it's fully populated.
    canAddMarker: () => getWritableCollabLayers(myViewModel, getMemberId).length > 0,
    onAddMarker: (latlng) => startAddMarkerFlow(myViewModel, sourceUrl, markerActorId, latlng, getToken, getMemberId),
});


const polylineMeasure = L.control.polylineMeasure({
    position: 'topleft',
    measureControlLabel: '<i class="fas fa-ruler"></i>', // FontAwesome ruler icon
    unit: 'kilometres',
    showBearings: true,
    clearMeasurementsOnStop: false,
    showClearControl: true,
    showUnitControl: false,

    // Styling
    lineColor: '#db4a29',
    lineWeight: 3,
    lineOpacity: 0.8,
    tempLine: {
        color: '#db4a29',
        weight: 2
    }
});

polylineMeasure.addTo(map);

const geocoder = new AwsLambdaGeocoderProvider({
    endpoint: 'https://lambda.lighthouse-extension.com/lad_v2/geocode',
    getToken,
});

const searchControl = new GeoSearchControl({
    provider: geocoder,
    style: 'button',          // looks like a button that expands
    position: 'topleft',
    autoClose: false,
    retainZoomLevel: false,
    searchLabel: 'Search address…',
    marker: {
        // optional: L.Marker    - default L.Icon.Default
        icon: defaultSvgIcon,
        draggable: false,
    },
    showMarker: true,
    showPopup: true,
    animateZoom: true,
    keepResult: true,
    updateMap: true,
    autoComplete: true,
    autoCompleteDelay: 250,
});

map.addControl(searchControl);

// Leaflet-Geosearch renders a container with class "leaflet-geosearch"
const gsEl = document.querySelector(".leaflet-control-geosearch");
if (gsEl) {
    L.DomEvent.disableScrollPropagation(gsEl);
    L.DomEvent.disableClickPropagation(gsEl);
    L.DomEvent.on(gsEl, "wheel", L.DomEvent.stopPropagation);
    // optional: stop trackpad pinch-zoom triggering map zoom
    L.DomEvent.on(gsEl, "mousewheel", L.DomEvent.stopPropagation);

    // Close it on a click anywhere else, like the toggle does (the text and
    // the found marker stay). Capture phase: the map and lists stop some clicks.
    document.addEventListener("pointerdown", (e) => {
        if (gsEl.classList.contains("active") && !gsEl.contains(e.target)) searchControl.close();
    }, true);
}

// A click on the map clears the found address, like the Geocode here pins.
map.on("click", () => searchControl.clearResults(null, true));



map.createPane('pane-lowest'); map.getPane('pane-lowest').style.zIndex = 300;
map.createPane('pane-lowest-plus'); map.getPane('pane-lowest-plus').style.zIndex = 301;

map.createPane('pane-middle'); map.getPane('pane-middle').style.zIndex = 400;
map.createPane('pane-middle-plus'); map.getPane('pane-middle-plus').style.zIndex = 401;


map.createPane('pane-top'); map.getPane('pane-top').style.zIndex = 600;
map.createPane('pane-top-plus'); map.getPane('pane-top-plus').style.zIndex = 601;


map.createPane('pane-collab'); map.getPane('pane-collab').style.zIndex = 650;
map.createPane('pane-collab-plus'); map.getPane('pane-collab-plus').style.zIndex = 651;


map.createPane('pane-tippy-top'); map.getPane('pane-tippy-top').style.zIndex = 700;
map.createPane('pane-tippy-top-plus'); map.getPane('pane-tippy-top-plus').style.zIndex = 701;

// Fixed above every reorderable pane (the layer order only ever assigns
// 300-702, see utils/layerStack.js stackZIndexes) so popups -- which would
// otherwise sit in Leaflet's default popupPane (also z-index 700, but
// painted before these custom panes and so behind them on tie) -- always
// render above every marker, including the topmost "Incident markers" pane.
map.createPane('pane-popup-top'); map.getPane('pane-popup-top').style.zIndex = 750;


// Font Awesome icon for each section of the Layers menu.
const OVERLAY_GROUP_ICONS = {
    "Collaborative Layers": "fa-users",
    "Council Systems": "fa-landmark",
    "Forecasts": "fa-cloud-sun",
    "Historical Imagery": "fa-history",
    "Infrastructure": "fa-city",
    "NSW SES Geoservices": "fa-map-marked-alt",
    "Radar & Observations": "fa-satellite-dish",
    "Terrain": "fa-mountain",
    "Markers": "fa-map-marker-alt",
    "Warnings": "fa-exclamation-triangle",
};

// Tile rows kept loaded beyond each edge of the map, by device memory.
const BASEMAP_KEEP_BUFFER = basemapKeepBuffer(navigator.deviceMemory);

// Closest any basemap can draw, by scaling up its last real tiles. The map's
// own maxZoom (a config option) sets how much of this is reachable.
const BASEMAP_MAX_ZOOM = 22;

function buildBasemapLayer(key) {
    // --- NSW VECTOR BASEMAP (Topographic style) ---
    if (key === "nsw-vector") {
        const layer = esriVector.vectorTileLayer(
            "https://portal.spatial.nsw.gov.au/vectortileservices/rest/services/Hosted/NSW_BaseMap_VectorTile/VectorTileServer",
            {
                attribution: "© NSW Spatial Services"
            }
        );
        // Leaflet only applies zoom limits from grid (tile) layers, so as the
        // only basemap this left the map's maxZoom at Infinity, which the
        // marker cluster group can't build its zoom levels for. Register its
        // limits the way GridLayer does.
        layer.options.minZoom = 0;
        layer.options.maxZoom = BASEMAP_MAX_ZOOM;
        const { onAdd, onRemove } = layer;
        layer.onAdd = function (map) {
            onAdd.call(this, map);
            map._addZoomLimit(this);
        };
        layer.onRemove = function (map) {
            map._removeZoomLimit(this);
            onRemove.call(this, map);
        };
        return layer;
    }

    // --- NSW RASTER BASEMAPS (tile MapServer) ---
    if (key === "nsw-base") {
        return withEdgeBuffer(L.tileLayer(
            "https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Base_Map/MapServer/tile/{z}/{y}/{x}",
            {
                maxNativeZoom: 19,
                maxZoom: BASEMAP_MAX_ZOOM,
                keepBuffer: BASEMAP_KEEP_BUFFER,
                attribution: "© NSW Spatial Services"
            }
        ));
    }

    if (key === "nsw-imagery") {
        return withEdgeBuffer(L.tileLayer(
            "https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/tile/{z}/{y}/{x}",
            {
                maxNativeZoom: 20,
                maxZoom: BASEMAP_MAX_ZOOM,
                keepBuffer: BASEMAP_KEEP_BUFFER,
                attribution: "© NSW Spatial Services"
            }
        ));
    }

    // --- EXISTING ESRI BASEMAPS ---
    // Reach the same zoom on every basemap by scaling up their last tiles
    // (zoom 16 on Dark and Gray) rather than capping the map.
    // (esri merges these options into its shared config, so read
    // maxNativeZoom first to keep repeat calls the same.)
    const tiles = esri.BasemapLayer.TILES[key]?.options;
    const nativeMax = tiles ? (tiles.maxNativeZoom ?? tiles.maxZoom) : undefined;
    return withEdgeBuffer(esri.basemapLayer(key, {
        ignoreDeprecationWarning: true,
        keepBuffer: BASEMAP_KEEP_BUFFER,
        ...(tiles ? { maxNativeZoom: nativeMax, maxZoom: BASEMAP_MAX_ZOOM } : {}),
    }));
}


const minimapInitialKey = localStorage.getItem("map.base") || "Topographic";
var minimapLayer = buildBasemapLayer(minimapInitialKey) || buildBasemapLayer("Topographic");
const miniMapControl = new MiniMap(minimapLayer, { toggleDisplay: true });
// Only the user moving the minimap moves the main map (utils/miniMapEcho.js).
const watchMiniMapGestures = guardMiniMapEcho(miniMapControl);
miniMapControl.addTo(map);
watchMiniMapGestures();

const legend = new LegendControl({ collapsed: true, persist: true });
legend.addTo(map);

ResizeDividers(map)

// Saved basemap. Added now because Leaflet needs a layer with a maxZoom on
// the map before the marker cluster groups are added. The Layers drawer takes
// it over as its current basemap, so switching basemap removes it.
const initialBasemap = (buildBasemapLayer(minimapInitialKey) || buildBasemapLayer("Topographic")).addTo(map);

// how much map an asset popup needs above its pin: it's 360px high at most,
// plus its frame, tip and the pin it sits on
const ASSET_POPUP_ROOM = 450;

function VM() {

    const self = this;

    // Exposed so nested viewmodels/utils that already hold a reference to
    // the root VM (e.g. MapVM's `root` param) can get the current Beacon
    // token without threading a new constructor param through every layer.
    self.getToken = getToken;

    self.mapVM = new MapVM(map, self);

    self.tokenLoading = ko.observable(true);
    self.teamsLoading = ko.observable(true);
    // Assets: a Refresh press in progress, and when the feed last loaded
    self.assetsRefreshing = ko.observable(false);
    self.assetsFetchedAt = ko.observable(null);
    self.jobsLoading = ko.observable(true);
    self.tagsLoading = ko.observable(true);

    // Incidents visibility toggle
    self.incidentsVisible = ko.observable(localStorage.getItem('map.incidentsVisible') !== 'false');
    self.incidentsVisible.subscribe(v => {
        localStorage.setItem('map.incidentsVisible', v ? 'true' : 'false');
        self.mapVM.setIncidentsVisible(v);
    });

    self.pageIsLoading = ko.pureComputed(() => {
        return self.tokenLoading() || self.tagsLoading();
    });

    // Registries
    self.teamsById = new Map();
    self.jobsById = new Map();
    self.taskingsById = new Map();
    self.assetsById = new Map();
    self.sectorsById = new Map();
    self.personNamesById = new Map(); // personId -> Promise<string>, caches + dedupes concurrent lookups

    /**
     * Resolve a Beacon person ID to their display name, caching the result
     * (and de-duping concurrent lookups for the same id, since the cache
     * stores the in-flight Promise itself). Falls back to the raw id string
     * if the lookup fails.
     */
    self.resolvePersonName = function (personId) {
        const idStr = String(personId);
        if (self.personNamesById.has(idStr)) return self.personNamesById.get(idStr);

        const pending = (async () => {
            try {
                const tk = await getToken();
                const person = await BeaconClient.people.getSimplePerson(idStr, beaconCtx(tk));
                return person?.FullName || idStr;
            } catch (err) {
                console.warn('Failed to resolve person name for', idStr, err);
                return idStr;
            }
        })();

        self.personNamesById.set(idStr, pending);
        return pending;
    };

    // Global collections
    self.teams = ko.observableArray();
    self.jobs = ko.observableArray();
    self.taskings = ko.observableArray();
    self.trackableAssets = ko.observableArray([]);
    self.sectors = ko.observableArray([]);

    // Shared 30s ticker used by assets for relative-time labels
    self.relativeUpdateTick30s = ko.observable(0);
    setInterval(() => {
        self.relativeUpdateTick30s(self.relativeUpdateTick30s() + 1);
    }, 1000 * 30);

    // Asset popup: when the feed last loaded. It's polled every 30s, so
    // anything under a minute is "just now"; older means fetches are failing.
    self.assetsFetchedAgo = ko.pureComputed(() => {
        self.relativeUpdateTick30s();
        const at = self.assetsFetchedAt();
        if (!at) return '';
        return Date.now() - at.getTime() < 60000 ? 'just now' : fmtRelative(at);
    });

    self.allTags = ko.observableArray([]);

    ///opslog short cuts
    self.CreateOpsLogModalVM = new CreateOpsLogModalVM(self);
    self.SendSMSModalVM = new SendSMSModalVM(self);
    self.selectedJob = ko.observable(null);

    self.trackableAssetsModalVM = new TrackableAssetsModalVM(self);

    // CADence simulated exercises (Train/Test Beacon only). The exercise is
    // chosen on Lighthouse's CADence Simulated Exercise page and LAD follows
    // it: while one is chosen, fetchAllTrackableAssets reads the radio feed
    // from the exercise instead of Beacon. See viewmodels/SimulatedExerciseVM.js
    // and shared/cadenceSimulationShare.js.
    self.simulatedExercise = new SimulatedExerciseVM({
        host: apiHost,
        getToken,
        refreshToken: refreshCadenceToken,
        onSelectionChange: () => self.fetchAllTrackableAssets(),
        openPage: () => self.openSimulatedExercisePage(),
    });
    // Registered before installAlerts() runs, so the alert overlay picks it up.
    registerAlertRule(() => self.simulatedExercise.alertRules());

    // The map alert's "change" item and the ended banner's link: open the
    // CADence Simulated Exercise page with LAD's own Beacon parameters, in
    // one tab that's reused if it's already open.
    self.openSimulatedExercisePage = function () {
        const url = new URL('simulatedexercise.html' + window.location.search, window.location.href);
        window.open(url.href, 'lh-simulated-exercise');
    };

    self.jobStatusConfirmVM = new JobStatusConfirmModalVM(self);
    self.callOffVM = new CallOffModalVM();

    self.incidentImagesVM = new IncidentImagesModalVM({
        getToken,
        apiHost,
        userId: params.userId,
        BeaconClient
    });


    self.openIncidentImages = function (job, e) {
        if (e) { e.stopPropagation?.(); e.preventDefault?.(); }
        if (!job || typeof job.id !== "function") return false;
        self.incidentImagesVM.openForJob(job);
        return false;
    };

    self.attachJobStatusConfirmModal = function (job, newStatus) {
        const modalEl = document.getElementById("JobStatusConfirmModal");
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        const vm = self.jobStatusConfirmVM;
        vm.modalInstance = modal;

        vm.open(job, newStatus);
        modal.show();

        installModalHotkeys({
            modalEl,
            onSave: () => vm.submit?.(),
            onClose: () => modal.hide(),
            allowInInputs: true
        });
    };

    // Runs fn once no dialog is on screen, for one that follows another.
    self.afterModalsHidden = function (fn) {
        const showing = [...document.querySelectorAll('.modal')].find(el => el.style.display === 'block');
        if (!showing) { fn(); return; }
        showing.addEventListener('hidden.bs.modal', () => self.afterModalsHidden(fn), { once: true });
    };

    // send(reason): submit through the caller instead of the status menu path
    // teams: names for the title when the reason covers more than one team
    self.attachCallOffModal = function (tasking, { send = null, teams = "" } = {}) {
        if (!tasking) return;
        const modalEl = document.getElementById("CallOffModal");
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        const vm = self.callOffVM;
        vm.modalInstance = modal;

        vm.open(tasking, send, teams);
        modal.show();

        modalEl.addEventListener('shown.bs.modal', function () {
            document.getElementById('CallOffReasonInput')?.focus();
        }, { once: true });

        installModalHotkeys({
            modalEl,
            onSave: () => vm.submit?.(),
            onClose: () => modal.hide(),
            allowInInputs: true
        });
    };
    self.opsLogResolveVM = new OpsLogResolveModalVM(self);

    self.attachOpsLogResolveModal = function (entry) {
        if (!entry) return;
        const modalEl = document.getElementById("OpsLogResolveModal");
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        const vm = self.opsLogResolveVM;
        vm.modalInstance = modal;

        vm.open(entry, self.jobTimelineVM.job());
        modal.show();

        installModalHotkeys({
            modalEl,
            onSave: () => vm.submit?.(),
            onClose: () => modal.hide(),
            allowInInputs: true
        });
    };

    self.jobTimelineVM = new JobTimeline(self);
    self.teamTimelineVM = new TeamTimeline(self);

    // --- TABLE SORTING MAGIC ---
    self.teamSortKey = ko.observable('callsign');
    self.teamSortAsc = ko.observable(true);
    self.jobSortKey = ko.observable('identifier');
    self.jobSortAsc = ko.observable(false);

    // --- pinning ---
    self.showPinnedTeamsOnly = ko.observable(false);
    self.showPinnedIncidentsOnly = ko.observable(false);

    self.togglePinnedTeamsOnly = () => { self.showPinnedTeamsOnly(!self.showPinnedTeamsOnly()); return true; };
    self.togglePinnedIncidentsOnly = () => { self.showPinnedIncidentsOnly(!self.showPinnedIncidentsOnly()); return true; };

    const normPinId = (v) => (v == null ? '' : String(v));

    self.isTeamPinned = (teamId) => {
        const arr = (self.config && self.config.pinnedTeamIds) ? self.config.pinnedTeamIds() : [];
        return arr.includes(normPinId(teamId));
    };

    self.isIncidentPinned = (jobId) => {
        const arr = (self.config && self.config.pinnedIncidentIds) ? self.config.pinnedIncidentIds() : [];
        return arr.includes(normPinId(jobId));
    };

    self.countPinnedTeams = ko.pureComputed(() => {
        if (!self.config || !self.config.pinnedTeamIds) return 0;
        const pinnedIds = new Set((self.config.pinnedTeamIds() || []).map(id => normPinId(id)));
        return self.filteredTeams().filter(t => pinnedIds.has(normPinId(t.id()))).length;
    });

    self.countPinnedIncidents = ko.pureComputed(() => {
        if (!self.config || !self.config.pinnedIncidentIds) return 0;
        const pinnedIds = new Set((self.config.pinnedIncidentIds() || []).map(id => normPinId(id)));
        return self.filteredJobs().filter(j => pinnedIds.has(normPinId(j.id()))).length;
    });

    self.toggleTeamPinned = (teamId) => {
        if (!self.config || !self.config.pinnedTeamIds) return false;
        const id = normPinId(teamId);
        const arr = self.config.pinnedTeamIds();
        if (arr.includes(id)) self.config.pinnedTeamIds.remove(id);
        else self.config.pinnedTeamIds.push(id);
        self.config.save?.();
        if (self.countPinnedTeams() === 0) {
            self.showPinnedTeamsOnly(false);
        }
        return true;
    };

    self.toggleIncidentPinned = (jobId) => {
        if (!self.config || !self.config.pinnedIncidentIds) return false;
        const id = normPinId(jobId);
        const arr = self.config.pinnedIncidentIds();
        if (arr.includes(id)) self.config.pinnedIncidentIds.remove(id);
        else self.config.pinnedIncidentIds.push(id);
        self.config.save?.();
        if (self.countPinnedIncidents() === 0) {
            self.showPinnedIncidentsOnly(false);
        }
        return true;
    };

    // --- sorted arrays ---
    // No input/key cache here: the comparator reads each team's sort value
    // (e.g. taskedJobCount), so a re-evaluation with the same list, key and
    // direction means one of those values changed and the list must re-sort.
    // Returning a cached order would show a stale order and drop those
    // dependencies. The rateLimit below batches bursts of changes.
    self.sortedTeams = ko.pureComputed(function () {
        const key = self.teamSortKey();
        const asc = self.teamSortAsc();
        const input = self.listedTeams();
        // See utils/tableSort.js for the comparator itself.
        return input.slice().sort((a, b) => compareByKey(a, b, key, asc));
    }).extend({ rateLimit: { timeout: 100, method: 'notifyWhenChangesStop' } });

    // Same as sortedTeams: no cache, so a change to an incident's sort value
    // (status, type, unit) re-sorts the list.
    self.sortedJobs = ko.pureComputed(function () {
        const key = self.jobSortKey();
        const asc = self.jobSortAsc();
        const input = self.listedJobs();
        // See utils/tableSort.js for the comparator itself.
        return input.slice().sort((a, b) => compareJobsByKey(a, b, key, asc));
    });

    // --- UI updater shared helper ---
    function updateSortHeaderUI(th, asc) {
        var thead = th.parentNode.parentNode; // <tr> -> <thead>
        // reset siblings
        Array.prototype.forEach.call(thead.querySelectorAll('th.sortable'), function (h) {
            h.setAttribute('aria-sort', 'none');
            var i = h.querySelector('.sort-icon');
            if (i) { i.classList.remove('fa-sort-up', 'fa-sort-down'); i.classList.add('fa-sort'); }
        });
        // set selected
        th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
        var icon = th.querySelector('.sort-icon');
        if (icon) {
            icon.classList.remove('fa-sort');
            icon.classList.toggle('fa-sort-up', asc);
            icon.classList.toggle('fa-sort-down', !asc);
        }
    }

    // --- KSB-safe click handlers using data-sort-key ---
    self.setTeamSortFromElement = function (_, e) {
        var th = e.currentTarget;
        var key = th.getAttribute('data-sort-key');
        if (!key) return;
        if (self.teamSortKey() === key) self.teamSortAsc(!self.teamSortAsc());
        else { self.teamSortKey(key); self.teamSortAsc(true); }
        updateSortHeaderUI(th, self.teamSortAsc());
    };

    self.setJobSortFromElement = function (_, e) {
        var th = e.currentTarget;
        var key = th.getAttribute('data-sort-key');
        if (!key) return;

        if (self.jobSortKey() === key) self.jobSortAsc(!self.jobSortAsc());
        else { self.jobSortKey(key); self.jobSortAsc(true); }

        updateSortHeaderUI(th, self.jobSortAsc());
    };

    // initialize default icons on first render ---
    ko.tasks.schedule(function () {
        var thTeams = document.querySelector('.teams thead th.sortable[data-sort-key="' + self.teamSortKey() + '"]');
        if (thTeams) updateSortHeaderUI(thTeams, self.teamSortAsc());
        var thJobs = document.querySelector('.jobs thead th.sortable[data-sort-key="' + self.jobSortKey() + '"]');
        if (thJobs) updateSortHeaderUI(thJobs, self.jobSortAsc());
    });

    // --- END TABLE SORTING MAGIC ---

    //Job filtering/searching
    self.jobSearch = ko.observable('');

    // --- Autosuggest for job search ---
    // Build suggestion pool once, recompute when filtered jobs change
    // See utils/searchMatching.js for the pool-building/matching logic.
    self._jobSuggestionPool = ko.pureComputed(() => {
        return buildJobSuggestionPool(self.filteredJobsAgainstConfig());
    }).extend({ rateLimit: { timeout: 300, method: 'notifyWhenChangesStop' } });

    // Dropdown state and handlers -- see utils/searchSuggest.js.
    const jobSuggest = createSearchSuggest(ko, { search: self.jobSearch, pool: self._jobSuggestionPool, inputId: 'jobSearch' });
    self.clearJobSearch = jobSuggest.clear;
    self.jobSearchSuggestions = jobSuggest.suggestions;
    self.jobSearchActiveIndex = jobSuggest.activeIndex;
    self.jobSearchShowSuggestions = jobSuggest.showSuggestions;
    self.pickJobSuggestion = jobSuggest.pick;
    self.jobSearchKeyDown = jobSuggest.keyDown;
    self.jobSearchBlur = jobSuggest.blur;
    self.jobSearchFocus = jobSuggest.focus;

    // --- End autosuggest ---

    // Extracted so it can be reused as a single-job admission check (e.g. for
    // SignalR-pushed jobs) as well as the bulk array filter below.
    // See utils/configFilters.js for the actual admission logic.
    self.jobMatchesConfigFilters = function (jb) {
        return jobMatchesConfigFilters(jb, self.config);
    };

    self.filteredJobsAgainstConfig = ko.pureComputed(() => {
        return ko.utils.arrayFilter(this.jobs(), jb => !jb.awaitingFullData() && self.jobMatchesConfigFilters(jb));
    }).extend({ trackArrayChanges: true, rateLimit: { timeout: 50, method: 'notifyWhenChangesStop' } });

    // Sound for new incidents, from either polling or live updates. See
    // utils/newIncidentAlert.js.
    const incidentAlerter = createNewIncidentAlerter({
        enabled: () => self.config.incidentAlertSound(),
        toneFor: (priority) => self.config.incidentAlertToneFor(priority),
        play: (kind) => self.config.playIncidentTone(kind),
    });
    self.filteredJobsAgainstConfig.subscribe((jobs) => incidentAlerter.check(jobs));

    // See utils/searchMatching.js for the term-matching logic. The final
    // admitted set is the same regardless of which of these two independent
    // filters is applied first (it's an intersection either way).
    self.filteredJobs = ko.pureComputed(() => {

        const pinnedOnlyIncidents = self.showPinnedIncidentsOnly();
        const pinnedIncidentIds = (self.config && self.config.pinnedIncidentIds) ? self.config.pinnedIncidentIds() : [];
        const pinnedIncidentSet = new Set((pinnedIncidentIds || []).map(id => String(id)));

        const bySearchTerm = filterJobsBySearchTerm(this.filteredJobsAgainstConfig(), self.jobSearch());

        return ko.utils.arrayFilter(bySearchTerm, jb => {
            if (pinnedOnlyIncidents && !pinnedIncidentSet.has(String(jb.id()))) {
                return false;
            }
            return true;
        });

    }).extend({ trackArrayChanges: true, rateLimit: { timeout: 100, method: 'notifyWhenChangesStop' } });

    // "In map view only" — narrows the incident LIST to jobs inside the
    // current map viewport. Deliberately applied after filteredJobs (which
    // drives the map markers) so panning never adds/removes markers.
    self.showInViewIncidentsOnly = ko.observable(localStorage.getItem('tasking.incidentsInViewOnly') === 'true');
    self.showInViewIncidentsOnly.subscribe(v => localStorage.setItem('tasking.incidentsInViewOnly', v ? 'true' : 'false'));
    self.toggleInViewIncidentsOnly = () => { self.showInViewIncidentsOnly(!self.showInViewIncidentsOnly()); return true; };

    self.mapBounds = ko.observable(null);
    map.on('moveend', () => self.mapBounds(map.getBounds()));
    map.whenReady(() => self.mapBounds(map.getBounds()));

    self.listedJobs = ko.pureComputed(() => {
        const jobs = self.filteredJobs();
        if (!self.showInViewIncidentsOnly()) return jobs;
        const bounds = self.mapBounds();
        if (!bounds) return jobs;
        return jobs.filter(jb => {
            const lat = jb.address.latitude();
            const lng = jb.address.longitude();
            return lat != null && lng != null && bounds.contains([lat, lng]);
        });
    }).extend({ rateLimit: { timeout: 100, method: 'notifyWhenChangesStop' } });

    // Team filtering/searching
    self.teamSearch = ko.observable('');


    // Extracted so it can be reused as a single-team admission check (e.g. for
    // SignalR-pushed teams) as well as the bulk array filter below.
    // See utils/configFilters.js for the actual admission logic.
    self.teamMatchesConfigFilters = function (tm) {
        return teamMatchesConfigFilters(tm, self.config);
    };

    //just filtered against config not against UI searching
    self.filteredTeamsAgainstConfig = ko.pureComputed(() => {
        return ko.utils.arrayFilter(self.teams(), tm => self.teamMatchesConfigFilters(tm));
    }).extend({ trackArrayChanges: true, rateLimit: 50 });

    // --- Autosuggest for team search (same dropdown as job search) ---
    self._teamSuggestionPool = ko.pureComputed(() => {
        return buildTeamSuggestionPool(self.filteredTeamsAgainstConfig());
    }).extend({ rateLimit: { timeout: 300, method: 'notifyWhenChangesStop' } });

    const teamSuggest = createSearchSuggest(ko, { search: self.teamSearch, pool: self._teamSuggestionPool, inputId: 'teamSearch' });
    self.clearTeamSearch = teamSuggest.clear;
    self.teamSearchSuggestions = teamSuggest.suggestions;
    self.teamSearchActiveIndex = teamSuggest.activeIndex;
    self.teamSearchShowSuggestions = teamSuggest.showSuggestions;
    self.pickTeamSuggestion = teamSuggest.pick;
    self.teamSearchKeyDown = teamSuggest.keyDown;
    self.teamSearchBlur = teamSuggest.blur;
    self.teamSearchFocus = teamSuggest.focus;

    self.filteredTeams = ko.pureComputed(() => {
        const pinnedOnlyTeams = self.showPinnedTeamsOnly();
        const pinnedTeamIds = (self.config && self.config.pinnedTeamIds) ? self.config.pinnedTeamIds() : [];
        const pinnedTeamSet = new Set((pinnedTeamIds || []).map(id => String(id)));
        console.log("Filtering teams... filteredTeamsAgainstConfig count:", self.filteredTeamsAgainstConfig().length);
        // Callsign or member name/number -- see utils/searchMatching.js.
        const bySearchTerm = filterTeamsBySearchTerm(self.filteredTeamsAgainstConfig(), self.teamSearch());
        return ko.utils.arrayFilter(bySearchTerm, tm => {
            // pinned-only filter
            return !pinnedOnlyTeams || pinnedTeamSet.has(String(tm.id()));
        })


    }).extend({ trackArrayChanges: true, rateLimit: { timeout: 100, method: 'notifyWhenChangesStop' } });

    // "In map view only" for the team LIST — a team is in view when any of
    // its tracked radio assets is inside the viewport. Applied after
    // filteredTeams (which drives isFilteredIn / asset markers).
    self.showInViewTeamsOnly = ko.observable(localStorage.getItem('tasking.teamsInViewOnly') === 'true');
    self.showInViewTeamsOnly.subscribe(v => localStorage.setItem('tasking.teamsInViewOnly', v ? 'true' : 'false'));
    self.toggleInViewTeamsOnly = () => { self.showInViewTeamsOnly(!self.showInViewTeamsOnly()); return true; };

    // Which list the side drawer shows in the tabbed layouts ("Map Right ·
    // Tabbed" / "Map Left · Tabbed"); the tabs sit in the list headers.
    self.layoutTab = ko.observable(localStorage.getItem('lh.layout.tab') === 'incidents' ? 'incidents' : 'teams');
    self.layoutTab.subscribe(v => localStorage.setItem('lh.layout.tab', v));
    self.showTeamsTab = () => self.layoutTab('teams');
    self.showIncidentsTab = () => self.layoutTab('incidents');
    self.teamsTabSelected = ko.pureComputed(() => String(self.layoutTab() === 'teams'));
    self.incidentsTabSelected = ko.pureComputed(() => String(self.layoutTab() === 'incidents'));

    self.listedTeams = ko.pureComputed(() => {
        const teams = self.filteredTeams();
        if (!self.showInViewTeamsOnly()) return teams;
        const bounds = self.mapBounds();
        if (!bounds) return teams;
        return teams.filter(tm => (tm.trackableAssets() || []).some(a => {
            const lat = a.latitude();
            const lng = a.longitude();
            return lat != null && lng != null && bounds.contains([lat, lng]);
        }));
    }).extend({ rateLimit: { timeout: 100, method: 'notifyWhenChangesStop' } });

    self.filteredTrackableAssets = ko.pureComputed(() => {

        // No assets? Return nothing
        if (!self.trackableAssets) return [];
        // for each filtered team, get their trackable assets and flatten to single array
        // Deduplicate: the same asset can be matched to multiple teams, so flatMap
        // may include duplicates. Without dedup, toggling pinned-only causes KO's
        // trackArrayChanges to emit a 'deleted' change for the duplicate entry even
        // though the asset is still present (retained from the pinned team), which
        // removes the marker with no corresponding 'added' to restore it.
        const seen = new Set();
        return self.filteredTeams().flatMap(t => t.trackableAssets() || []).filter(a => {
            const id = a.id?.();
            if (id == null || seen.has(id)) return false;
            seen.add(id);
            return true;
        });

    }).extend({ trackArrayChanges: true, rateLimit: { timeout: 100, method: 'notifyWhenChangesStop' } });


    self.unmatchedTrackableAssets = ko.pureComputed(() => {
        const all = self.trackableAssets?.() || [];
        const shownTeams = new Set(self.filteredTeamsAgainstConfig());
        return all.filter(a => isAssetUnmatched(a, shownTeams));
    }).extend({ trackArrayChanges: true, rateLimit: { timeout: 100, method: 'notifyWhenChangesStop' } });

    self.sectorsLoading = ko.observable(false);

    // --- Fetch sectors for current filters
    self.fetchAllSectors = async function (hqs) {
        self.sectorsLoading(true);
        const t = await getToken();   // blocks here until token is ready
        try {
            const res = await BeaconClient.sectors.search(hqs, beaconCtx(t, {
                onProgress: (count, total) => console.log(`Fetched ${count} / ${total} sectors...`),
            }));

            // Clear stale sectors from previous HQ selection
            self.sectorsById.clear();
            self.sectors.removeAll();

            const returnedIds = new Set();
            (res?.results || []).forEach(
                (sectorJson) => {
                    returnedIds.add(String(sectorJson.Id));
                    let sector = new Sector(sectorJson);
                    self.sectorsById.set(sector.id(), sector);
                    self.sectors.push(sector);
                }
            );

            // Remove any active sector filters that no longer exist
            const staleFilters = (self.config.sectorFilters() || []).filter(
                sf => !returnedIds.has(String(sf.id))
            );
            if (staleFilters.length > 0) {
                self.config.sectorFilters.removeAll(staleFilters);
            }
        } catch (err) {
            console.log("Sector fetching errored out.", err);
            showAlert('Failed to fetching sectors. Your session may have expired', 'danger', 5000);
        } finally {
            self.sectorsLoading(false);
        }
    }

    self.setSectorForJob = async function (job, sector) {
        const t = await getToken();   // blocks here until token is ready
        try {
            await BeaconClient.sectors.setSector(job, sector, beaconCtx(t));
            showAlert('Incident assigned to sector successfully.', 'success', 3000);
            self.fetchJobById(job, null);
        } catch (err) {
            console.error(err);
            showAlert('Failed to assign incident to sector.', 'danger', 5000);
        }
    }

    self.unSetSectorForJob = async function (job) {
        const t = await getToken();   // blocks here until token is ready
        try {
            await BeaconClient.sectors.unSetSector(job, beaconCtx(t));
            showAlert('Incident removed from sector successfully.', 'success', 3000);
            // The job GET payload omits Sector entirely when none is
            // assigned, so Job.updateFromJson can't distinguish "cleared"
            // from "unchanged" and the stale sector sticks. Clear it
            // locally, then let fetchJobById reconcile everything else.
            const jobModel = self.jobsById.get(job);
            if (jobModel && jobModel.sector().id()) {
                jobModel.sector(new Sector({}));
            }
            self.fetchJobById(job, null);
        } catch (err) {
            console.error(err);
            showAlert('Failed to remove incident from sector.', 'danger', 5000);
        }
    }

    // Zoom used when an incident's zoom-to button is double-clicked: street
    // level, closer than the single-click focus (which only zooms as far as
    // it takes to break the incident out of its cluster).
    const JOB_STREET_ZOOM = 17;
    // The latest single-click focus, so a double-click that lands while
    // that focus is still animating can take over once it settles.
    let jobFocus = null;

    function makeJobDeps() {
        return {
            makeJobLink: (id) => `${params.source}/Jobs/${id}`,

            fetchJobTasking: (jobId, cb) => self.fetchJobTasking(jobId, cb),

            fetchJobById: (jobId, cb) => {
                self.fetchJobById(jobId, cb);
            },

            flyToJob: (job, { street = false } = {}) => {
                const lat = job.address.latitude?.();
                const lng = job.address.longitude?.();
                if (Number.isFinite(lat) && Number.isFinite(lng)) {
                    // Focusing an incident while the Incidents layer is hidden
                    // would leave the job layers off the map -- zoomToShowLayer
                    // throws on a cluster group with no map. Treat the focus as
                    // a request to see it: switch the layer back on (mirrors
                    // focusing an asset on a hidden asset layer).
                    if (!self.incidentsVisible()) {
                        self.incidentsVisible(true);
                        // deferUpdates queues the subscriber that re-adds the
                        // layer -- flush it so the layer is on the map before
                        // zooming to the marker below.
                        ko.tasks.runEarly();
                        self.mapVM?.layersDrawer?.refresh();
                    }

                    const m = job.marker;
                    const cg = self.mapVM?.jobClusterGroup;

                    // Fly in to street level, keeping the popup open: zooming
                    // in only splits clusters, so a marker that's showing
                    // stays on the map. If the popup wasn't open (focus
                    // still clustered, or closed meanwhile), open it once
                    // the map settles; zoomToShowLayer spiderfies the marker
                    // if it still shares a spot with others at this zoom.
                    const flyToStreet = () => {
                        map.once('moveend', () => {
                            if (!m || m.isPopupOpen()) return;
                            if (cg && cg.hasLayer(m)) cg.zoomToShowLayer(m, () => m.openPopup());
                            else m.openPopup();
                        });
                        map.flyTo([lat, lng], JOB_STREET_ZOOM, { animate: true, duration: 0.5 });
                    };

                    // Second click of a double-click. If the first click's
                    // focus is still in flight (cluster zoom/spiderfy, flyTo),
                    // interrupting it would leave its pending callback to
                    // spiderfy or open the popup mid-flight -- flag it and
                    // let it fly in when it settles instead.
                    if (street) {
                        const pending = jobFocus?.job === job && !jobFocus.settled
                            && Date.now() - jobFocus.at < 2000;
                        if (pending) jobFocus.street = true;
                        else flyToStreet();
                        return;
                    }

                    // If the popup is already open (i.e. this call originated
                    // from the popupopen event chain rather than a deliberate
                    // UI action), bail out.  flyTo can change the zoom level
                    // which triggers markercluster reclustering — the marker
                    // disappears and the popup is abruptly closed.
                    if (m?.isPopupOpen?.()) return;

                    const focus = jobFocus = { job, at: Date.now(), settled: false, street: false };
                    const settle = () => {
                        focus.settled = true;
                        if (focus.street) flyToStreet();
                        else m.openPopup();
                    };

                    // If the marker lives in the cluster group, use
                    // zoomToShowLayer – it zooms/pans as needed, spiderfies
                    // the parent cluster if the markers can't separate
                    // further, and only then fires the callback so the
                    // popup opens on the visible, individual marker.
                    if (m && cg && cg.hasLayer(m)) {
                        cg.zoomToShowLayer(m, settle);
                    } else if (m) {
                        // Marker is on a standalone layer (rescueJobLayer,
                        // unclusteredJobLayer) – simple flyTo. Wait for it to
                        // settle before opening the popup: opening it
                        // immediately starts the popup's own autoPan
                        // correction while the flyTo animation is still
                        // moving the map, and the two visibly fight (a
                        // camera move, then an abrupt extra snap).
                        map.once('moveend', settle);
                        map.flyTo([lat, lng], 16, { animate: true, duration: 0.5 });
                    } else {
                        // Doesn't exist yet -- nothing to open a popup on.
                        focus.settled = true;
                        map.flyTo([lat, lng], 16, { animate: true, duration: 0.5 });
                    }
                }
            },

            openRadioLogModal: (tasking) => {
                self.openRadioOpsLogModal({ job: tasking.job, teamCallsign: tasking.teamCallsign(), tasking });
            },

            openNewOpsLogModal: (job) => {
                self.attachNewOpsLogModal(job);
            },

            attachAndFillTimelineModal: (job) => {
                self.attachJobTimelineModal(job);
            },

            updateTeamStatus: (tasking, status, payload, cb) => {
                self.updateTeamStatus(tasking, status, payload, cb)
            },

            callOffTeam: (tasking, payload, cb) => {
                self.callOffTeam(tasking, payload, cb)
            },

            untaskTeam: (tasking, payload, cb) => {
                self.untaskTeam(tasking, payload, cb)
            },

            fetchUnacknowledgedJobNotifications: (job) => self.fetchUnacknowledgedJobNotifications(job),
            acknowledgeUnacceptedNotification: async (notificationId) => {
                const tk = await getToken();
                return BeaconClient.notifications.acknowledge(notificationId, beaconCtx(tk));
            },
            fetchMessageById: async (messageId) => {
                const tk = await getToken();
                return BeaconClient.icems.getMessageById(messageId, beaconCtx(tk));
            },
            acknowledgeIumMessage: async (notificationId, messageData) => {
                const tk = await getToken();
                return BeaconClient.icems.acknowledgeIum(notificationId, messageData, beaconCtx(tk));
            },
            relativeUpdateTick: self.relativeUpdateTick30s,
            notifySuccess: (message) => showAlert(message, 'success', 3000),
            notifyError: (message) => showAlert(message, 'danger', 5000),
            drawJobTargetRing: (job) => {
                self.drawJobTargetRing(job);
            },
            fetchUnresolvedActionsLog: (job) => {
                self.fetchUnresolvedActionsLog(job);
            },
            fetchSuppliersForJob: (jobId) => {
                return self.fetchSuppliersForJob(jobId);
            },
            openJobStatusConfirmModal: (job, newStatus) => {
                self.attachJobStatusConfirmModal(job, newStatus);
            },
            map: self.mapVM,
            filteredTeams: self.filteredTeamsAgainstConfig,
            config: self.config,
            isIncidentPinned: (id) => self.isIncidentPinned(id),
            toggleIncidentPinned: (id) => self.toggleIncidentPinned(id),
            fetchIcemsIncident: async (icemsId) => {
                const tk = await getToken();
                return BeaconClient.icems.getIncident(icemsId, beaconCtx(tk));
            },
        }
    }
    // Team registry/upsert - called from tasking OR team fetch so values might be missing
    self.getOrCreateTeam = function (teamJson, source) {
        if (!teamJson || teamJson.Id == null) return null;

        let team = self.teamsById.get(teamJson.Id);
        if (team) { //existing team
            //if the team is from tasking, ignore as dont want to overwrite with old data
            //the exception is a delete, which an older copy can report but never undo
            if (source === 'tasking') {
                if (teamJson.IsDeleted === true) team.isDeleted(true);
                return team;
            }
            const prevCallsign = team.callsign?.();
            team.updateFromJson(teamJson);
            if (team.callsign?.() !== prevCallsign) { //only remap assets if the callsign changes
                self._refreshTeamTrackableAssets(team);
            }
            return team;
        }


        //new team
        const deps = {
            upsertTasking: (tj, opts) => self.upsertTaskingFromPayload(tj, opts),
            getTeamTasking: (teamId) => BeaconClient.team.getTasking(teamId, beaconCtx(token)),
            makeTeamLink: (id) => `${params.source}/Teams/${id}/Edit`,

            flyToAsset: (assetOrEntry) => {
                const asset = assetOrEntry && assetOrEntry.asset ? assetOrEntry.asset : assetOrEntry;
                const lat = asset.latitude(), lng = asset.longitude();
                if (Number.isFinite(lat) && Number.isFinite(lng)) {
                    self.flyToAssetPopup(lat, lng, () => asset.marker);
                }
            },

            fetchTeamById: (teamId) =>
                new Promise((resolve, reject) => {
                    self.fetchTeamById(teamId, resolve, reject); //can only resolve due to lazy code
                }),

            openRadioLogModal: (team) => {
                self.openRadioOpsLogModal({ teamCallsign: team.callsign() });
            },

            relativeUpdateTick: self.relativeUpdateTick30s,

            openTeamHistory: (team) => {
                self.attachTeamTimelineModal(team);
            },

            teamTaskStatusFilter: () => self.config.teamTaskStatusFilter(),
            teamRowThresholds: () => self.config.teamRowThresholds(),

            openSMSTeamModal: (team, tasking) => {
                self.attachSendSMSModal([], team, tasking);
            },

            isTeamPinned: (id) => self.isTeamPinned(id),
            toggleTeamPinned: (id) => self.toggleTeamPinned(id),
            currentlyOpenMapPopup: self.mapVM?.openPopup,
            saveTaskingSequence: (sequences) => self.saveTaskingSequence(sequences),
        };

        team = new Team(teamJson, deps);
        self.teams.push(team);
        self.teamsById.set(team.id(), team);
        self._refreshTeamTrackableAssets(team);
        return team;
    };


    const configDeps = {
        entitiesSearch: async (q) => {
            const t = await getToken();
            const data = await BeaconClient.entities.search(q, beaconCtx(t));
            return data.results;
        },
        entitiesChildren: async (parentId) => {
            const t = await getToken();
            return BeaconClient.entities.children(parentId, beaconCtx(t));
        },
        entity: async (id) => {
            const t = await getToken();
            return BeaconClient.entities.get(id, beaconCtx(t));
        },
        fetchAllSectors: (hqs) => self.fetchAllSectors(hqs),
        searchMembers: (q) => self.searchMembers(q),
        searchEvents: (q) => self.searchEvents(q),
        getToken: () => getToken(),
        apiUrl: sourceUrl,
        userId: params.userId,
        // The Beacon entity id of the HQ this Lighthouse instance was
        // launched for (?hq=<id> in the URL) -- every collaborative layer
        // must be attached to an HQ (Config.js), and the layer list defaults
        // to showing just this HQ's layers, both seeded from this id.
        defaultHqId: params.hq || null,
        // Production Beacon must always load against at least one HQ.
        requireHqFilter: beaconSiteEnvironment(params.source) === 'production',
        // Each Beacon environment keeps its own saved Configuration.
        beaconEnvironment: beaconSiteEnvironment(params.source),
        // Collaborative-layer actions (create/delete layer) are attributed
        // (for display/audit only) using the same identity as every
        // marker/comment op on that layer (markerActorId, i.e.
        // params.personId), not params.userId.
        actorId: markerActorId,
        // Sync getter for the verified Beacon member id (JWT `sub`) -- see
        // getMemberId above. Used by Config.js to decide whether the
        // Delete-layer button is enabled for a given row.
        getMemberId,
    };

    self.config = new ConfigVM(self, configDeps);

    // Set as soon as config has loaded from storage, before any Job/Team
    // gets constructed, so the single-fetch cooldown (Job.js/Team.js) is
    // correct from the very first fetch. Kept reactive to the toggle too --
    // cheap to do even though the SignalR connection itself only starts/
    // stops based on this value at page load (see startBeaconSignalRConnection
    // below), not fully live mid-session.
    setPushModeEnabled(self.config.signalrEnabled());
    self.config.signalrEnabled.subscribe((enabled) => setPushModeEnabled(enabled));

    self.sectorSelectorClick = function (sectorVm, event) {
        // Find the KO context for the clicked element
        var ctx = ko.contextFor(event.currentTarget || event.target);
        if (!ctx) return;

        // Walk up until we find the context that has 'j' (the job VM)
        var jobCtx = ctx;
        while (jobCtx && !jobCtx.j) {
            jobCtx = jobCtx.$parentContext;
        }
        if (!jobCtx || !jobCtx.j) return;

        var job = jobCtx.j;

        // Now we have both job and sector VMs
        var jobId = job.id();
        var sectorId = sectorVm.id();

        if (job.sector().id() === sectorId) {
            // Sector is already assigned to job; unassign it
            self.unSetSectorForJob(jobId);
            console.log("Unassigning sector from job", jobId);
            return;
        }

        self.setSectorForJob(jobId, sectorId);

        console.log("Assigning sector", sectorId, "to job", jobId);

    };

    // Explicit "unassign" action from the per-incident sector dropdown.
    // sectorSelectorClick can only toggle a sector off if that sector is
    // still in the fetched list; when the assigned sector belongs to an HQ
    // that isn't in the current filters it won't be, so this gives a way
    // out regardless.
    self.sectorUnassignClick = function (_data, event) {
        var ctx = ko.contextFor(event.currentTarget || event.target);
        var jobCtx = ctx;
        while (jobCtx && !jobCtx.j) {
            jobCtx = jobCtx.$parentContext;
        }
        if (!jobCtx || !jobCtx.j) return;

        var jobId = jobCtx.j.id();
        if (!jobCtx.j.sector().id()) return;   // nothing assigned

        self.unSetSectorForJob(jobId);
        console.log("Unassigning sector from job", jobId);
    };

    // Refresh the sector list each time an "Assigned Sector" dropdown is
    // opened, so sectors created since page load (or since the last HQ
    // filter change) show up without a full reload.
    self.refreshSectorsForDropdown = function () {
        const ids = self.config._sectorHqIds();
        if (!ids || ids.length === 0) return;   // no HQs selected — nothing to search
        self.fetchAllSectors(ids);
    };

    self.attachJobTimelineModal = function (job) {
        const modalEl = document.getElementById('jobTimelineModal');
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        if (modalEl && !modalEl.__timelineRefreshBound) {
            modalEl.addEventListener('shown.bs.modal', () => {
                self.jobTimelineVM.startAutoRefresh?.();
            });
            modalEl.addEventListener('hidden.bs.modal', () => {
                self.jobTimelineVM.stopAutoRefresh?.();
            });
            modalEl.__timelineRefreshBound = true;
        }

        self.jobTimelineVM.openForJob(job);
        modal.show();
    }

    self.attachTeamTimelineModal = function (team) {
        const modalEl = document.getElementById('teamTimelineModal');
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        if (!modalEl.__timelineRefreshBound) {
            modalEl.addEventListener('shown.bs.modal', () => {
                self.teamTimelineVM.startAutoRefresh();
            });
            modalEl.addEventListener('hidden.bs.modal', () => {
                self.teamTimelineVM.stopAutoRefresh();
            });
            modalEl.__timelineRefreshBound = true;
        }

        self.teamTimelineVM.openForTeam(team);
        modal.show();
    }

    // See utils/smsHelpers.js for the recipient/prefill-text building.
    self.attachSendSMSModal = function (recipients, team = null, tasking = null, job = null, prefill = null) {
        var msgRecipients = team ? buildSmsRecipientsFromTeam(team) : recipients;

        var taskId = null;
        var headerLabel = "Send SMS";
        var initialText = "";

        // if a task was provided, use its job info to prefill
        if (tasking) {
            ({ taskId, headerLabel, initialText } = buildSmsPrefillFromTasking(tasking));
        }

        // if a job was provided, use its info to prefill and assume its a new tasking
        if (job) {
            ({ taskId, headerLabel, initialText } = buildSmsPrefillFromJob(job));
        }

        if (prefill) ({ taskId, headerLabel, initialText } = prefill);

        const modalEl = document.getElementById('SendSMSModal');
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        self.SendSMSModalVM.modalInstance = modal;

        self.SendSMSModalVM.openWithRecipients(msgRecipients, { taskId: taskId, headerLabel: headerLabel, initialText: initialText });
        modal.show();

        modalEl.addEventListener('shown.bs.modal', function () {
            document.getElementById('SMSMessageInput')?.focus();
        }, { once: true });

        installModalHotkeys({
            modalEl,
            onSave: () => self.SendSMSModalVM.submit?.(),
            onClose: () => modal.hide(),
            allowInInputs: true // text-heavy modal
        });

    }

    self.attachNewOpsLogModal = function (job) {
        const modalEl = document.getElementById('CreateOpsLogModal');
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        const vm = self.CreateOpsLogModalVM;

        vm.modalInstance = modal;

        vm.openForNewJobLog(job);
        modal.show();

        modalEl.addEventListener('shown.bs.modal', function () {
            document.getElementById('OpsLogTextInput')?.focus();
        }, { once: true });

        installModalHotkeys({
            modalEl,
            onSave: () => vm.submit?.(),
            onClose: () => modal.hide(),
            allowInInputs: true // text-heavy modal
        });
    };


        
    self.openBlankOpsLogModal = function() {
        const modalEl = document.getElementById('CreateOpsLogModal');
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        const vm = self.CreateOpsLogModalVM;

        vm.modalInstance = modal;

        vm.openForNewJobLog({}); // pass empty object for blank log
        modal.show();

        modalEl.addEventListener('shown.bs.modal', function () {
            document.getElementById('OpsLogTextInput')?.focus();
        }, { once: true });
    };

    // Toolbar button -- KO passes ($data, event), so don't forward them as opts.
    self.openBlankRadioOpsLogModal = function() {
        self.openRadioOpsLogModal();
    };

    // Radio log in the Ops Log modal with the Radio tag auto-selected.
    // opts: { job, teamCallsign } -- both optional, used to prefill.
    self.openRadioOpsLogModal = function(opts = {}) {
        const modalEl = document.getElementById('CreateOpsLogModal');
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        const vm = self.CreateOpsLogModalVM;

        vm.modalInstance = modal;

        vm.openForRadioLog(opts);
        modal.show();

        modalEl.addEventListener('shown.bs.modal', function () {
            document.getElementById('OpsLogTextInput')?.focus();
        }, { once: true });

        installModalHotkeys({
            modalEl,
            onSave: () => vm.submit?.(),
            onClose: () => modal.hide(),
            allowInInputs: true
        });
    };


    self.openTrackableAssetsModal = function (data, event) {
        // If called from a dropdown menu, close the dropdown
        if (event && event.target) {
            // Find the closest .dropdown and its .dropdown-toggle button
            let dropdown = event.target.closest('.dropdown');
            if (dropdown) {
                let toggleBtn = dropdown.querySelector('[data-bs-toggle="dropdown"]');
                if (toggleBtn) {
                    // Use Bootstrap 5 API to close the dropdown
                    let dropdownInstance = bootstrap.Dropdown.getOrCreateInstance(toggleBtn);
                    dropdownInstance.hide();
                }
            }
        }
        const modalEl = document.getElementById('trackableAssetsModal');
        if (modalEl) {
            self.trackableAssetsModalVM.isOpen(true)
            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
        if (modalEl) {
            modalEl.addEventListener('hidden.bs.modal', () => {
                self.trackableAssetsModalVM.isOpen(false);
            }, { once: true });
        }
    }

    // The config rail's "User guide" link. Development Preview builds open the
    // preview copy of the guide (synced from master-dev); production keeps the
    // stable URL, which is also the static href in tasking.html.
    const isDevBuild = (globalThis.chrome?.runtime?.getManifest?.()?.name ?? '').includes('Development');
    self.userGuideUrl = `https://lighthouse.ses.nsw.gov.au/${isDevBuild ? 'preview/' : ''}guides/lad/`;

    // From the config modal's rail: save + close config exactly like the Save
    // button, then open the library once config has fully hidden (opening a
    // second Bootstrap modal mid-hide leaves body.modal-open in a bad state).
    self.openTrackableAssetsFromConfig = function () {
        const configEl = document.getElementById('configModal');
        configEl?.addEventListener('hidden.bs.modal', () => self.openTrackableAssetsModal(), { once: true });
        self.config.saveAndCloseAndLoad();
    }

    // Fly the map to a trackable asset (from the Trackable Assets Library) and
    // open its popup. Assets shown under a filtered-in team live on the matched
    // layer; everything else is only drawable on the unmatched layer, so that
    // layer is switched on (and persisted, like a manual toggle) if needed.
    self.focusTrackableAsset = function (asset) {
        // No position yet (null): +null is 0, so check before converting.
        if (asset?.latitude?.() == null || asset?.longitude?.() == null) return;
        const lat = +asset.latitude();
        const lng = +asset.longitude();
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const mapVM = self.mapVM;
        const isMatched = (self.filteredTrackableAssets?.() || []).includes(asset);
        const [key, layer] = isMatched
            ? ['matched-assets', mapVM.assetLayer]
            : ['unmatched-assets', mapVM.unmatchedAssetLayer];

        if (!map.hasLayer(layer)) {
            localStorage.setItem(`ov.${key}`, "1");
            map.addLayer(layer);
            // Re-render the layers drawer so its toggle reflects the new state
            mapVM.layersDrawer?.refresh();
        }

        const modalEl = document.getElementById('trackableAssetsModal');
        if (modalEl) bootstrap.Modal.getInstance(modalEl)?.hide();

        // Markers are attached on the next animation frame after the layer is
        // added, so the marker is looked up once the flyTo has settled.
        self.flyToAssetPopup(lat, lng, () => isMatched ? asset.marker : asset.unmatchedMarker);
    }

    // Fly to an asset's position and open its popup in one movement: the
    // flight leaves room for the popup above the pin (on a short map that
    // means landing below centre), and the popup then opens without panning
    // again.
    self.flyToAssetPopup = function (lat, lng, getMarker) {
        const zoom = 14;
        const height = map.getSize().y;
        const drop = Math.max(0, Math.min(ASSET_POPUP_ROOM, height - 40) - height / 2);
        const centre = map.unproject(map.project([lat, lng], zoom).subtract([0, drop]), zoom);

        map.once('moveend', () => {
            const m = getMarker();
            if (!m) return;
            m._popupPlaced = true; // read as the popup opens, see assetMarker.js
            m.openPopup();
            m._popupPlaced = false;
        });
        map.flyTo(centre, zoom, { animate: true, duration: 0.5 });
    }


    // Job registry/upsert
    // might be called from tasking OR job fetch so values might be missing
    self.getOrCreateJob = function (jobJson) {
        const deps = makeJobDeps();
        let job = this.jobsById.get(jobJson.Id);
        if (job) {
            //console.log("Updating existing job:", job.id());
            job.updateFromJson(jobJson);

            // If the job is filtered-in but has no marker yet (e.g. it was
            // originally created without GPS coordinates and now has them),
            // create the marker now.
            if (job.isFilteredIn() && !job.marker) {
                addOrUpdateJobMarker(ko, map, self, job);
            }

            return job;
        }
        job = new Job(jobJson, deps);
        this.jobsById.set(job.id(), job);
        this.jobs.push(job);
        return job;
    }

    // asset registry/upsert
    self.getOrCreateAsset = function (assetJson) {
        if (assetJson.type === 'telematics') return null;
        if (!assetJson || assetJson.properties.id == null) return null;
        if (assetJson.properties.lastSeen) {
            const lastSeenDate = new Date(assetJson.properties.lastSeen);
            const now = new Date();
            const diffDays = (now - lastSeenDate) / (1000 * 60 * 60 * 24);
            if (diffDays > 14) return null;
        }

        let asset = self.assetsById.get(assetJson.properties.id);
        if (asset) { //existing asset - update values
            asset.updateFromJson(assetJson);
            return asset;
        } else { //new asset - create, store, attach to teams
            asset = new Asset(assetJson, { relativeUpdateTick: self.relativeUpdateTick30s });
            self.trackableAssets.push(asset);
            self.assetsById.set(asset.id(), asset);
            self.mapVM?.assetTrails?.track(asset);
        }
        return asset;
    };


    // ---- Trackable asset matching (exact-first, fuzzy-second; token consumed once) ----
    // See utils/assetTeamMatching.js for the actual matching logic.

    // Replaces the old pairwise matcher
    self._assetMatchesTeam = function (_asset, _team) {
        // no longer used as the primary mechanism; keep for safety if anything external calls it
        // (fall back to the new computed set for correctness).
        try {
            const matches = computeMatchedAssetsForTeam(_team, self.trackableAssets?.() || []);
            return [...matches].some(a => a?.id?.() === _asset?.id?.());
        } catch (_e) {
            return false;
        }
    };


    // recompute one team's asset list
    self._refreshTeamTrackableAssets = function (team) {
        console.log("Refreshing trackable assets for team:", team?.callsign?.());
        if (!team || typeof team.trackableAssets !== 'function') return;

        // Defer execution to avoid blocking UI thread
        setTimeout(() => {
            // The team can be dropped before this runs (a pushed team outside
            // the config filters is added then removed straight away). Match
            // it now and nothing would ever re-check it, so its assets would
            // be off both asset layers until a reload.
            if (self.teamsById.get(team.id()) !== team) {
                unlinkTeam(team);
                return;
            }
            const all = self.trackableAssets?.() || [];
            setTeamAssets(team, computeMatchedAssetsForTeam(team, all));
        }, 0);
    };

    // redo matching assets after an asset update
    self._attachAssetsToMatchingTeams = function () {
        // For correctness (token consumption + exact-first), reconcile per-team against full asset set
        (self.teams?.() || []).forEach(team => self._refreshTeamTrackableAssets(team));
    };

    // ── Shared default-asset mapping fetch ──
    // Called after asset↔team matching completes.  Makes a single
    // Lambda request for all teams that have >1 trackable asset, then
    // bumps the tick so every Team.defaultAsset() computed re-evaluates.
    self._fetchSharedDefaultAssets = function () {
        const multiAssetTeamIds = (self.filteredTeams?.() || [])
            .filter(t => (t.trackableAssets?.() || []).length > 1)
            .map(t => String(t.id()));

        if (multiAssetTeamIds.length === 0) return;

        getToken()
            .then(token => fetchSharedDefaults(sourceUrl, multiAssetTeamIds, token))
            .then(() => {
                // Force all Team.defaultAsset() computeds to re-evaluate
                bumpDefaultAssetTick();
            })
            .catch(err => {
                console.warn('[main] shared default-asset fetch failed:', err);
            });
    };

    // Tasking registry/upsert (NEW magical 2.0 way of doing it)
    self.upsertTaskingFromPayload = function (taskingJson, { teamContext = null, jobContext = null } = {}) {
        if (!taskingJson || taskingJson.Id == null) return null;

        // Resolve shared refs
        const jobRef = jobContext || self.getOrCreateJob(taskingJson.Job);

        //flag the team creation/update as from tasking so its not updated with stale data
        //otherwise we might overwrite an active team with old stuff
        const teamRef = teamContext || self.getOrCreateTeam(taskingJson.Team, 'tasking');

        let t = self.taskingsById.get(taskingJson.Id);
        if (t) {
            //console.log("Updating existing tasking:", t.id());
            t.updateFrom(taskingJson); //update the tasking inplace
        } else {
            //console.log("Creating new tasking:", taskingJson.Id);
            t = new Tasking(taskingJson); //make a new one
            self.taskings.push(t);
            self.taskingsById.set(t.id(), t);
        }

        // Attach shared references
        if (teamRef) t.team = teamRef; //bind the team to the tasking
        self._linkTaskingAndJob(t, jobRef);  //bind the tasking to the job
        teamRef.addTaskingIfNotExists(t);              //ensure the team has the tasking listed
        if (teamRef) teamRef.lastTaskingDataUpdate = new Date();    //touch last tasking update timer
        if (jobRef) jobRef.lastTaskingDataUpdate = new Date();      //touch last tasking update timer
        return t;
    };

    self.spotlightSearchVM = new SpotlightSearchVM({
        rootVm: self,
        getTeams: () => ko.unwrap(self.filteredTeamsAgainstConfig()),
        getJobs: () => ko.unwrap(self.filteredJobsAgainstConfig()),
    });

    self._spotlightModalEl = null;
    self._spotlightModal = null;

    self._openSpotlight = (initialQuery = "") => {

        self.teamSearch(''); // clear team search to avoid confusion
        self.jobSearch('');  // clear job search to avoid confusion

        const el = document.getElementById("SpotlightSearchModal");
        if (!el) return;

        self._spotlightModalEl = el;
        self._spotlightModal = bootstrap.Modal.getOrCreateInstance(el);

        self.spotlightSearchVM.query(initialQuery);
        self.spotlightSearchVM.results.removeAll();
        self.spotlightSearchVM.activeIndex(0);
        self.spotlightSearchVM.rebuildIndex?.();
        self._spotlightModal.show();


        // focus input after show
        document.getElementById("spotlightSearchInput")?.focus();


        installModalHotkeys({
            modalEl: el,
            onSave: () => { /* empty */ }, // enter handled in VM keydown
            onClose: () => self._closeSpotlight(),
            allowInInputs: true
        });
    };

    self._closeSpotlight = () => {
        try { self._spotlightModal?.hide(); } catch { /* empty */ }
    };

    // Help modal swaps with Spotlight; closing it goes back to Spotlight,
    // with the clicked command typed in if there was one.
    let spotlightHelpReturnQuery = "";

    self._openSpotlightHelp = () => {
        const el = document.getElementById("SpotlightHelpModal");
        if (!el) return;
        spotlightHelpReturnQuery = "";
        self._closeSpotlight();

        const modal = bootstrap.Modal.getOrCreateInstance(el);
        el.addEventListener('hidden.bs.modal', () => self._openSpotlight(spotlightHelpReturnQuery), { once: true });
        modal.show();
    };

    self._closeSpotlightHelp = (returnQuery = "") => {
        spotlightHelpReturnQuery = returnQuery;
        bootstrap.Modal.getInstance(document.getElementById("SpotlightHelpModal"))?.hide();
    };

    // --- Initial load state management ---
    self.initialFitDone = false;
    let initialFetchesPending = 3; // teams, jobs, assets
    let userHasInteracted = false; // Track if user manually panned/zoomed

    // Create loading overlay element
    const loadingOverlay = document.createElement('div');
    loadingOverlay.id = 'mapLoadingOverlay';
    loadingOverlay.innerHTML = '<div class="spinner-border text-light" role="status"><span class="visually-hidden">Loading...</span></div><p class="text-light mt-2">Loading data...please wait. or don\'t</p>';
    loadingOverlay.style.cssText = 'position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.5); display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 999; font-weight: 500;';
    map.getContainer().appendChild(loadingOverlay);

    // Track user map interactions (only real user input, not internal operations)
    const markUserInteracted = () => { userHasInteracted = true; };
    map.on('click', markUserInteracted);
    map.on('mousedown', markUserInteracted);
    map.on('touchstart', markUserInteracted);
    map.on('wheel', markUserInteracted);

    // See utils/debounce.js for debounce.

    let initialFitRetries = 0;
    const MAX_INITIAL_FIT_RETRIES = 4; // give up after ~1.25s to avoid infinite retry loops in bad states

    const tryInitialFit = debounce(() => {
        if (self.initialFitDone || initialFetchesPending > 0 || userHasInteracted) return;
        console.log("Attempting initial map fit...");
        // Prefer map layers if already attached
        const fg = L.featureGroup();

        // vehicle (assets)
        if (self.mapVM.assetLayer && map.hasLayer(self.mapVM.assetLayer)) {
            self.mapVM.assetLayer.eachLayer(l => fg.addLayer(l));
        }

        // Job layers - use whichever is currently visible
        if (self.mapVM.jobClusterGroup && map.hasLayer(self.mapVM.jobClusterGroup)) {
            self.mapVM.jobClusterGroup.eachLayer(l => fg.addLayer(l));
        } else if (self.mapVM.unclusteredJobLayer && map.hasLayer(self.mapVM.unclusteredJobLayer)) {
            self.mapVM.unclusteredJobLayer.eachLayer(l => fg.addLayer(l));
        }

        const layers = fg.getLayers();

        let bounds = null;

        if (layers.length > 0) {
            bounds = fg.getBounds();
        } else {
            // Fallback: compute bounds from data (covers cases where markers have not attached yet)
            const latLngs = [];

            (self.filteredJobs?.() || []).forEach((j) => {
                const lat = j?.address?.latitude?.();
                const lng = j?.address?.longitude?.();
                if (Number.isFinite(lat) && Number.isFinite(lng)) {
                    latLngs.push([lat, lng]);
                }
            });

            (self.filteredTrackableAssets?.() || []).forEach((a) => {
                const lat = a?.latitude?.();
                const lng = a?.longitude?.();
                if (Number.isFinite(lat) && Number.isFinite(lng)) {
                    latLngs.push([lat, lng]);
                }
            });

            if (latLngs.length > 0) {
                bounds = L.latLngBounds(latLngs);
            }
        }

        if (!bounds || !bounds.isValid()) {
            if (initialFitRetries < MAX_INITIAL_FIT_RETRIES) {
                initialFitRetries += 1;
                setTimeout(() => tryInitialFit(), 250);
            }
            return;
        }

        map.fitBounds(bounds.pad(0.12), { maxZoom: 15 });
        self.initialFitDone = true;
    }, 150);

    // Call when each “first load” fetch finishes
    self._markInitialFetchDone = function () {
        //console.log("Initial fetch done, remaining:", initialFetchesPending - 1);
        if (initialFetchesPending > 0) {
            initialFetchesPending -= 1;
            // Give subscriptions time to attach markers, then attempt fit
            tryInitialFit();
        }

        // Once all fetches are done, hide the loading overlay
        if (initialFetchesPending === 0 && loadingOverlay) {
            loadingOverlay.style.display = 'none';
        }
    };

    self._linkTaskingAndJob = function (tasking, job) {
        //console.log("Linking tasking:", tasking.id(), "with job:", job.id());
        if (!tasking) return;
        const prev = tasking.job && tasking.job.id && tasking.job || null; // current job ref
        if (prev && prev.id() !== job.id()) {
            //console.log("Previous job does not match the new job");
            prev.removeTasking(tasking);   // detach from old job
        }
        if (job) {
            tasking.job = job;                                     // set shared ref
            job.addTasking(tasking);                               // attach to new job. has dup check
        } else {
            tasking.job = null;
        }
    };




    self.markerLayersControl = null;    // optional Leaflet layer control

    self.collapseAllIncidentPanels = function () {
        self.filteredJobs().forEach(j => j.expanded(false));
    }

    self.collapseAllTeamPanels = function () {
        self.filteredTeams().forEach(t => t.expanded(false));
    }

    self.drawJobTargetRing = function (job) {
        if (!job || !job.address) return;
        self.mapVM.drawJobAssetDistanceRings(job);
    }

    self.fetchSuppliersForJob = async function (id) {
        const t = await getToken();   // blocks here until token is ready
        const data = await BeaconClient.suppliers.get(id, beaconCtx(t));
        return data || [];
    }

    self.fetchContactNumbers = async function (id) {
        const t = await getToken();   // blocks here until token is ready
        return (await BeaconClient.contacts.search(id, beaconCtx(t))).results;
    }

    self.searchContacts = async function (query) {
        const t = await getToken();   // blocks here until token is ready
        return (await BeaconClient.contacts.searchAll(query, beaconCtx(t))).results;
    }

    // Searches Beacon members by name or member number (Username) -- used
    // by the collaborative-layer moderator picker (Config.js). Returns raw
    // Users/Search result rows; Config.js maps each row's Username to the
    // same member-id space as getMemberId()/createdByMemberId above.
    self.searchMembers = async function (query) {
        const t = await getToken();   // blocks here until token is ready
        return (await BeaconClient.users.search(query, beaconCtx(t))).results;
    }

    // Searches Beacon events by name or identifier -- used by the
    // collaborative-layer "attach to event" picker (Config.js). Returns raw
    // Events/Search result rows.
    self.searchEvents = async function (query) {
        const t = await getToken();   // blocks here until token is ready
        return (await BeaconClient.events.search(query, beaconCtx(t))).results;
    }

    self.sendSMS = async function (recipients, jobId = '', message, isOperational) {
        const t = await getToken();   // blocks here until token is ready
        const data = await BeaconClient.messages.send(recipients, jobId, message, isOperational, beaconCtx(t));
        if (!data) {
            throw new Error('Failed to send SMS');
        }
        return data;
    }

    self.fetchUnresolvedActionsLog = async function (job) {
        const t = await getToken();   // blocks here until token is ready
        try {
            const data = await BeaconClient.operationslog.unresolvedActionsLog(job, beaconCtx(t));
            job.updateFromJson({ ActionRequiredTags: data.results.flatMap(entry => entry.Tags || []) });
        } catch (err) {
            console.error("Failed to fetch unresolved actions log entries for job:", err);
            showAlert('Failed to fetch unresolved actions log entries. Your session may have expired', 'danger', 5000);
        }
    }

    self.fetchUnacknowledgedJobNotifications = async function (job) {
        const t = await getToken();   // blocks here until token is ready
        return BeaconClient.notifications.unaccepted(job.id(), beaconCtx(t));
    }

    self.assignJobToTeam = async function (teamVm, jobVm, cb) {
        const t = await getToken();   // blocks here until token is ready
        const r = await BeaconClient.tasking.task(teamVm.id(), jobVm.id(), beaconCtx(t));
        if (r && r.length > 0) {
            showAlert(`Incident ${jobVm.identifier()} assigned to team ${teamVm.callsign()}.`, 'success', 3000);
        } else {
            showAlert(`Failed to assign incident ${jobVm.identifier()} to team ${teamVm.callsign()}.`, 'danger', 5000);
        }
        jobVm.fetchTasking({ force: true });
        teamVm.fetchTasking({ force: true });
        teamVm.refreshData(); // ensure team data is fresh
        if (cb) cb(r);
    }

    self.saveTaskingSequence = async function (sequences) {
        const t = await getToken();
        try {
            await BeaconClient.tasking.sequence({ Sequences: sequences }, beaconCtx(t));
        } catch (err) {
            showAlert('Failed to save tasking order.', 'danger', 5000);
            throw err;
        }
        showAlert('Tasking order saved.', 'success', 3000);
        return true;
    };

    // Keep the spotlight index current on team/job filter changes, but only
    // while Spotlight is open: _openSpotlight rebuilds it anyway, and rebuilding
    // every incident's search text on each live update cost time for nothing.
    const rebuildSpotlightIfOpen = () => {
        if (self._spotlightModalEl?.classList.contains('show')) self.spotlightSearchVM.rebuildIndex?.();
    };
    self.filteredTeamsAgainstConfig.subscribe(rebuildSpotlightIfOpen, null, "arrayChange");
    self.filteredJobsAgainstConfig.subscribe(rebuildSpotlightIfOpen, null, "arrayChange");

    // --- Marker batching (reduces layout/reflow thrash on burst updates) ---
    // See utils/markerBatcher.js for the batching logic.

    const jobMarkerBatcher = createMarkerBatcher({
        addFn: (job) => addOrUpdateJobMarker(ko, map, self, job),
        removeFn: (job) => removeJobMarker(self, job),
    });

    const matchedAssetMarkerBatcher = createMarkerBatcher({
        addFn: (asset) => attachAssetMarker(ko, map, self, asset),
        removeFn: (asset) => detachAssetMarker(ko, map, self, asset),
    });

    const unmatchedAssetMarkerBatcher = createMarkerBatcher({
        addFn: (asset) => attachUnmatchedAssetMarker(ko, map, self, asset),
        removeFn: (asset) => detachUnmatchedAssetMarker(ko, map, self, asset),
    });

    self.filteredTeamsAgainstConfig.subscribe((changes) => {
        changes.forEach(ch => {
            if (ch.status === 'added') {
                // Only fetch tasking for genuinely new teams (never loaded before)
                if (!ch.value.taskings().length && ch.value.taskingLoading()) {
                    console.log("New team filtered in, fetching tasking:", ch.value.callsign());
                    ch.value.fetchTasking();
                }
            }
        });
    })

    // The handlers below track what joined/left each filtered list with
    // subscribeMembership, not KO's arrayChange diffs, which can report a
    // still-listed item as deleted -- see utils/arrayChanges.js.

    // Alert only when a refresh drops a team the user was viewing out of the
    // config filters -- not when the user's own search or pinned-only toggle
    // hides it (same as the incident alert below).
    subscribeMembership(self.filteredTeamsAgainstConfig, ({ removed }) => {
        removed.forEach(team => {
            if (team.expanded() || team.popUpIsOpen()) {
                showAlert("The team you were viewing has been refreshed and filtered out based on the current filters", "warning", 4000);
            }
        });
    });

    //fetch tasking if a team is added
    subscribeMembership(self.filteredTeams, ({ added, removed }) => {
        removed.forEach(team => {
            team.isFilteredIn(false);
        });
        added.forEach(team => {
            console.log("Team visibly filtered in: ", team.callsign());
            team.isFilteredIn(true);
            if (team.taskingsDropped) {
                team.taskingsDropped = false;
                team.fetchTasking({ force: true });
            }
        });
    });


    // --- Debounced initial-load batch for newly filtered-in jobs ---
    let _pendingInitialTaskingJobs = [];
    let _pendingInitialTaskingTimer = null;

    function scheduleInitialTaskingFetch(job) {
        _pendingInitialTaskingJobs.push(job);
        if (_pendingInitialTaskingTimer) clearTimeout(_pendingInitialTaskingTimer);
        _pendingInitialTaskingTimer = setTimeout(async () => {
            const jobs = _pendingInitialTaskingJobs.splice(0);
            _pendingInitialTaskingTimer = null;
            if (jobs.length === 0) return;

            const jobIds = jobs.map(j => j.id());
            console.log(`[batch-tasking] Initial fetch for ${jobIds.length} newly filtered-in jobs`);
            jobs.forEach(j => j.taskingLoading(true));

            try {
                const t = await getToken();
                const res = await BeaconClient.job.getTasking(jobIds, beaconCtx(t));
                res.results.forEach(t => myViewModel.upsertTaskingFromPayload(t));
                const touchedTime = new Date();
                jobs.forEach(j => {
                    j.lastTaskingDataUpdate = touchedTime;
                    j.taskingLoading(false);
                });
            } catch (err) {
                console.error('[batch-tasking] Initial fetch failed:', err);
                jobs.forEach(j => j.taskingLoading(false));
            }
        }, 250); // 250ms debounce to collect burst of additions
    }

    // automatically refresh markers when jobs change
    subscribeMembership(self.filteredJobsAgainstConfig, ({ added, removed }) => {
        // Bail early if incidents are not visible – no need to attach markers
        if (!self.incidentsVisible()) {
            return;
        }
        removed.forEach(job => {
            if (job.expanded() || job.popUpIsOpen()) {
                showAlert("The job you were viewing has been refreshed and filtered out based on the current filters. It has probably been closed or completed.", "warning", 4000);
            }
        });
        added.forEach(job => scheduleInitialTaskingFetch(job));
    });

    //filtered by UI or Staring
    subscribeMembership(self.filteredJobs, ({ added, removed }) => {
        removed.forEach(job => {
            jobMarkerBatcher.scheduleRemove(job);
            job.isFilteredIn(false);
        });
        added.forEach(job => {
            jobMarkerBatcher.scheduleAdd(job);
            job.isFilteredIn(true);
        });
    });

    // Maintain markers only for currently filtered assets
    subscribeMembership(self.filteredTrackableAssets, ({ added, removed }) => {
        // bail fast if the layer is not currently visible
        if (!self.mapVM || !map.hasLayer(self.mapVM.assetLayer)) {
            return;
        }
        // keep the asset in registry, but remove map marker + subs
        removed.forEach(a => {
            console.log("Asset filtered out:", a.name());
            matchedAssetMarkerBatcher.scheduleRemove(a);
        });
        added.forEach(a => {
            console.log("Attaching marker for asset filtered in:", a.name());
            matchedAssetMarkerBatcher.scheduleAdd(a);
        });
    });

    subscribeMembership(self.unmatchedTrackableAssets, ({ added, removed }) => {
        // bail fast if the layer is not currently visible
        if (!self.mapVM || !map.hasLayer(self.mapVM.unmatchedAssetLayer)) {
            return;
        }
        removed.forEach(a => unmatchedAssetMarkerBatcher.scheduleRemove(a));
        added.forEach(a => unmatchedAssetMarkerBatcher.scheduleAdd(a));
    });

    // --- Matched asset layer: populate / tear-down on toggle ---
    map.on('layeradd', (ev) => {
        if (ev.layer !== self.mapVM.assetLayer) return;
        const assets = self.filteredTrackableAssets?.() || [];
        assets.forEach(a => {
            matchedAssetMarkerBatcher.scheduleAdd(a);
        });
    });

    map.on('layerremove', (ev) => {
        if (ev.layer !== self.mapVM.assetLayer) return;
        const assets = self.filteredTrackableAssets?.() || [];
        assets.forEach(a => {
            matchedAssetMarkerBatcher.scheduleRemove(a);
        });
    });

    // --- Unmatched asset layer: populate / tear-down on toggle ---
    map.on('layeradd', (ev) => {
        if (ev.layer !== self.mapVM.unmatchedAssetLayer) return;
        const assets = self.unmatchedTrackableAssets?.() || [];
        assets.forEach(a => {
            unmatchedAssetMarkerBatcher.scheduleAdd(a);
        });
    });

    map.on('layerremove', (ev) => {
        if (ev.layer !== self.mapVM.unmatchedAssetLayer) return;
        const assets = self.unmatchedTrackableAssets?.() || [];
        assets.forEach(a => {
            unmatchedAssetMarkerBatcher.scheduleRemove(a);
        });
    });

    self.showConfirmTaskingModal = function (jobVm, teamVm) {
        if (!jobVm || !teamVm) return;

        // Fill modal text
        const jobIdEl = document.getElementById('confirmJobId');
        const teamCallsignEl = document.getElementById('confirmTeamCallsign');
        if (jobIdEl) jobIdEl.textContent = jobVm.identifier();
        if (teamCallsignEl) teamCallsignEl.textContent = teamVm.callsign() || '(unknown)';

        // Bootstrap modal
        const modalEl = document.getElementById('confirmTaskingModal');
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();

        // Reset and rebind "Yes" button
        const oldBtn = document.getElementById('confirmTaskingYes');
        if (!oldBtn) return;
        oldBtn.replaceWith(oldBtn.cloneNode(true));
        const yesBtn = document.getElementById('confirmTaskingYes');

        yesBtn.addEventListener('click', () => {
            modal.hide();
            self.assignJobToTeam(teamVm, jobVm);
        });

        const oldSMSBtn = document.getElementById('confirmTaskingYesSMS');
        if (!oldSMSBtn) return;
        oldSMSBtn.replaceWith(oldSMSBtn.cloneNode(true));
        const yesSMSBtn = document.getElementById('confirmTaskingYesSMS');

        yesSMSBtn.addEventListener('click', () => {
            modal.hide();
            self.assignJobToTeam(teamVm, jobVm, (r) => {
                if (r && r.length > 0) {
                    self.attachSendSMSModal([], teamVm, null, jobVm);
                }
            });
        });

        installModalHotkeys({
            modalEl,
            onSave: () => { self.assignJobToTeam(teamVm, jobVm), modal.hide(); },
            onClose: () => modal.hide(),
            allowInInputs: true
        });

    };

    // Spotlight's `task`: no confirm dialog. With sms, one message dialog to the
    // members of every team just tasked, listing the incidents. onTasked runs
    // once Beacon has a tasking (and after the message dialog).
    self.taskTeams = async function (pairs, { sms = false, onTasked = null } = {}) {
        const tasked = [];
        for (const { team, job } of pairs) {
            try {
                await self.assignJobToTeam(team, job, (r) => { if (r && r.length > 0) tasked.push({ team, job }); });
            } catch (err) {
                console.error('Failed to task team:', err);
                showAlert(`Failed to assign incident ${job.identifier()} to team ${team.callsign()}.`, 'danger', 5000);
            }
        }
        if (!tasked.length) return;
        if (!sms) { onTasked?.(); return; }

        const members = [...new Set(tasked.map(p => p.team))].flatMap(buildSmsRecipientsFromTeam);
        const recipients = [...new Map(members.map(m => [m.id, m])).values()];
        const prefill = buildSmsPrefillFromJobs([...new Set(tasked.map(p => p.job))]);
        self.afterModalsHidden(() => {
            self.attachSendSMSModal(recipients, null, null, null, prefill);
            if (onTasked) {
                document.getElementById('SendSMSModal')
                    .addEventListener('hidden.bs.modal', () => self.afterModalsHidden(onTasked), { once: true });
            }
        });
    };

    self.fetchOpsLogForJob = async function (jobId, cb) {
        const t = await getToken();   // blocks here until token is ready
        try {
            const data = await BeaconClient.operationslog.search(jobId, beaconCtx(t));
            cb(data.results);
        } catch (err) {
            console.error("Failed to fetch ops log for job:", err);
            showAlert("Failed to fetch ops log. Your session may have expired", "danger", 5000);
            cb([]);
        }
    }

    self.fetchHistoryForJob = async function (jobId, cb) {
        const t = await getToken();   // blocks here until token is ready
        try {
            const data = await BeaconClient.job.getHistory(jobId, beaconCtx(t));
            cb(data || []);
        } catch (err) {
            console.error("Failed to fetch history for job:", err);
            showAlert("Failed to fetch job history. Your session may have expired", "danger", 5000);
            cb([]);
        }
    }

    // Every page of a team's history. Rejects on failure so the popup can say so.
    self.fetchHistoryForTeam = async function (teamId) {
        const t = await getToken();   // blocks here until token is ready
        const data = await BeaconClient.team.getHistory(teamId, beaconCtx(t, { pageSize: 50, pageLimit: 0 }));
        return data.results;
    }

    self.createOpsLogEntry = async function (payload, cb) {
        const t = await getToken();   // blocks here until token is ready
        try {
            const data = await BeaconClient.operationslog.create(payload, beaconCtx(t));
            cb(data);
        } catch (err) {
            console.error("Failed to create ops log entry:", err);
            showAlert("Failed to create ops log entry.", "danger", 5000);
            cb(null);
        }
    }

    self.resolveOpsLogEntry = async function (entryId, resolution) {
        const t = await getToken();   // blocks here until token is ready
        return await BeaconClient.operationslog.resolve(entryId, resolution, beaconCtx(t));
    }

    // Fetches a single Ops Log entry by id. Used by the collaborative map
    // layers feature, which stores only an entry id on each marker and
    // treats the Ops Log entry itself as the source of truth for the
    // marker's title/description/comments (see mapLayers/collabLayer.js).
    self.getOpsLogEntry = async function (entryId, cb) {
        const t = await getToken();   // blocks here until token is ready
        try {
            cb(await BeaconClient.operationslog.get(entryId, beaconCtx(t)));
        } catch (err) {
            console.error("Failed to fetch ops log entry:", err);
            cb(null);
        }
    }

    // showAlert renders HTML; Beacon's error text goes in as plain text.
    const escapeAlertText = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    // The three below throw on an HTTP error (throwOnError) so Beacon's reason,
    // e.g. why a call-off was refused, reaches the user instead of being swallowed.
    // One taskings fetch per job for a burst of changes -- our own change
    // landing plus its SignalR push, or several pushes in a row.
    const taskingRefreshes = createRefreshScheduler({ delayMs: 400 });
    // The job's taskings rather than the team's: both bring the changed
    // tasking with its ETA/ETC and status history, but the team's returns
    // every tasking the team has had, each with its full job, where the job's
    // is usually one or two.
    self.scheduleTaskingRefresh = function (job) {
        if (!job) return;
        taskingRefreshes.request(job.id(), () => job.fetchTasking({ force: true }));
    };

    // After Beacon accepts a status/ETA change made here: show what we sent
    // straight away, remember it so its SignalR echo doesn't fetch again
    // (Tasking.applyOwnChange / isOwnChangeEcho), and fetch once to confirm.
    self.afterOwnTaskingChange = function (tasking, action, payload) {
        tasking.applyOwnChange(action, payload);
        self.scheduleTaskingRefresh(tasking.job);
        // Forced: the echo push, which used to refresh the team, now doesn't.
        tasking.team?.refreshData({ force: true });
    };

    self.updateTeamStatus = function (tasking, status, payload, cb) {
        BeaconClient.tasking.updateTeamStatus(tasking.id(), status, payload, { ...beaconCtx(token), throwOnError: true })
            .then((data) => {
                self.afterOwnTaskingChange(tasking, status, payload);
                cb(data || []);
            })
            .catch((err) => {
                console.error("Failed to update team status:", err);
                showAlert(`Failed to update team status: ${escapeAlertText(describeBeaconError(err))}`, "danger", 8000);
                cb([]);
            });
    }

    self.callOffTeam = function (tasking, payload, cb) {
        BeaconClient.tasking.callOffTeam(tasking.id(), payload, { ...beaconCtx(token), throwOnError: true })
            .then((data) => {
                self.afterOwnTaskingChange(tasking, "CallOff", payload);
                cb(data || []);
            })
            .catch((err) => {
                console.error("Failed to call off team:", err);
                showAlert(`Failed to call off team: ${escapeAlertText(describeBeaconError(err))}`, "danger", 8000);
                cb([]);
            });
    }

    self.untaskTeam = function (tasking, payload, cb) {
        BeaconClient.tasking.untaskTeam(tasking.id(), payload, { ...beaconCtx(token), throwOnError: true })
            .then((data) => {
                self.afterOwnTaskingChange(tasking, "Untask", payload);
                cb(data);
            })
            .catch((err) => {
                console.error("Failed to Untask Team:", err);
                showAlert(`Failed to remove tasking: ${escapeAlertText(describeBeaconError(err))}`, "danger", 8000);
                cb(null);
            });
    }

    // Promise version of updateTeamStatus/callOffTeam/untaskTeam for callers that
    // must know whether the change landed (the Ops/Radio Log modal only logs
    // after a successful status change). Those three resolve null/[] on an HTTP
    // error (nullOnError), so this asks the client to throw instead -- rejects
    // with the BeaconApiError (or network error); no alert, the caller shows it.
    // action/payload come from Tasking.buildStatusChange.
    self.applyTaskingStatusChange = async function (tasking, action, payload) {
        const t = await getToken();
        const ctx = { ...beaconCtx(t), throwOnError: true };
        let data;
        if (action === "Enroute" || action === "Onsite" || action === "Offsite") {
            data = await BeaconClient.tasking.updateTeamStatus(tasking.id(), action, payload, ctx);
        } else if (action === "CallOff") {
            data = await BeaconClient.tasking.callOffTeam(tasking.id(), payload, ctx);
        } else if (action === "Untask") {
            data = await BeaconClient.tasking.untaskTeam(tasking.id(), payload, ctx);
        } else {
            throw new Error(`Unknown status action: ${action}`);
        }
        self.afterOwnTaskingChange(tasking, action, payload);
        return data;
    }

    // Promise version of assignJobToTeam for the Ops/Radio Log dialog's "Task
    // Team": rejects (no alert -- the dialog shows it) unless Beacon created the
    // tasking, so the dialog only saves the log after a successful tasking.
    self.applyTaskTeam = async function (teamVm, jobVm) {
        const t = await getToken();
        const r = await BeaconClient.tasking.task(teamVm.id(), jobVm.id(), { ...beaconCtx(t), throwOnError: true });
        if (!(r && r.length > 0)) {
            const err = new Error("Beacon did not create the tasking");
            err.userMessage = "Beacon didn't create the tasking";
            throw err;
        }
        jobVm.fetchTasking({ force: true });
        teamVm.fetchTasking({ force: true });
        teamVm.refreshData();
        return r;
    }

    // For the Ops/Radio Log dialog to check whether a change Beacon errored on
    // went through anyway: resolves true once the job's taskings are reloaded,
    // false if that failed too.
    self.reloadJobTaskings = function (jobVm) {
        return new Promise(resolve => self.fetchJobTasking(jobVm.id(), (ok) => {
            if (ok) jobVm.lastTaskingDataUpdate = new Date();
            resolve(!!ok);
        }));
    }

    self.fetchJobById = async function (jobId, cb) {
        const t = await getToken();   // blocks here until token is ready
        try {
            // The job GET has no ImageCount; the thumbnail list (filenames
            // only, so cheap) gives it. A failed list leaves the count as-is.
            const [res, thumbs] = await Promise.all([
                BeaconClient.job.get(jobId, beaconCtx(t)),
                BeaconClient.images.getIncidentImages(jobId, beaconCtx(t)).catch(() => null),
            ]);
            if (res) {
                if (Array.isArray(thumbs)) res.ImageCount = thumbs.length;
                // A full GET is authoritative on the sector: no key means none.
                if (res.Sector === undefined) res.Sector = null;
                self.getOrCreateJob(res);
                cb && cb(true);
            } else {
                cb && cb(false);
            }
        } catch (_err) {
            cb && cb(false);
        }
    }

    self.fetchTeamById = async function (teamId, cb) {
        const t = await getToken();   // blocks here until token is ready
        console.log("Fetching team by ID:", teamId);
        try {
            const res = await BeaconClient.team.get(teamId, beaconCtx(t));
            if (res) {
                self.getOrCreateTeam(res);
                cb(true);
            } else {
                cb(false);
            }
        } catch (err) {
            // Beacon no longer has this team -- same outcome as IsDeleted, and
            // a later payload clears it if the team is restored.
            if (err?.status === 404) self.teamsById.get(teamId)?.isDeleted(true);
            cb(false);
        }
    }

    self.fetchJobTasking = async function (jobId, cb) {
        const t = await getToken();   // blocks here until token is ready
        try {
            const res = await BeaconClient.job.getTasking(jobId, beaconCtx(t));
            res.results.forEach(t => myViewModel.upsertTaskingFromPayload((t)));
            cb(true);
        } catch (err) {
            console.error("Failed to fetch job tasking:", err);
            cb(false);
        }
    }

    // ---- BATCH TASKING REFRESH ----
    // Collects all filtered-in jobs whose tasking data is stale
    // (older than the configured refresh interval) and fetches
    // them together (BeaconClient splits a long list into several requests).

    self.fetchBatchJobTasking = async function ({ force = false } = {}) {
        // Just under the timer's own interval: jobs are stamped when the
        // response lands, after the timer fired, so comparing against the full
        // interval finds nothing stale and skips every second cycle.
        const staleMs = effectiveRefreshIntervalMs() * 0.9;
        const now = Date.now();
        const staleJobs = self.filteredJobs().filter(job => {
            if (force) return true;
            const last = job.lastTaskingDataUpdate?.getTime?.() ?? 0;
            return (now - last) > staleMs;
        });

        if (staleJobs.length === 0) return;

        const jobIds = staleJobs.map(j => j.id());
        console.log(`[batch-tasking] Refreshing tasking for ${jobIds.length} stale jobs`);

        staleJobs.forEach(j => j.taskingLoading(true));

        try {
            const t = await getToken();
            const res = await BeaconClient.job.getTasking(jobIds, beaconCtx(t));
            res.results.forEach(t => myViewModel.upsertTaskingFromPayload(t));

            // Mark all requested jobs as refreshed (even if they had no taskings)
            const touchedTime = new Date();
            staleJobs.forEach(j => {
                j.lastTaskingDataUpdate = touchedTime;
                j.taskingLoading(false);
            });
        } catch (err) {
            console.error('[batch-tasking] Failed:', err);
            staleJobs.forEach(j => j.taskingLoading(false));
        }
    };

    // refreshInterval's default (600s) assumes SignalR push is covering
    // freshness in between polls. With push disabled there's nothing else
    // keeping data current, so fall back to the old 60s cadence regardless
    // of what refreshInterval is set to.
    function effectiveRefreshIntervalMs() {
        if (self.config.signalrEnabled() === false) return 60_000;
        return Number(self.config.refreshInterval() || 60) * 1000;
    }

    let batchTaskingTimer = null;

    function startBatchTaskingTimer() {
        if (batchTaskingTimer) clearInterval(batchTaskingTimer);
        const interval = effectiveRefreshIntervalMs();
        batchTaskingTimer = setInterval(() => {
            if (tabDormancy.isDormant()) return;
            self.fetchBatchJobTasking();
        }, interval);
        console.log('[batch-tasking] Timer started:', interval, 'ms');
    }

    self.setJobStatus = async function (jobId, statusName, text, cb) {
        console.log("Setting job status:", jobId, " to ", statusName, " with text:", text);
        const t = await getToken();
        const ctx = beaconCtx(t);
        switch (statusName) {
            case 'Acknowledge':
                await BeaconClient.job.acknowledge(jobId, ctx);
                break;
            case 'Complete':
                await BeaconClient.job.complete(jobId, text, ctx);
                break;
            case 'Reject':
                await BeaconClient.job.reject(jobId, text, ctx);
                break;
            case 'Cancel':
                await BeaconClient.job.cancel(jobId, text, ctx);
                break;
            case 'Reopen':
                await BeaconClient.job.reopen(jobId, ctx);
                break;
            default:
                throw new Error('Unknown statusName');
        }
        if (cb) cb(true);
        return true;
    }

    // One asset fetch at a time: two at once could land in either order, an
    // older (or failed) one undoing a newer one. A call while a fetch is
    // running isn't dropped -- one more fetch runs when it finishes, so a
    // simulated exercise chosen mid-fetch still gets a fetch of its own.
    // `fresh` (the Refresh buttons) skips the 20s shared asset cache; asked
    // for mid-fetch, it applies to the follow-up fetch.
    let assetFetchInFlight = null;
    let assetFetchAgain = false;
    let assetFetchFresh = false;
    self.fetchAllTrackableAssets = function ({ fresh = false } = {}) {
        if (tabDormancy.isDormant()) return Promise.resolve();
        if (fresh) assetFetchFresh = true;
        if (assetFetchInFlight) {
            assetFetchAgain = true;
            return assetFetchInFlight;
        }
        assetFetchInFlight = (async () => {
            try {
                do {
                    assetFetchAgain = false;
                    const freshThisTime = assetFetchFresh;
                    assetFetchFresh = false;
                    await fetchTrackableAssetsOnce(freshThisTime);
                } while (assetFetchAgain && !tabDormancy.isDormant());
            } finally {
                assetFetchInFlight = null;
            }
        })();
        return assetFetchInFlight;
    };

    // Refresh button: fetch now, skipping the cache, and start the 30s
    // interval again from here (if it's running yet).
    self.refreshAssetsNow = async function () {
        if (tabDormancy.isDormant()) return;
        if (assetDataRefreshTimer) startAssetDataRefreshTimer();
        self.assetsRefreshing(true);
        try {
            await self.fetchAllTrackableAssets({ fresh: true });
        } finally {
            self.assetsRefreshing(false);
        }
    };

    self.refreshTeamsAndAssets = function () {
        self.fetchAllTeamData();
        self.refreshAssetsNow();
    };

    async function fetchTrackableAssetsOnce(fresh) {
        const t = await getToken();   // blocks here until token is ready
        // With a simulated exercise chosen the radio half of the feed
        // comes from the exercise, so the first fetch waits until the
        // choice has been read. Note which selection this request is
        // for: if it changes while the request is in flight, the change
        // has asked for a fresh fetch (run straight after this one), so
        // this response is dropped rather than drawn over it.
        const simulatedExercise = self.simulatedExercise;
        await simulatedExercise.ready;
        const simulation = simulatedExercise.feedSelection();
        const simulationGeneration = simulatedExercise.generation();
        try {
            const assets = await BeaconClient.asset.filter('', beaconCtx(t, { simulation, refreshToken: refreshCadenceToken, fresh }));
            if (simulationGeneration !== simulatedExercise.generation()) return;
            if (simulation) {
                simulatedExercise.positionsReceived(assets.filter(a => a.type === 'psn').length);
            }
            assets.forEach(function (a) {
                myViewModel.getOrCreateAsset(a);
            })
            const fetchedAssetIds = new Set((assets || []).map(a => a.properties.id));
            const existingAssetIds = self.assetsById.keys();
            const assetsToRemove = [...existingAssetIds].filter(id => !fetchedAssetIds.has(id));
            assetsToRemove.forEach(id => {
                const asset = self.assetsById.get(id);
                if (!asset) return;
                unlinkAsset(asset);
                // Remove from observable array and registry
                self.trackableAssets.remove(asset);
                self.assetsById.delete(id);
                self.mapVM?.assetTrails?.untrack(asset);
            });
            //Update Asset/Team mappings only once after all changes
            self._attachAssetsToMatchingTeams();

            // Fetch shared default-asset mappings (runs after matching
            // so we know which teams have multiple assets)
            self._fetchSharedDefaultAssets();

            self.assetsFetchedAt(new Date());
            myViewModel._markInitialFetchDone();
        } catch (err) {
            if (simulationGeneration !== simulatedExercise.generation()) return;
            if (simulation && isSimulationUnavailable(err)) {
                // The exercise backend refused this Beacon sign-in: go back
                // to the real feed everywhere (endHere() refetches and
                // tells the user).
                console.warn("Simulated exercise feed unavailable, returning to the real feed:", err);
                simulatedExercise.endHere('unavailable');
                return;
            }
            console.error("Error fetching trackable assets:", err);
            showAlert(simulation
                ? 'Failed to fetch the simulated exercise positions. Showing the last positions received.'
                : 'Failed to fetch trackable assets. Your session may have expired', 'danger', 5000);
        }
    }

    self.fetchAllJobsData = async function () {
        const hqsFilter = myViewModel.config.incidentFilters().map(f => `Hq=${f.id}`).join('&');
        const statusFilterToView = myViewModel.config.jobStatusFilter().map(status => `JobStatusTypeIds=${Enum.JobStatusType[status]?.Id}`).filter(id => id !== undefined).join('&');
        const incidentTypeFilterToView = myViewModel.config.incidentTypeFilter().map(type => `JobTypeIds=${Enum.IncidentType[type]?.Id}`).filter(id => id !== undefined).join('&');
        const sectorToView = myViewModel.config.sectorFilters().map(s => `SectorIds=${s.id}`).join('&');
        const { start, end } = fetchWindow(myViewModel.config);


        myViewModel.jobsLoading(true);

        // A push can land for one of these jobs while this request is in
        // flight -- its data would already be fresher than what this
        // response carries, so anything updated after this point gets
        // skipped in the per-page merge below rather than clobbered back to
        // this request's (now stale) snapshot.
        const pollStartTime = Date.now();

        const t = await getToken();   // blocks here until token is ready
        const loginRefusals = self.beaconLoginRefusals;

        const paramsArray = [
            `StartDate=${start.toISOString()}`,
            `EndDate=${end.toISOString()}`,
            hqsFilter,
            statusFilterToView,
            incidentTypeFilterToView,
            sectorToView,
            self.config.applySectorsToIncidents() ? `Unsectorised=${self.config.includeIncidentsWithoutSector()}` : '',
        ].filter(param => param && param.trim() !== '');

        // Lean model (2): the only search model with ImageCount, InFrao,
        // EventId and ActionRequiredTags. It has no Sector (Job.sectorKnown
        // covers that) and combined caller/contact names (see
        // splitLeanContactFields). Search ignores 6 ("Edit") and returns full.
        const url = [...paramsArray, 'ViewModelType=2'].join('&');
        // What is being asked for, less the dates, which move on every call.
        const query = [self.config.fetchPeriod(), self.config.fetchForward(), ...paramsArray.slice(2)].join('&');
        incidentAlerter.fetching(query);

        try {
            const allJobs = await BeaconClient.job.searchRaw(url, beaconCtx(t, {
                onPage: (page) => { // merge results as they come in per page
                    page.results.forEach(function (t) {
                        const existing = myViewModel.jobsById.get(t.Id);
                        if (existing && existing.lastDataUpdate().getTime() > pollStartTime) {
                            console.log("Skipping poll merge for job", t.Id, "-- fresher push data already applied");
                            return;
                        }
                        myViewModel.getOrCreateJob(t);
                    });
                },
            }));
            console.log("Total jobs fetched:", allJobs.results.length);

            // Clean up jobs that no longer exist in the feed
            const fetchedJobIds = new Set(allJobs.results.map(j => j.Id));
            const existingJobIds = new Set(self.jobs().map(j => j.id()));

            const jobsToQuery = [...existingJobIds].filter(id => !fetchedJobIds.has(id));

            jobsToQuery.forEach(id => {
                const job = self.jobsById.get(id);
                if (!job) return;
                if (!job.isFilteredIn()) return;
                console.log("Refreshing job no longer in feed:", id);
                job.refreshDataAndTasking(); // ensure latest data

            });


            incidentAlerter.fetched(query, self.jobs());

            myViewModel._markInitialFetchDone();
            myViewModel.jobsLoading(false);
            self.noteFullRefreshOk('jobs', loginRefusals);
            // Runs here (not alongside the fetchAllJobsData() call itself)
            // so it sees this cycle's actual results -- fetchAllJobsData is
            // async and its merges land after the network round-trip, not
            // synchronously when it's called.
            self.fetchAllUnacceptedNotifications();
        } catch (err) {
            console.error("Failed to fetch jobs:", err);
            myViewModel.jobsLoading(false);
        }
    }

    self.fetchAllTeamData = async function () {
        const hqsFilter = this.config.teamFilters().map(f => ({ Id: f.id }));

        const statusFilterToView = filterDescriptionsToEnumIds(myViewModel.config.teamStatusFilter(), Enum.TeamStatusType, 'Description');

        // Team type allow-list (Field / Operations / Aviation) -> Beacon TypeIds.
        // Empty array means "all types" -- teamSearch omits the param entirely.
        const typeFilterToView = filterDescriptionsToEnumIds(myViewModel.config.teamTypeFilter(), Enum.TeamType, 'Name');
        const { start, end } = fetchWindow(myViewModel.config);
        myViewModel.teamsLoading(true);
        // See fetchAllJobsData -- protects against a push landing on one of
        // these teams while this request is in flight.
        const pollStartTime = Date.now();
        const t = await getToken();   // blocks here until token is ready
        const loginRefusals = self.beaconLoginRefusals;
        try {
            const teams = await BeaconClient.team.search(hqsFilter, start, end, beaconCtx(t, {
                statusTypes: statusFilterToView,
                typeIds: typeFilterToView,
                onPage: (page) => {
                    page.results.forEach(function (t) {
                        const existing = myViewModel.teamsById.get(t.Id);
                        if (existing && existing.lastDataUpdate.getTime() > pollStartTime) {
                            console.log("Skipping poll merge for team", t.Id, "-- fresher push data already applied");
                            return;
                        }
                        myViewModel.getOrCreateTeam(t);
                    });
                },
            }));

            console.log("Total teams fetched:", teams.results.length);
            myViewModel._markInitialFetchDone();
            myViewModel.teamsLoading(false);
            self.noteFullRefreshOk('teams', loginRefusals);

            // Loop over all the teams in the results and compare them to self.teams
            const fetchedTeamIds = new Set(teams.results.map(t => t.Id));
            const existingTeamIds = new Set(self.teams().map(t => t.id()));

            // Find teams that exist in self.teams but not in the fetched results
            const teamsToQuery = [...existingTeamIds].filter(id => !fetchedTeamIds.has(id));

            // Remove the unmatched teams
            teamsToQuery.forEach(id => {
                const team = self.teamsById.get(id);
                if (!team) return;
                if (!team.isFilteredIn()) return;
                console.log("Refreshing team no longer in feed:", id, team.callsign());
                team.refreshDataAndTasking(); // ensure latest data
            });
        } catch (err) {
            console.error("Failed to fetch teams:", err);
            myViewModel.teamsLoading(false);
        }
    }

    var assetDataRefreshTimer = null

    function startAssetDataRefreshTimer() {
        if (assetDataRefreshTimer) clearInterval(assetDataRefreshTimer);
        assetDataRefreshTimer = setInterval(() => {
            if (tabDormancy.isDormant()) return;
            self.fetchAllTrackableAssets()
        }, 30000);
    };


    // No batch API exists for unaccepted notifications (unlike tasking),
    // so this is still one REST call per ICEMS job -- but triggered by the
    // shared jobs/teams refresh cycle below instead of each job running its
    // own independent 30s timer.
    self.fetchAllUnacceptedNotifications = function () {
        self.filteredJobs().forEach(job => {
            if (job.icemsIncidentIdentifier()) job.refreshUnacceptedNotifications();
        });
    };

    // ---------------- REFRESH TIMER FOR JOBS + TEAMS -----------------

    let jobsTeamsTimer = null;

    function startJobsTeamsTimer() {
        // clear old timer
        if (jobsTeamsTimer) clearInterval(jobsTeamsTimer);

        const interval = effectiveRefreshIntervalMs();

        jobsTeamsTimer = setInterval(() => {
            if (tabDormancy.isDormant()) return;
            self.fetchAllJobsData(); // triggers fetchAllUnacceptedNotifications itself, once its results land
            self.fetchAllTeamData();
        }, interval);

        console.log("Jobs/Teams refresh timer started:", interval, "ms");
    }

    // ---------------- CATCH UP AFTER LIVE UPDATES RECONNECT -----------------
    // Pushes sent while the connection was down are gone. Re-fetch what they
    // would have updated rather than leaving it to the next poll: everything
    // the poll covers, plus tasking (its batch skips recently fetched jobs)
    // and ICEMS data (which has no poll at all).
    self.catchUpAfterReconnect = async function () {
        console.log('[SignalR] catching up on anything missed while disconnected');
        // This is the poll, so start the interval again from here.
        startJobsTeamsTimer();
        startBatchTaskingTimer();
        self.fetchAllTeamData();
        // Jobs first, so incidents created during the gap get tasking too.
        await self.fetchAllJobsData();
        self.fetchBatchJobTasking({ force: true });
        self.filteredJobs().forEach(job => job.refreshIcemsIncident({ force: true }));

        const modalVisible = document.getElementById('jobTimelineModal')?.classList.contains('show');
        if (modalVisible && self.jobTimelineVM?.job()) self.jobTimelineVM.refreshCurrentJob({ silent: true });
    };

    // ---------------- DROP INCIDENTS NOBODY NEEDS -----------------
    // Polling and push only ever add incidents; one that completes (or
    // otherwise leaves the filters) just stops being shown. Drop it -- with
    // its taskings -- once it has been out for a while and nothing on
    // screen still refers to it. See utils/jobSweep.js.

    const jobsOutSince = new Map();

    function jobStillNeeded(job) {
        if (self.jobMatchesConfigFilters(job)) return true;
        if (self.isIncidentPinned(job.id())) return true;
        if (job.marker || job.expanded() || job.popUpIsOpen()) return true;
        if (self.selectedJob() === job || self.mapVM?.openPopup()?.ref === job) return true;
        // A team on the board lists its taskings, completed ones included.
        return job.taskings().some(t => t.team?.isFilteredIn?.());
    }

    self.dropUnneededJobs = function () {
        const drop = selectJobsToDrop(self.jobs(), { now: Date.now(), outSince: jobsOutSince, keep: jobStillNeeded });
        if (!drop.length) return;

        const dropSet = new Set(drop);
        const deadTaskings = new Set();
        drop.forEach(job => {
            self.jobsById.delete(job.id());
            self.mapVM?.destroyJobPopupVM(job);
            job.taskings().forEach(t => {
                deadTaskings.add(t);
                self.taskingsById.delete(t.id());
                const team = t.team;
                if (team?.taskings) {
                    team.taskings.remove(t);
                    // Its list is now partial: refetch if it's listed again.
                    team.taskingsDropped = true;
                }
            });
        });
        self.jobs(self.jobs().filter(j => !dropSet.has(j)));
        if (deadTaskings.size) self.taskings(self.taskings().filter(t => !deadTaskings.has(t)));
        console.log(`[sweep] Dropped ${drop.length} incidents and ${deadTaskings.size} taskings no longer needed`);
    };

    setInterval(() => self.dropUnneededJobs(), 5 * 60 * 1000);



    // re-arm timers when refreshInterval changes
    self.config.refreshInterval.subscribe(() => {
        console.log("refreshInterval changed → restarting timers");
        startJobsTeamsTimer();
        startBatchTaskingTimer();
    });

    // Same for the signalrEnabled toggle -- effectiveRefreshIntervalMs()
    // depends on it too. (The SignalR connection itself is started/stopped
    // to match by a separate subscriber in the DOMContentLoaded handler.)
    self.config.signalrEnabled.subscribe(() => {
        console.log("signalrEnabled changed → restarting timers");
        startJobsTeamsTimer();
        startBatchTaskingTimer();
    });



    const tagFetchPromises = Object.keys(Enum.TagGroup).map((key) => {
        const groupId = Enum.TagGroup[key]?.Id;
        if (groupId) {
            return getToken()
                .then((t) => BeaconClient.tags.getGroup(groupId, beaconCtx(t)))
                .then((tags) => {
                    self.allTags.push(...(tags || []).map(tagData => new Tag(tagData)));
                })
                .catch((err) => {
                    console.error(`Failed to fetch tags for group ${key}:`, err);
                });
        }
        return Promise.resolve();
    });

    Promise.all(tagFetchPromises)
        .finally(() => {
            self.tagsLoading(false);
        });



    // ---------------- DORMANT WHILE FORGOTTEN IN THE BACKGROUND -----------------
    // See utils/tabDormancy.js. A dormant tab has missed too much to patch up,
    // so it stays stopped and the user reloads it.

    self.tabDormancy = tabDormancy;
    self.tabPaused = ko.observable(false);
    // 'checking' | 'ok' | 'expired'. A reload starts from the stored token, so
    // with an expired one it would load nothing; only opening LAD again from
    // Beacon's Lighthouse menu stores a fresh one.
    self.pausedLogin = ko.observable('checking');
    self.pausedLoginChecking = ko.pureComputed(() => self.pausedLogin() === 'checking');
    self.pausedLoginOk = ko.pureComputed(() => self.pausedLogin() === 'ok');
    self.pausedLoginExpired = ko.pureComputed(() => self.pausedLogin() === 'expired');
    // Observable for the login banner's wording (see BEACON REFUSED THE LOGIN).
    self.dataLoadStarted = ko.observable(false);

    self.reloadPage = function () {
        window.location.reload();
    };
    const showPausedLoginOk = () => {
        self.pausedLogin('ok');
        ko.tasks.runEarly(); // it has to be showing to take focus
        document.querySelector('#tab-paused button')?.focus();
    };
    // Called with each token this page is handed, so a paused tab whose login
    // had expired offers Reload once a Beacon tab or another Lighthouse page
    // stores a fresh token.
    self.recheckPausedLogin = function () {
        if (self.pausedLoginExpired() && !BeaconToken.nearExpiry(tokenExp)) showPausedLoginOk();
    };
    const checkPausedLogin = async () => {
        // Renewed by now unless the tab was frozen past expiry. One more try:
        // another tab may have stored a newer token, or a renewal may work.
        if (BeaconToken.nearExpiry(tokenExp)) await refreshCadenceToken();
        if (BeaconToken.nearExpiry(tokenExp)) self.pausedLogin('expired');
        else showPausedLoginOk();
    };
    tabDormancy.onDormant = () => {
        stopBeaconSignalRConnection();
    };
    tabDormancy.onReturn = () => {
        // Nothing has loaded behind the config modal yet, so nothing is stale.
        if (!self.dataLoadStarted()) {
            tabDormancy.reset();
            return;
        }
        if (self.tabPaused()) return;
        // Also here: a frozen tab's dormant timer may never have run.
        stopBeaconSignalRConnection();
        // Dialogs sit outside .app, and their hotkeys would still submit them
        // from stale data. The browser's own handling of a key (Enter on
        // Reload, Tab, reload shortcuts) isn't affected by stopping listeners.
        Array.from(document.body.children).forEach((el) => {
            if (el.id !== 'tab-paused') el.inert = true;
        });
        ['keydown', 'keyup'].forEach((type) => {
            window.addEventListener(type, (e) => e.stopImmediatePropagation(), true);
        });
        self.tabPaused(true);
        checkPausedLogin();
    };

    // ---------------- BEACON REFUSED THE LOGIN -----------------
    // A 401 on any Beacon request (bar the asset feeds, below) means this tab's login stopped working, so
    // whatever failed didn't update and the timed refreshes won't either: the
    // whole page may be out of date, not just the one lookup. Once a newer
    // token arrives (another Beacon tab, or LAD opened again from Beacon) the
    // banner offers Reload, as a reload starts from the stored token. It goes
    // away by itself once a jobs refresh and a teams refresh have both worked
    // since the last 401, as the lists are then up to date again. Before the
    // first load (still on the Configuration screen) nothing is stale, so a
    // newer token clears it straight away: the searches just work again.
    self.beaconLoginRejected = ko.observable(false);
    self.beaconLoginRenewed = ko.observable(false);
    // Counts 401s. Each jobs/teams refresh notes it when sending, so one sent
    // before the latest 401 can't clear the banner.
    self.beaconLoginRefusals = 0;
    let refreshedSinceRefusal = new Set();
    let rejectedToken = null;
    self.noteFullRefreshOk = function (part, refusalsWhenSent) {
        if (!self.beaconLoginRejected() || refusalsWhenSent !== self.beaconLoginRefusals) return;
        refreshedSinceRefusal.add(part);
        if (refreshedSinceRefusal.has('jobs') && refreshedSinceRefusal.has('teams')) {
            self.beaconLoginRejected(false);
            self.beaconLoginRenewed(false);
        }
    };
    self.recheckRejectedLogin = function () {
        if (self.beaconLoginRejected() && token !== rejectedToken && !BeaconToken.nearExpiry(tokenExp)) {
            if (self.dataLoadStarted()) {
                self.beaconLoginRenewed(true);
            } else {
                self.beaconLoginRejected(false);
            }
        }
    };
    onBeaconAuthError((err, refusedToken) => {
        // Only Beacon itself. The CADence exercise feed also goes through
        // request(), and its backend 401s a stale token copy before retrying
        // with a newer one (cadenceSimulation.js feedRequest).
        if (!String(err.url).startsWith(apiHost + '/')) return;
        // The radio and telematics asset feeds 401 for users without access
        // to them while the login itself is fine; the asset layer just stays
        // empty (BeaconClient/asset.js).
        if (String(err.url).startsWith(apiHost + '/Api/v1/ResourceLocations/')) return;
        self.beaconLoginRefusals++;
        refreshedSinceRefusal = new Set();
        rejectedToken = refusedToken;
        self.beaconLoginRenewed(false);
        self.beaconLoginRejected(true);
        // A request sent with an older token can be refused after a newer one
        // has already arrived.
        self.recheckRejectedLogin();
    });

    self.UserPressedSaveOnTheConfigModal = function () {
        self.dataLoadStarted(true);
        //re-fetch data based on new config
        initialFetchesPending = 2; // teams, jobs
        self.fetchAllJobsData(); // triggers fetchAllUnacceptedNotifications itself, once its results land
        self.fetchAllTeamData();
        self.fetchAllTrackableAssets();

        startJobsTeamsTimer();
        startAssetDataRefreshTimer();
        startBatchTaskingTimer();
    }

    // --- Polling layers ---
    registerAircraftLayer(self, map, getToken, apiHost, params);
    registerEnrouteLinesLayer(self, map);
    registerIncidentPhotosLayer(self, map, { getToken, apiHost, userId: params.userId, BeaconClient });
    registerTransportCamerasLayer(self, map, getToken, apiHost, params);
    registerHazardWatchWarningsLayer(self, apiHost);
    registerRfsFiresNearMeLayer(self);

    registerUnitBoundaryLayer(self, map, getToken, apiHost, params);
    registerTransportIncidentsLayer(self, map, getToken, apiHost, params);

    registerSESZonesGridLayer(self);
    registerSESClustersLayer(self);
    registerSESUnitsZonesHybridGridLayer(self, map);
    registerSESUnitLocationsLayer(self);
    renderFRAOSLayer(self, map, getToken, apiHost, params);
    registerPowerBoundariesGridLayer(self, map);
    registerPowerOutagesLayers(self, getToken);
    registerWaterNSWBoundariesLayer(self);
    registerEPAContaminationSitesLayer(self);
    registerNSWDeclaredDamsLayer(self);
    registerFloodSmartLayers(self, getToken);
    registerCouncilCamerasLayers(self, getToken);
    registerTerrainLayers(self, map);
    registerPastFloodLayers(self);
    registerBOMLandWarningsLayer(self, sourceUrl);
    registerBOMSevereThunderstormWarningLayer(self, sourceUrl);
    registerBOMSevereThunderstormCellsLayer(self, sourceUrl);
    registerBOMVolcanicAshLayer(self, sourceUrl);
    registerBOMRainfallLayer(self, sourceUrl);
    // Tile overlays join the bottom of the default layer order as they
    // register, so registering storms first draws them over the radar.
    registerBOMThunderstormTrackingLayer(self, sourceUrl);
    registerBOMRadarLayer(self, sourceUrl);
    registerBOMAllFloodLevelsLayer(self, sourceUrl);
    registerBOMSatTrueColorLayer(self, sourceUrl);
    registerBOMWindLayer(self, sourceUrl);
    registerBOMMSLPLayer(self, sourceUrl);
    registerBOMLightningLayer(self, sourceUrl);
    registerBOMLightning24hLayer(self, sourceUrl);
    registerBOMTsunamiLayer(self, sourceUrl);
    registerBOMTropicalCycloneLayer(self, sourceUrl);
    registerBOMFireDangerRatingLayer(self, sourceUrl);
    registerBOMHeatwaveLayer(self, sourceUrl);
    registerBOMHazardousSurfLayer(self, sourceUrl);
    registerBOMCoastalHazardLayer(self, sourceUrl);
    registerBOMRoadWeatherLayer(self, sourceUrl);
    registerBOMSurfaceGustLayer(self, sourceUrl);
    registerBOMSurfaceTempLayer(self, sourceUrl);
    registerBOMFireBehaviourIndexLayer(self, sourceUrl);
    registerBOMHazardousWindLayer(self, sourceUrl);
    registerBOMFloodWarningBoundariesLayer(self, sourceUrl);
    registerBOMFireWeatherDistrictsLayer(self, sourceUrl);
    registerBOMSeaSurfaceTempLayer(self, sourceUrl);
    registerRainRadarLayer(self, map);
    registerCollabLayers(self, sourceUrl, markerActorId, getToken, getMemberId);

    // --- Layers Drawer (under zoom)
    const LayersDrawer = L.Control.extend({
        options: { position: "topleft" },

        initialize(opts = {}) {
            L.Util.setOptions(this, opts);
            this._currentBase = initialBasemap; // already on the map, see above
            this._baseKey = minimapInitialKey;
            this._open = localStorage.getItem("layers.open") === "1";
            this._presets = parsePresets(localStorage.getItem(PRESETS_STORAGE_KEY));
            this._editingPreset = null;
        },

        onAdd(map) {
            const c = L.DomUtil.create("div", "layers-drawer");
            this._container = c;
            this._map = map;

            // stop wheel -> no map zoom when scrolling the panel
            c.addEventListener("wheel", (e) => { e.stopPropagation(); }, { passive: false });

            c.innerHTML = `
      <div class="leaflet-bar">
        <button class="btn btn-light btn-sm shadow-sm ld-toggle-btn" style="border: 10px;"
                title="Layers"
                aria-expanded="${this._open ? "true" : "false"}">
          <i class="fas fa-layer-group"></i>
          <span class="ld-load-ring" hidden></span>
          <span class="ld-load-badge" hidden></span>
        </button>
        <div class="layer-preset-bar"></div>
      </div>
      <div class="ld-panel ${this._open ? "" : "d-none"} shadow-sm rounded-3">
        <!-- Search box -->
        <div class="ld-search-row p-2 d-flex gap-1">
          <input type="text" class="form-control form-control-sm ld-search-input" placeholder="Search layers..." />
          <button type="button" class="btn btn-sm btn-outline-secondary ld-stack-btn"
                  title="Layer order &amp; transparency" aria-label="Layer order and transparency settings">
            <i class="fas fa-sliders-h"></i>
          </button>
        </div>
        <!-- Section rail (Basemap, On the map, then each overlay group) and the selected section -->
        <div class="ld-body">
          <nav class="ld-rail" aria-label="Layer groups"></nav>
          <div class="ld-pane">
            <div class="ld-pane-title"></div>
            <div class="ld-bases"></div>
            <div class="ld-presets"></div>
            <div class="ld-grid"></div>
            <div class="ld-empty" hidden></div>
          </div>
        </div>
      </div>
    `;

            // --- Basemap dropdown ---
            const basemapNames = [
                { name: "Esri Topographic", key: "Topographic" },
                { name: "Esri Streets", key: "Streets" },
                { name: "Esri Imagery", key: "Imagery" },
                { name: "Esri Dark", key: "DarkGray" },
                { name: "Spatial NSW", key: "nsw-vector" },
                { name: "SIX Maps Base Map", key: "nsw-base" },
                { name: "SIX Maps Imagery", key: "nsw-imagery" }
            ];

            const basemapThumbs = {
                "Topographic": "https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/16/39312/60258",
                "Streets": "https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/16/39312/60258",
                "Imagery": "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/16/39312/60258",
                "DarkGray": "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/16/39312/60258",
                "nsw-vector": "https://static.lighthouse-extension.com/map/nsw_vector.png",
                "nsw-base": "https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Base_Map/MapServer/tile/16/39312/60258",
                "nsw-imagery": "https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/tile/16/39312/60258",
            };

            this._basemapNames = basemapNames;

            // Basemap section: a thumbnail tile per basemap
            const bases = c.querySelector(".ld-bases");
            basemapNames.forEach(({ name, key }) => {
                const thumb = basemapThumbs[key] || basemapThumbs["Topographic"];
                const tile = document.createElement("button");
                tile.type = "button";
                tile.className = "ld-base-tile";
                tile.dataset.base = key;
                tile.dataset.label = name;
                tile.innerHTML = `<img class="ld-base-thumb" src="${thumb}" alt="" loading="lazy" />
                    <span class="ld-base-name">${name}</span>`;
                tile.addEventListener("click", () => {
                    if (key === this._baseKey) return;
                    this._setBasemap(key, map);
                    this._baseKey = key;
                    localStorage.setItem("map.base", key);
                    this._markBasemap(key);
                });
                bases.appendChild(tile);
            });

            const storedSection = localStorage.getItem("layers.section");
            this._section = storedSection || "__on";

            if (!this._currentBase) this._setBasemap(this._baseKey, map);

            this._searchInput = c.querySelector(".ld-search-input");
            this._presetBar = new LayerPresetBar(c.querySelector(".layer-preset-bar"), (id) => this.togglePreset(id));
            this._renderOverlays();

            // Layers switched on or off elsewhere (Configuration, the radar
            // chip, focusing an asset) change which presets are on
            map.on("layeradd layerremove", (ev) => {
                if (this._presetLayers.has(ev.layer)) this._schedulePresetPaint();
            });

            // Repaint a row + the button badge whenever a layer's load status changes
            self.mapVM.onLayerStatusChange((key) => this._paintStatus(key));
            this._paintBadge();

            // --- Search filter ---
            const searchInput = c.querySelector(".ld-search-input");

            // Opens Configuration > Map layers, carrying
            // over whatever is typed in the drawer's search.
            L.DomEvent.on(c.querySelector(".ld-stack-btn"), "click", (ev) => {
                L.DomEvent.stop(ev);
                self.config.openLayerStackSettings(searchInput.value);
            });
            this._searchFilter = (query) => {
                searchInput.value = query;
                this._applyView();
            };

            searchInput.addEventListener("input", () => this._applyView());

            // Keep the rail counts in step as rows are toggled
            c.querySelector(".ld-grid").addEventListener("click", (ev) => {
                if (ev.target.closest(".ld-overlay-btn")) this._updateCounts();
            });

            // --- Toggle button ---
            const toggleBtn = c.querySelector(".ld-toggle-btn");
            const panel = c.querySelector(".ld-panel");

            // Size the panel to the map, not the window: stop short of the
            // map's right edge, and above the Legend in the bottom corner.
            const fitPanel = () => {
                requestAnimationFrame(() => {
                    if (panel.classList.contains("d-none")) return;
                    const mapRect = map.getContainer().getBoundingClientRect();
                    const rect = panel.getBoundingClientRect();
                    const width = Math.max(Math.min(560, mapRect.right - rect.left - 12), 260);
                    panel.style.width = width + "px";
                    panel.classList.toggle("ld-narrow", width < 400);
                    const avail = mapRect.bottom - rect.top - 56;
                    panel.style.height = Math.max(Math.min(avail, 480), 200) + "px";
                });
            };
            this._fitPanel = fitPanel;
            map.on("resize", fitPanel);

            L.DomEvent.on(toggleBtn, "click", (ev) => {
                L.DomEvent.stop(ev);
                const hidden = panel.classList.toggle("d-none");
                toggleBtn.setAttribute("aria-expanded", (!hidden).toString());
                toggleBtn.parentElement.classList.toggle("no-border", !hidden);
                localStorage.setItem("layers.open", hidden ? "0" : "1");
                if (!hidden) {
                    // Clear search when opening
                    searchInput.value = "";
                    this._searchFilter("");
                    fitPanel();
                }
            });

            // Re-fit when window resizes
            window.addEventListener("resize", () => {
                if (!panel.classList.contains("d-none")) fitPanel();
            });

            // Initial fit if panel starts open
            if (this._open) setTimeout(fitPanel, 50);

            // Close panel when map is clicked
            map.on("click", () => {
                if (!panel.classList.contains("d-none")) {
                    panel.classList.add("d-none");
                    toggleBtn.setAttribute("aria-expanded", "false");
                    toggleBtn.parentElement.classList.remove("no-border");
                    localStorage.setItem("layers.open", "0");
                }
            });

            L.DomEvent.disableClickPropagation(c);
            // Leaflet finds that flag by walking up from the click target; a
            // preset button the click re-rendered is detached by then, so the
            // map would take it as a map click and close the panel.
            c.addEventListener("click", (ev) => ev.stopPropagation());

            return c;
        },

        /** Rebuild the overlay grid (e.g. after a new collaborative layer is created). */
        refresh() {
            if (!this._container) return;
            this._renderOverlays();
            this._searchFilter?.("");
        },

        _renderOverlays() {
            const map = this._map;
            const c = this._container;

            // --- Overlays: group by def.group ---
            const overlayDefs = self.mapVM.getOverlayDefsForControl() || [];
            const byGroup = new Map();
            overlayDefs.forEach((def) => {
                const g = def.group || "";
                if (!byGroup.has(g)) byGroup.set(g, []);
                byGroup.get(g).push(def);
            });

            const groupTitle = (k) => (k && String(k).trim() ? k : "Other");

            // Alphabetical: registration order sets the draw order, not this.
            const groups = new Map([...byGroup].sort((a, b) => groupTitle(a[0]).localeCompare(groupTitle(b[0]))));

            // --- Build a cell per group; _applyView shows the selected section ---
            const grid = c.querySelector(".ld-grid");
            grid.innerHTML = "";
            this._statusRows = new Map(); // polling layer key -> row button
            this._rows = new Map(); // overlay key -> { btn, layer, label }
            this._presetLayers = new Set(); // overlay layers, to spot toggles made elsewhere

            groups.forEach((defs, groupKey) => {
                const cell = document.createElement("div");
                cell.className = "ld-grid-cell";
                cell.dataset.group = groupTitle(groupKey);

                // Group header (static label)
                const header = document.createElement("div");
                header.className = "ld-group-header";
                header.innerHTML = `<span class="ld-group-name">${groupTitle(groupKey)}</span>`;

                // Layer list (always visible)
                const body = document.createElement("div");
                body.className = "ld-group-body";

                const addSubHeader = (name) => {
                    const subHeader = document.createElement("div");
                    subHeader.className = "ld-subgroup-header";
                    subHeader.dataset.subgroup = name;
                    subHeader.textContent = name;
                    body.appendChild(subHeader);
                };
                let subgroup = null;

                // If this is the Markers group, add Incidents toggle first
                if (groupKey === 'Markers') {
                    subgroup = "Incidents";
                    addSubHeader(subgroup);
                    // Its layers register in draw order, so bring the rest of
                    // the Incidents sub-group up to follow the toggle.
                    defs.sort((a, b) => (b.subgroup === "Incidents") - (a.subgroup === "Incidents"));

                    const incidentsBtn = document.createElement("button");
                    incidentsBtn.type = "button";
                    const isIncidentsOn = self.incidentsVisible();
                    incidentsBtn.className = "btn btn-sm w-100 text-start d-flex align-items-center justify-content-between mb-1 ld-overlay-btn " +
                        (isIncidentsOn ? "btn-outline-secondary active" : "btn-outline-secondary");
                    incidentsBtn.dataset.label = "Incidents";
                    incidentsBtn.dataset.subgroup = subgroup;
                    incidentsBtn.innerHTML = `
                        <span class="me-2">Incidents</span>
                        <span class="ms-auto">
                            <i class="fas ${isIncidentsOn ? "fa-toggle-on" : "fa-toggle-off"}"></i>
                        </span>`;

                    incidentsBtn.addEventListener("click", () => {
                        const icon = incidentsBtn.querySelector("i");
                        const currentState = self.incidentsVisible();
                        const newState = !currentState;
                        self.incidentsVisible(newState);

                        if (newState) {
                            incidentsBtn.classList.add("active");
                            if (icon) { icon.classList.remove("fa-toggle-off"); icon.classList.add("fa-toggle-on"); }
                        } else {
                            incidentsBtn.classList.remove("active");
                            if (icon) { icon.classList.remove("fa-toggle-on"); icon.classList.add("fa-toggle-off"); }
                        }
                    });

                    body.appendChild(incidentsBtn);
                }

                // Build layer toggle buttons, with a sub-heading where a run of
                // layers shares a subgroup (e.g. one council system's layers)
                defs.forEach(({ key, statusKey, label, layer, visibleByDefault, subgroup: sub }) => {
                    if (sub && sub !== subgroup) addSubHeader(sub);
                    subgroup = sub || null;

                    const stored = localStorage.getItem(`ov.${key}`);
                    const saved = (stored === null)
                        ? (visibleByDefault === true)
                        : (stored === "1");

                    if (saved) map.addLayer(layer);

                    const obtn = document.createElement("button");
                    obtn.type = "button";
                    obtn.className =
                        "btn btn-sm w-100 text-start d-flex align-items-center justify-content-between mb-1 ld-overlay-btn " +
                        (saved ? "btn-outline-secondary active" : "btn-outline-secondary");
                    obtn.dataset.key = key;
                    obtn.dataset.label = label;
                    if (sub) obtn.dataset.subgroup = sub;
                    obtn.innerHTML = `
                        <span class="me-2">${label}</span>
                        <span class="ms-auto">
                            <i class="fas ${saved ? "fa-toggle-on" : "fa-toggle-off"}"></i>
                        </span>`;

                    if (statusKey) {
                        // Load status: pill beside the toggle, detail line under the label
                        obtn.classList.add("ld-has-status", "flex-wrap");
                        const pill = document.createElement("span");
                        pill.className = "ld-status";
                        obtn.querySelector(".ms-auto").before(pill);
                        const detail = document.createElement("span");
                        detail.className = "ld-status-detail";
                        detail.hidden = true;
                        obtn.appendChild(detail);
                        obtn.addEventListener("mouseenter", () => this._updateStatusTitle(statusKey));
                        this._statusRows.set(statusKey, obtn);
                        this._paintStatus(statusKey, { badge: false });
                    }

                    obtn.addEventListener("click", (ev) => {
                        if (statusKey && ev.target.closest(".ld-status-retry")) {
                            self.mapVM.refreshPollingLayer(statusKey);
                            return;
                        }
                        this._setRow(key, !obtn.classList.contains("active"));
                    });

                    this._rows.set(key, { btn: obtn, layer, label });
                    this._presetLayers.add(layer);
                    body.appendChild(obtn);
                });

                cell.appendChild(header);
                cell.appendChild(body);
                grid.appendChild(cell);
            });

            this._renderRail([...groups.keys()].map(groupTitle));
            this._markBasemap(this._baseKey);
            this._renderPresets();
            this._applyView();
        },

        /** Turn an overlay row's layer on or off, saving it like a click on its toggle. */
        _setRow(key, on) {
            const row = this._rows.get(key);
            if (!row) return;
            if (on) this._map.addLayer(row.layer);
            else this._map.removeLayer(row.layer);
            localStorage.setItem(`ov.${key}`, on ? "1" : "0");
            row.btn.classList.toggle("active", on);
            const icon = row.btn.querySelector("i");
            if (icon) {
                icon.classList.toggle("fa-toggle-on", on);
                icon.classList.toggle("fa-toggle-off", !on);
            }
        },

        /** Overlays on/off, basemap and incidents toggle, for a shared config. */
        getShareLayers() {
            return captureMapLayers({
                overlayKeys: this._rows?.keys() || [],
                isOn: (key) => !!this._isLayerOn(key),
                basemap: this._baseKey,
                incidentsVisible: self.incidentsVisible(),
            });
        },

        /** Apply a shared config's map layers (utils/sharedMapLayers.js). */
        applyShareLayers(shared) {
            applyMapLayers(shared, {
                hasOverlay: (key) => !!this._rows?.has(key),
                setOverlay: (key, on) => this._setRow(key, on),
                hasBasemap: (key) => !!this._container?.querySelector(`.ld-base-tile[data-base="${CSS.escape(key)}"]`),
                setBasemap: (key) => {
                    if (key === this._baseKey) return;
                    this._setBasemap(key, this._map);
                    this._baseKey = key;
                    localStorage.setItem("map.base", key);
                    this._markBasemap(key);
                },
                setIncidentsVisible: (on) => {
                    if (on === self.incidentsVisible()) return;
                    self.incidentsVisible(on);
                    // its drawer toggle only repaints itself on a click
                    this.refresh();
                },
            });
        },

        // --- Layer presets (utils/layerPresets.js) ---

        /** Whether an overlay is on the map; null if no such layer (any more). */
        _isLayerOn(key) {
            const row = this._rows?.get(key);
            return row ? this._map.hasLayer(row.layer) : null;
        },

        _savePresets(presets) {
            this._presets = presets;
            try {
                localStorage.setItem(PRESETS_STORAGE_KEY, serialisePresets(presets));
            } catch (err) {
                console.warn("Could not save layer presets:", err);
            }
            this._renderPresets();
            this._applyView();
        },

        /** Switch a preset's layers all on, or all off when they are all on already. */
        togglePreset(id) {
            const preset = this._presets.find((p) => p.id === id);
            if (!preset) return;
            presetToggleChanges(preset, (k) => this._isLayerOn(k))
                .forEach(({ key, on }) => this._setRow(key, on));
            // layeradd/layerremove repaint the preset states on the next frame
            if (this._section === "__on") this._applyView();
            else this._updateCounts();
        },

        /** The layers on now, as preset keys. */
        _layersOnNow() {
            return [...this._rows.keys()].filter((k) => this._isLayerOn(k));
        },

        /** Repaint preset rows, the Save form and the pinned buttons after a layer change. */
        _schedulePresetPaint() {
            if (this._presetPaintQueued) return;
            this._presetPaintQueued = true;
            requestAnimationFrame(() => {
                this._presetPaintQueued = false;
                this._paintPresets();
                this._updateCounts();
            });
        },

        /** Icon picker: a row of radio-style icon buttons. */
        _iconPicker(selected) {
            const wrap = document.createElement("div");
            wrap.className = "ld-preset-icons";
            wrap.setAttribute("role", "radiogroup");
            wrap.setAttribute("aria-label", "Button icon");
            PRESET_ICONS.forEach((icon) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "ld-preset-icon";
                b.dataset.icon = icon;
                b.setAttribute("role", "radio");
                b.setAttribute("aria-checked", icon === selected ? "true" : "false");
                b.setAttribute("aria-label", icon.replace(/^fa-/, "").replace(/-/g, " "));
                b.innerHTML = `<i class="fas ${icon} fa-fw"></i>`;
                b.addEventListener("click", () => {
                    wrap.querySelectorAll(".ld-preset-icon").forEach((o) => o.setAttribute("aria-checked", o === b ? "true" : "false"));
                });
                wrap.appendChild(b);
            });
            return wrap;
        },

        _pickedIcon(form) {
            return form.querySelector('.ld-preset-icon[aria-checked="true"]')?.dataset.icon || PRESET_ICONS[0];
        },

        /** Build the Presets section: a row per preset, then the Save form. */
        _renderPresets() {
            const box = this._container?.querySelector(".ld-presets");
            if (!box) return;
            // Keep half-typed names across a rebuild (e.g. a collaborative layer refresh)
            const draftNew = box.querySelector(".ld-preset-new .ld-preset-name-input")?.value;
            const draftEdit = box.querySelector(".ld-preset-edit .ld-preset-name-input")?.value;
            box.replaceChildren();

            const header = document.createElement("div");
            header.className = "ld-group-header";
            header.textContent = "Presets";
            box.appendChild(header);

            const pinnedCount = this._presets.filter((p) => p.pinned).length;
            this._presets.forEach((preset) => {
                const item = document.createElement("div");
                item.className = "ld-preset";
                item.dataset.id = preset.id;
                item.dataset.label = preset.name;

                if (this._editingPreset === preset.id) {
                    item.classList.add("ld-preset-edit");
                    item.appendChild(this._presetForm({
                        name: draftEdit ?? preset.name,
                        icon: preset.icon,
                        submitLabel: "Save",
                        replaceOption: true,
                        onSubmit: ({ name, icon, replace }) => {
                            this._editingPreset = null;
                            this._savePresets(this._presets.map((p) => (p.id !== preset.id ? p
                                : { ...p, name, icon, keys: replace ? this._layersOnNow() : p.keys })));
                        },
                        onCancel: () => { this._editingPreset = null; this._renderPresets(); this._applyView(); },
                        onDelete: () => {
                            this._editingPreset = null;
                            this._savePresets(this._presets.filter((p) => p.id !== preset.id));
                        },
                    }));
                    box.appendChild(item);
                    return;
                }

                const main = document.createElement("button");
                main.type = "button";
                main.className = "btn btn-sm btn-outline-secondary w-100 text-start d-flex align-items-center ld-preset-main";
                main.innerHTML = `
                    <i class="fas ${preset.icon} fa-fw ld-preset-glyph"></i>
                    <span class="ld-preset-text">
                        <span class="ld-preset-name"></span>
                        <span class="ld-preset-layers"></span>
                    </span>
                    <span class="ld-preset-part"></span>
                    <i class="fas fa-toggle-off ld-preset-switch"></i>`;
                main.querySelector(".ld-preset-name").textContent = preset.name;
                main.addEventListener("click", () => this.togglePreset(preset.id));

                const pin = document.createElement("button");
                pin.type = "button";
                pin.className = "ld-preset-action ld-preset-pin";
                pin.setAttribute("aria-pressed", preset.pinned ? "true" : "false");
                const pinFull = !preset.pinned && pinnedCount >= MAX_PINNED;
                pin.disabled = pinFull;
                pin.title = preset.pinned ? "Remove the button from the map tools"
                    : pinFull ? `Only ${MAX_PINNED} presets can have a map button. Unpin one first.`
                        : "Add a button for this preset to the map tools";
                pin.setAttribute("aria-label", pin.title);
                pin.innerHTML = `<i class="fas fa-thumbtack"></i>`;
                pin.addEventListener("click", () => this._savePresets(setPinned(this._presets, preset.id, !preset.pinned)));

                const edit = document.createElement("button");
                edit.type = "button";
                edit.className = "ld-preset-action ld-preset-editbtn";
                edit.title = "Rename, change layers or delete";
                edit.setAttribute("aria-label", `Edit preset ${preset.name}`);
                edit.innerHTML = `<i class="fas fa-pen"></i>`;
                edit.addEventListener("click", () => {
                    this._editingPreset = preset.id;
                    this._renderPresets();
                    this._applyView();
                    this._container.querySelector(".ld-preset-edit .ld-preset-name-input")?.focus();
                });

                item.append(main, pin, edit);
                box.appendChild(item);
            });

            if (!this._presets.length) {
                const none = document.createElement("div");
                none.className = "ld-empty ld-preset-none";
                none.textContent = "No presets yet.";
                box.appendChild(none);
            }

            const add = document.createElement("div");
            add.className = "ld-preset-new";
            const addTitle = document.createElement("div");
            addTitle.className = "ld-preset-new-title";
            addTitle.textContent = "Save the layers on now as a preset";
            const addInfo = document.createElement("div");
            addInfo.className = "ld-preset-new-info";
            add.append(addTitle, addInfo, this._presetForm({
                name: draftNew ?? "",
                icon: PRESET_ICONS[0],
                submitLabel: "Save preset",
                onSubmit: ({ name, icon }) => {
                    const keys = this._layersOnNow();
                    if (!keys.length) return;
                    const input = add.querySelector(".ld-preset-name-input");
                    if (input) input.value = ""; // so the rebuild doesn't keep it as a draft
                    this._savePresets([...this._presets, { id: newPresetId(this._presets), name, icon, keys, pinned: false }]);
                },
            }));
            box.appendChild(add);

            const footer = document.createElement("div");
            footer.className = "ld-preset-footer";
            const missing = missingDefaults(this._presets);
            if (missing.length) {
                const restore = document.createElement("button");
                restore.type = "button";
                restore.className = "btn btn-link btn-sm p-0 ld-preset-restore";
                restore.textContent = `Restore ${listNames(missing.map((p) => p.name))}`;
                restore.addEventListener("click", () => this._savePresets(restoreDefaults(this._presets)));
                footer.appendChild(restore);
            }
            // Back to the shipped presets, separate from Configuration's reset.
            // Deletes the user's own presets, so it asks for a second click.
            if (!isDefaultPresets(this._presets)) {
                const reset = document.createElement("button");
                reset.type = "button";
                reset.className = "btn btn-link btn-sm p-0 ms-auto ld-preset-reset";
                reset.textContent = "Reset to defaults";
                reset.addEventListener("click", () => {
                    if (reset.dataset.armed) {
                        this._editingPreset = null;
                        this._savePresets(parsePresets(null));
                        return;
                    }
                    reset.dataset.armed = "1";
                    reset.classList.add("text-danger");
                    reset.textContent = `Click again to replace all presets with ${listNames(parsePresets(null).map((p) => p.name))}`;
                    setTimeout(() => {
                        if (!reset.isConnected) return;
                        delete reset.dataset.armed;
                        reset.classList.remove("text-danger");
                        reset.textContent = "Reset to defaults";
                    }, 4000);
                });
                footer.appendChild(reset);
            }
            if (footer.childElementCount) box.appendChild(footer);

            this._paintPresets();
        },

        /**
         * Name, icon and buttons, for the Save form and a preset being edited.
         * The submit button is disabled while the name is blank, and (Save form
         * only) while no layers are on.
         */
        _presetForm({ name, icon, submitLabel, replaceOption = false, onSubmit, onCancel, onDelete }) {
            const form = document.createElement("form");
            form.className = "ld-preset-form";
            form.noValidate = true;
            const input = document.createElement("input");
            input.type = "text";
            input.className = "form-control form-control-sm ld-preset-name-input";
            input.placeholder = "Preset name";
            input.maxLength = MAX_NAME_LENGTH;
            input.value = name;
            input.setAttribute("aria-label", "Preset name");
            form.appendChild(input);
            form.appendChild(this._iconPicker(icon));

            let replace = null;
            if (replaceOption) {
                const label = document.createElement("label");
                label.className = "ld-preset-replace";
                replace = document.createElement("input");
                replace.type = "checkbox";
                replace.className = "form-check-input me-1";
                const text = document.createElement("span");
                text.className = "ld-preset-replace-text";
                label.append(replace, text);
                form.appendChild(label);
            }

            const buttons = document.createElement("div");
            buttons.className = "ld-preset-buttons";
            const submit = document.createElement("button");
            submit.type = "submit";
            submit.className = "btn btn-sm btn-primary ld-preset-submit";
            submit.textContent = submitLabel;
            buttons.appendChild(submit);
            if (onCancel) {
                const cancel = document.createElement("button");
                cancel.type = "button";
                cancel.className = "btn btn-sm btn-outline-secondary";
                cancel.textContent = "Cancel";
                cancel.addEventListener("click", onCancel);
                buttons.appendChild(cancel);
            }
            if (onDelete) {
                const del = document.createElement("button");
                del.type = "button";
                del.className = "btn btn-sm btn-outline-danger ms-auto ld-preset-delete";
                del.innerHTML = `<i class="fas fa-trash-alt me-1"></i>Delete`;
                del.addEventListener("click", onDelete);
                buttons.appendChild(del);
            }
            form.appendChild(buttons);

            const sync = () => this._paintPresetForm(form);
            input.addEventListener("input", sync);
            replace?.addEventListener("change", sync);
            input.addEventListener("keydown", (ev) => {
                // Esc cancels an edit; don't let typing reach the page's hotkeys
                if (ev.key === "Escape" && onCancel) { ev.preventDefault(); onCancel(); }
                ev.stopPropagation();
            });
            form.addEventListener("submit", (ev) => {
                ev.preventDefault();
                if (submit.disabled) return;
                onSubmit({ name: cleanName(input.value), icon: this._pickedIcon(form), replace: !!replace?.checked });
            });
            return form;
        },

        _paintPresetForm(form) {
            const onNow = this._layersOnNow().length;
            const named = !!cleanName(form.querySelector(".ld-preset-name-input").value);
            const isNew = !!form.closest(".ld-preset-new");
            const replace = form.querySelector(".ld-preset-replace input");
            const replaceText = form.querySelector(".ld-preset-replace-text");
            if (replace) {
                replace.disabled = onNow === 0;
                if (!onNow) replace.checked = false;
                replaceText.textContent = onNow
                    ? `Replace its layers with the ${onNow} on now`
                    : "Replace its layers (turn some on first)";
            }
            form.querySelector(".ld-preset-submit").disabled = !named || (isNew && onNow === 0);
        },

        /** Preset states (rows, rail count, map buttons) and the Save form, from the map. */
        _paintPresets() {
            const box = this._container?.querySelector(".ld-presets");
            if (!box) return;
            const isOn = (k) => this._isLayerOn(k);
            const labelOf = (k) => this._rows.get(k)?.label;

            box.querySelectorAll(".ld-preset:not(.ld-preset-edit)").forEach((item) => {
                const preset = this._presets.find((p) => p.id === item.dataset.id);
                if (!preset) return;
                const { state, on, total } = presetState(preset, isOn);
                const main = item.querySelector(".ld-preset-main");
                main.classList.toggle("active", state === "on");
                main.classList.toggle("ld-preset-partial", state === "partial");
                main.disabled = state === "empty";
                main.setAttribute("aria-pressed", state === "on" ? "true" : "false");
                const sw = main.querySelector(".ld-preset-switch");
                sw.classList.toggle("fa-toggle-on", state === "on");
                sw.classList.toggle("fa-toggle-off", state !== "on");
                main.querySelector(".ld-preset-part").textContent = state === "partial" ? `${on}/${total}` : "";

                const labels = preset.keys.map(labelOf).filter(Boolean);
                const gone = preset.keys.length - labels.length;
                main.querySelector(".ld-preset-layers").textContent = labels.length
                    ? labels.join(", ") + (gone ? ` (+${gone} unavailable)` : "")
                    : "None of its layers are available";
                main.title = state === "empty" ? "None of this preset's layers are available"
                    : state === "on" ? "Turn these layers off" : "Turn these layers on";
            });

            const onNow = this._layersOnNow();
            const info = box.querySelector(".ld-preset-new-info");
            if (info) {
                info.textContent = onNow.length
                    ? `${onNow.length} layer${onNow.length === 1 ? "" : "s"} on: ${onNow.map(labelOf).join(", ")}`
                    : "No layers are on. Turn on the layers you want, then save them here.";
            }
            box.querySelectorAll(".ld-preset-form").forEach((form) => this._paintPresetForm(form));

            this._presetBar?.render(this._presets, (p) => presetState(p, isOn).state, (k) => labelOf(k));
        },

        /** Rail of sections: Basemap, Markers, On the map, Presets, then one per other overlay group. */
        _renderRail(groupNames) {
            const rail = this._container.querySelector(".ld-rail");
            const item = (section, label, icon = "") => `
                <button type="button" class="ld-rail-item" data-section="${section}">
                    ${icon ? `<i class="fas ${icon} fa-fw"></i>` : ""}
                    <span class="ld-rail-label">${label}${section === "__base" ? `<span class="ld-rail-sub"></span>` : ""}</span>
                    <span class="ld-rail-count"></span>
                </button>`;
            const groupItems = (names) => names.map((g) => item(g, g, OVERLAY_GROUP_ICONS[g] || "fa-layer-group")).join("");
            // Markers is a core control, so it sits above the list, under Basemap.
            const pinned = groupNames.filter((g) => g === "Markers");
            const listed = groupNames.filter((g) => g !== "Markers");
            rail.innerHTML = item("__base", "Basemap", "fa-map")
                + groupItems(pinned)
                + item("__on", "On the map", "fa-eye")
                + item("__presets", "Presets", "fa-bookmark")
                + `<div class="ld-rail-sep"></div>`
                + groupItems(listed);
            const fixed = ["__base", "__on", "__presets"];
            const sections = [fixed[0], ...pinned, ...fixed.slice(1), ...listed];
            rail.querySelectorAll(".ld-rail-item").forEach((btn, i) => {
                // dataset holds the unescaped group name; the template only used it for markup
                btn.dataset.section = sections[i];
                btn.addEventListener("click", () => {
                    this._section = btn.dataset.section;
                    localStorage.setItem("layers.section", this._section);
                    this._searchInput.value = "";
                    this._applyView();
                    this._container.querySelector(".ld-pane").scrollTop = 0;
                });
            });
            if (!fixed.includes(this._section) && !groupNames.includes(this._section)) {
                this._section = "__on";
            }
        },

        /** Show the rows for the search query, or else for the selected section. */
        _applyView() {
            const c = this._container;
            const q = this._searchInput.value.toLowerCase().trim();
            const section = this._section;
            const show = (el, visible) => el.style.setProperty("display", visible ? "" : "none", "important");
            let any = false;

            const tiles = c.querySelectorAll(".ld-base-tile");
            let anyTile = false;
            tiles.forEach((tile) => {
                const visible = q ? tile.dataset.label.toLowerCase().includes(q) : section === "__base";
                show(tile, visible);
                anyTile ||= visible;
            });
            show(c.querySelector(".ld-bases"), anyTile);
            any ||= anyTile;

            // Presets: the whole section, or (searching) just the presets whose name matches
            const presets = c.querySelector(".ld-presets");
            let anyPreset = false;
            presets.querySelectorAll(".ld-preset").forEach((item) => {
                const visible = q ? item.dataset.label.toLowerCase().includes(q) : section === "__presets";
                show(item, visible);
                anyPreset ||= visible;
            });
            presets.querySelectorAll(".ld-preset-new, .ld-preset-footer, .ld-preset-none")
                .forEach((el) => show(el, !q));
            show(presets.querySelector(".ld-group-header"), !!q);
            show(presets, q ? anyPreset : section === "__presets");
            any ||= q ? anyPreset : section === "__presets";

            c.querySelectorAll(".ld-grid-cell").forEach((cell) => {
                let anyRow = false;
                cell.querySelectorAll(".ld-overlay-btn").forEach((btn) => {
                    const label = (btn.querySelector("span.me-2")?.textContent || "").trim().toLowerCase();
                    const visible = q ? label.includes(q)
                        : section === "__presets" ? false
                        : section === "__on" ? btn.classList.contains("active")
                            : cell.dataset.group === section;
                    show(btn, visible);
                    anyRow ||= visible;
                });
                // A sub-heading shows while any of its layers do
                cell.querySelectorAll(".ld-subgroup-header").forEach((h) => {
                    const rows = [...cell.querySelectorAll(".ld-overlay-btn")].filter((b) => b.dataset.subgroup === h.dataset.subgroup);
                    show(h, rows.some((b) => b.style.display !== "none"));
                });
                show(cell, anyRow);
                // Group headers label mixed lists; one group's own section has its name as the title
                show(cell.querySelector(".ld-group-header"), !!q || section === "__on");
                any ||= anyRow;
            });

            const title = q ? "Search results"
                : section === "__base" ? "Basemap"
                    : section === "__on" ? "On the map"
                        : section === "__presets" ? "Presets" : section;
            c.querySelector(".ld-pane-title").textContent = title;

            const empty = c.querySelector(".ld-empty");
            empty.textContent = q ? `No layers match "${this._searchInput.value.trim()}".`
                : "No layers are on. Pick a group to turn one on.";
            empty.hidden = any;

            const rail = c.querySelector(".ld-rail");
            const narrow = c.querySelector(".ld-panel").classList.contains("ld-narrow");
            c.querySelectorAll(".ld-rail-item").forEach((btn) => {
                const current = !q && btn.dataset.section === section;
                btn.setAttribute("aria-current", current ? "true" : "false");
                // On a narrow map the rail is a scrolling row: keep the selected chip in view
                if (current && narrow && rail.scrollWidth > rail.clientWidth) {
                    const left = btn.offsetLeft - rail.offsetLeft;
                    if (left < rail.scrollLeft || left + btn.offsetWidth > rail.scrollLeft + rail.clientWidth) {
                        rail.scrollLeft = left - 8;
                    }
                }
            });
            this._updateCounts();
        },

        /** Number of layers on, per group and in total, on the rail. */
        _updateCounts() {
            const c = this._container;
            const counts = new Map();
            let total = 0;
            c.querySelectorAll(".ld-grid-cell").forEach((cell) => {
                const n = cell.querySelectorAll(".ld-overlay-btn.active").length;
                counts.set(cell.dataset.group, n);
                total += n;
            });
            const presetsOn = this._presets
                .filter((p) => presetState(p, (k) => this._isLayerOn(k)).state === "on").length;
            c.querySelectorAll(".ld-rail-item").forEach((btn) => {
                const s = btn.dataset.section;
                const n = s === "__on" ? total : s === "__presets" ? presetsOn : counts.get(s) || 0;
                const el = btn.querySelector(".ld-rail-count");
                if (el) el.textContent = s === "__base" || !n ? "" : String(n);
            });
        },

        /** Mark the current basemap's tile and show its name on the rail. */
        _markBasemap(key) {
            const c = this._container;
            if (!c) return;
            c.querySelectorAll(".ld-base-tile").forEach((tile) => {
                tile.classList.toggle("active", tile.dataset.base === key);
                tile.setAttribute("aria-pressed", tile.dataset.base === key ? "true" : "false");
            });
            const sub = c.querySelector(".ld-rail-sub");
            if (sub) sub.textContent = this._basemapNames.find((b) => b.key === key)?.name || "";
        },


        /** Paint one polling layer's row from its current load status. */
        _paintStatus(key, { badge = true } = {}) {
            const row = this._statusRows?.get(key);
            if (row) {
                const view = layerStatusView(self.mapVM.getLayerStatus(key));
                const pill = row.querySelector(".ld-status");
                const detail = row.querySelector(".ld-status-detail");
                pill.replaceChildren();
                if (view.pill?.cls === "loading") {
                    const spin = document.createElement("span");
                    spin.className = "ld-status-spin";
                    spin.setAttribute("role", "img");
                    spin.setAttribute("aria-label", "Loading");
                    pill.appendChild(spin);
                } else if (view.pill) {
                    const p = document.createElement("span");
                    p.className = `ld-status-pill ld-status-${view.pill.cls}`;
                    p.textContent = view.pill.text;
                    pill.appendChild(p);
                }
                detail.replaceChildren();
                detail.hidden = !view.detail;
                if (view.detail) {
                    detail.className = `ld-status-detail ld-status-detail-${view.detail.cls}`;
                    detail.append(view.detail.text);
                    if (view.retry) {
                        const retry = document.createElement("span");
                        retry.className = "ld-status-retry";
                        retry.textContent = "Retry";
                        detail.append(" ", retry);
                    }
                }
                row.classList.toggle("ld-status-failed", view.pill?.cls === "error");
                row.title = view.title;
            }
            if (badge) this._paintBadge();
        },

        /** Hover title: add how many items are in the current map view. */
        _updateStatusTitle(key) {
            const row = this._statusRows?.get(key);
            if (!row) return;
            const status = self.mapVM.getLayerStatus(key);
            const view = layerStatusView(status);
            const inView = status.count ? self.mapVM.countLayerItemsInView(key) : null;
            row.title = inView === null ? view.title : `${view.title} (${inView} in view)`;
        },

        /** Layers button: corner spinner while any layer loads, red count of failed layers, brief tick when all loaded. */
        _paintBadge() {
            const btn = this._container?.querySelector(".ld-toggle-btn");
            if (!btn) return;
            const ring = btn.querySelector(".ld-load-ring");
            const badge = btn.querySelector(".ld-load-badge");
            const sum = summarizeLayerStatuses(self.mapVM.getAllLayerStatuses());
            // Spinner and badge share the corner; a failure count wins
            ring.hidden = sum.loading === 0 || sum.failed > 0;

            clearTimeout(this._tickTimer);
            badge.className = "ld-load-badge";
            if (sum.failed) {
                badge.hidden = false;
                badge.classList.add("ld-load-badge-failed");
                badge.textContent = String(sum.failed);
                btn.title = `Layers: ${sum.failed} layer${sum.failed === 1 ? "" : "s"} failed to load, open for details`;
            } else if (this._wasLoading && !sum.loading && sum.on) {
                badge.hidden = false;
                badge.classList.add("ld-load-badge-ok");
                badge.textContent = "✓";
                this._tickTimer = setTimeout(() => { badge.hidden = true; }, 1600);
                btn.title = "Layers: all loaded";
            } else {
                badge.hidden = true;
                btn.title = sum.loading ? `Layers: loading ${sum.loading}…` : "Layers";
            }
            this._wasLoading = sum.loading > 0;
        },

        onRemove() { /* nothing to clean up */ },

        _setBasemap(key, map) {
            // Add the new basemap before removing the old one: with no basemap
            // the map has no maxZoom for the marker cluster group to build
            // its zoom levels from.
            const previous = this._currentBase;
            this._currentBase = buildBasemapLayer(key);

            if (this._currentBase) {
                this._currentBase.addTo(map);
            }
            if (previous) {
                map.removeLayer(previous);
            }

            const nextMiniMapLayer = buildBasemapLayer(key);
            if (nextMiniMapLayer) {
                miniMapControl.changeLayer(nextMiniMapLayer);
            }
        }


    });

    // --- Pinned layer preset buttons, grouped under the Layers button in its
    // bar. The drawer owns the presets and calls render() whenever they or
    // their layers change.
    const LayerPresetBar = L.Class.extend({
        initialize(container, onToggle) {
            this._container = container;
            container.hidden = true;
            L.DomEvent.on(container, "click", (ev) => {
                const btn = ev.target.closest(".lp-btn");
                if (!btn) return;
                L.DomEvent.stop(ev);
                onToggle(btn.dataset.id);
            });
        },

        render(presets, stateOf, labelOf) {
            const c = this._container;
            if (!c) return;
            const pinned = presets.filter((p) => p.pinned);
            c.hidden = pinned.length === 0;
            // Rebuild only when the pinned set changes; otherwise just repaint states
            const sig = pinned.map((p) => `${p.id}|${p.icon}|${p.name}`).join("\n");
            if (sig !== this._sig) {
                this._sig = sig;
                c.replaceChildren(...pinned.map((p) => {
                    const b = document.createElement("button");
                    b.type = "button";
                    b.className = "btn btn-light btn-sm shadow-sm lp-btn";
                    b.dataset.id = p.id;
                    b.innerHTML = `<i class="fas ${p.icon} fa-fw"></i><span class="lp-part" hidden></span>`;
                    return b;
                }));
            }
            pinned.forEach((p) => {
                const b = c.querySelector(`.lp-btn[data-id="${CSS.escape(p.id)}"]`);
                const state = stateOf(p);
                b.classList.toggle("active", state === "on");
                b.setAttribute("aria-pressed", state === "on" ? "true" : "false");
                b.querySelector(".lp-part").hidden = state !== "partial";
                b.disabled = state === "empty";
                const layers = p.keys.map(labelOf).filter(Boolean).join(", ");
                const action = state === "empty" ? "none of its layers are available"
                    : state === "on" ? "click to turn off" : "click to turn on";
                b.title = `${p.name} preset: ${layers || "no layers"} (${action})`;
                b.setAttribute("aria-label", `${p.name} layer preset, ${state === "on" ? "on" : state === "partial" ? "partly on" : "off"}`);
            });
        },
    });

    // --- Sidebar collapse button (under Layers drawer)
    const SidebarToggle = L.Control.extend({
        options: { position: "topleft" },

        initialize() {
            this._collapsed = localStorage.getItem("sidebar.collapsed") === "1";
        },

        onAdd(map) {
            const c = L.DomUtil.create("div", "leaflet-control sidebar-toggle leaflet-bar");
            c.innerHTML = `
                <button type="button" class="btn btn-light btn-sm shadow-sm" title="Collapse/expand side drawer">
                    <i class="fas ${this._collapsed ? "fa-angle-double-right" : "fa-angle-double-left"}"></i>
                </button>
            `;

            const btn = c.querySelector(".btn");
            L.DomEvent.on(btn, "click", (ev) => {
                L.DomEvent.stop(ev);

                this._collapsed = !this._collapsed;
                document.body.classList.toggle("sidebar-collapsed", this._collapsed);
                localStorage.setItem("sidebar.collapsed", this._collapsed ? "1" : "0");

                const icon = btn.querySelector("i");
                if (icon) {
                    icon.classList.toggle("fa-angle-double-left", !this._collapsed);
                    icon.classList.toggle("fa-angle-double-right", this._collapsed);
                }

                // Leaflet needs a resize after layout change
                setTimeout(() => map.invalidateSize(true), 0);
            });

            // apply initial state
            if (this._collapsed) document.body.classList.add("sidebar-collapsed");

            L.DomEvent.disableClickPropagation(c);


            this._container = c;
            return c;
        }
    });

    // --- Settings button (visible in map-only mode to open config modal)
    const MapSettingsControl = L.Control.extend({
        options: { position: "topleft" },

        onAdd(_map) {
            const container = L.DomUtil.create("div", "leaflet-control map-settings-control leaflet-bar");
            container.innerHTML = `
                <button type="button" class="btn btn-light btn-sm shadow-sm" title="Open page config"
                    style="width:30px;height:30px;padding:0;display:flex;align-items:center;justify-content:center;">
                    <i class="fas fa-cog"></i>
                </button>
            `;

            const btn = container.querySelector(".btn");
            L.DomEvent.on(btn, "click", (ev) => {
                L.DomEvent.stop(ev);
                const modalEl = document.getElementById('configModal');
                if (modalEl) {
                    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
                    modal.show();
                }
            });

            L.DomEvent.disableClickPropagation(container);
            return container;
        }
    });

    // --- Zoom-to-fit button (sits directly below the zoom control)
    const ZoomToFit = L.Control.extend({
        options: { position: "topleft" },

        onAdd(_map) {
            const container = L.DomUtil.create("div", "leaflet-control leaflet-bar zoom-to-fit");
            container.innerHTML = `
                <a role="button" title="Zoom to fit all features" href="#"
                   style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;font-size:14px;cursor:pointer;">
                    <i class="fas fa-expand"></i>
                </a>
            `;

            const link = container.querySelector("a");
            L.DomEvent.on(link, "click", (ev) => {
                L.DomEvent.stop(ev);

                const fg = L.featureGroup();

                // Collect asset markers
                if (self.mapVM.assetLayer && _map.hasLayer(self.mapVM.assetLayer)) {
                    self.mapVM.assetLayer.eachLayer(l => fg.addLayer(l));
                }

                // Collect job markers (clustered or unclustered)
                if (self.mapVM.jobClusterGroup && _map.hasLayer(self.mapVM.jobClusterGroup)) {
                    self.mapVM.jobClusterGroup.eachLayer(l => fg.addLayer(l));
                } else if (self.mapVM.unclusteredJobLayer && _map.hasLayer(self.mapVM.unclusteredJobLayer)) {
                    self.mapVM.unclusteredJobLayer.eachLayer(l => fg.addLayer(l));
                }

                const bounds = fg.getLayers().length > 0 ? fg.getBounds() : null;

                if (bounds && bounds.isValid()) {
                    _map.fitBounds(bounds.pad(0.12), { maxZoom: 15 });
                }
            });

            L.DomEvent.disableClickPropagation(container);
            return container;
        }
    });

    const zoomToFit = new ZoomToFit();
    zoomToFit.addTo(map);

    const sidebarToggle = new SidebarToggle();
    sidebarToggle.addTo(map);

    const mapSettingsControl = new MapSettingsControl();
    mapSettingsControl.addTo(map);

    const layersDrawer = new LayersDrawer();
    layersDrawer.addTo(map);
    self.mapVM.layersDrawer = layersDrawer;

    setTimeout(() => {
        // force ordering: zoom → hide → layers → measure → geosearch
        const corner = map._controlCorners.topleft;
        const zoom = corner.querySelector('.leaflet-control-zoom');
        const layers = corner.querySelector('.layers-drawer');
        const measure = document.getElementById('polyline-measure-control');
        const measureCtl = measure ? measure.closest('.leaflet-control') : null;
        const geosearch = corner.querySelector('.leaflet-control-geosearch');
        const hide = corner.querySelector('.sidebar-toggle');

        const fit = corner.querySelector('.zoom-to-fit');

        // Insert in reverse order after zoom so the last insert ends up first
        const order = [geosearch, measureCtl, layers, hide, fit];
        if (zoom) {
            order.forEach(el => {
                if (el && el.parentElement === corner) {
                    zoom.parentElement.insertBefore(el, zoom.nextSibling);
                }
            });
        }
    }, 100);



    // hqRef: { code, name } -- searched by unit code, or by name when there is no code.
    self.fetchHQDetails = async function (hqRef) {
        const t = await getToken(); // Wait for the token to be ready

        return new Promise((resolve, reject) => {
            fetchHqDetailsSummary(hqRef, apiHost, t, (hqDetails) => {
                if (hqDetails) {
                    resolve(hqDetails); // Resolve the promise with the resultte
                } else {
                    console.warn("No HQ details found for:", hqRef);
                    reject(new Error("No HQ details found"));
                }
            });
        });
    };

    (function installPopupHideHotkey() {
        let active = false;

        function isTypingTarget(e) {
            const t = e.target;
            return t &&
                (t.tagName === 'INPUT' ||
                    t.tagName === 'TEXTAREA' ||
                    t.isContentEditable);
        }

        document.addEventListener('keydown', (e) => {
            if (e.code !== 'Space') return;
            if (e.repeat) return;
            if (isTypingTarget(e)) return;

            e.preventDefault(); // stop page scroll
            if (active) return;
            active = true;

            document.body.classList.add('map-popups-hidden');
        }, { passive: false });

        document.addEventListener('keyup', (e) => {
            if (e.code !== 'Space') return;
            active = false;

            document.body.classList.remove('map-popups-hidden');
        });
    })();

}

window.addEventListener('resize', () => map.invalidateSize());







document.addEventListener('DOMContentLoaded', function () {


    // Ensure only one job status dropdown is open at a time
    document.addEventListener('show.bs.dropdown', (e) => {
        const btn = e.target;
        if (!btn.classList.contains('jobstatus-dropdown-btn')) return;

        document.querySelectorAll('.jobstatus-dropdown-btn[aria-expanded="true"]').forEach((other) => {
            if (other === btn) return;
            const inst = bootstrap.Dropdown.getInstance(other) || bootstrap.Dropdown.getOrCreateInstance(other);
            inst.hide();
        });
    });

    // The team status dropdown swaps its short status list for a taller
    // details/reason form once you pick an option. Popper places the menu
    // when it opens and never learns that it later grew, so a menu that
    // opened downward low on the screen used to spill off the bottom until
    // the next open. Re-run Popper after the first paint (initial placement
    // is occasionally computed before the menu is at full size) and again
    // whenever the menu resizes, keeping it inside the viewport.
    document.addEventListener('shown.bs.dropdown', (e) => {
        const toggle = e.target;
        if (!toggle.classList || !toggle.classList.contains('team-status-button')) return;

        const instance = bootstrap.Dropdown.getInstance(toggle);
        const menu = instance?._menu;
        if (!menu || !menu.classList.contains('tasking-dropdown-menu')) return;

        let pending = false;
        const ro = new ResizeObserver(() => {
            if (pending) return;
            pending = true;
            requestAnimationFrame(() => {
                pending = false;
                // closeStatusDropdown() just strips the .show class without a
                // Bootstrap hide event, so bail out once the menu is detached.
                if (!menu.isConnected || !toggle.isConnected) {
                    ro.disconnect();
                    return;
                }
                try { instance.update(); } catch (_) { /* popper already torn down */ }
            });
        });
        ro.observe(menu);
        toggle.addEventListener('hidden.bs.dropdown', () => ro.disconnect(), { once: true });
    });

    // Lift the fixed-position menus to <body> while open: iPadOS clips them to
    // the scrolling lists despite position:fixed (see utils/dropdownPortal.js).
    installDropdownPortal(bootstrap);

    //get tokens
    BeaconToken.fetchBeaconTokenAndKeepReturningValidTokens(
        apiHost,
        params.source,
        function ({ token: rToken, tokenexp: rExp }) {
            console.log("Fetched Beacon token," + rToken);
            setToken(rToken, rExp);
            myViewModel?.tokenLoading(false);
            myViewModel?.recheckPausedLogin();
            myViewModel?.recheckRejectedLogin();
        }
    );


    require(["knockout", "knockout-secure-binding"], function (komod, ksb) {
        ko = komod;

        // Show all options, more restricted setup than the Knockout regular binding.
        var options = {
            attribute: "data-bind",      // ignore legacy data-bind values
            globals: window,
            bindings: ko.bindingHandlers, // still use default binding handlers
            noVirtualElements: false
        };

        // Install all custom bindings
        installSlideVisibleBinding();
        installStatusFilterBindings();
        installRowVisibilityBindings();
        installDragDropRowBindings();
        noBubbleFromDisabledButtonsBindings();
        installSortableArrayBindings();
        installFlashOnChangeBinding();
        installRowTransitionBindings();
        registerAcronymTextBinding();

        ko.bindingProvider.instance = new ksb(options);
        window.ko = ko;
        ko.options.deferUpdates = true;
        myViewModel = new VM();

        // Connection status, surfaced in the UI as a persistent banner (see
        // tasking.html) -- SignalR is how the whole page gets live data, so
        // any state other than 'connected' needs to be very obvious rather
        // than fail silently.
        myViewModel.signalrStatus = ko.observable(getConnectionStatus());
        connectionStatus.subscribe((status) => myViewModel.signalrStatus(status));
        connectionRecovered.subscribe(createCatchUpScheduler(() => myViewModel.catchUpAfterReconnect()));
        // True once we've actually kicked off a connection attempt (i.e. the
        // config modal has been closed at least once with live updates on).
        // Before that the connection isn't *meant* to be up yet, so a
        // 'disconnected' status is expected, not a problem.
        myViewModel.signalrConnectionAttempted = ko.observable(false);
        // The Test and Dev Beacon live update hosts are optional host
        // permissions (manifest), so they need an Allow click before the
        // first connection. reconcileSignalRToConfig sets this.
        myViewModel.signalrNeedsPermission = ko.observable(false);
        // Deliberately disabled -- or not started yet -- isn't "disconnected":
        // only show the banner when the feature is meant to be running but isn't.
        myViewModel.signalrDisconnected = ko.pureComputed(() =>
            myViewModel.config.signalrEnabled()
            && (myViewModel.signalrNeedsPermission()
                || (myViewModel.signalrConnectionAttempted() && myViewModel.signalrStatus() !== 'connected'))
        );
        myViewModel.signalrStatusText = ko.pureComputed(() => {
            if (myViewModel.signalrNeedsPermission()) return 'Live updates on this Beacon need your permission';
            switch (myViewModel.signalrStatus()) {
                case 'connecting': return 'Connecting to live updates…';
                case 'reconnecting': return 'Live updates disconnected — reconnecting…';
                case 'disconnected': return 'Live updates disconnected — data may be out of date';
                default: return '';
            }
        });

        // Flash the existing per-pane reload buttons (fetchAllTeamData/
        // fetchAllJobsData's fa-sync icon, already wired to flashOnChange
        // elsewhere in the app) on a relevant SignalR push, rather than
        // adding a new indicator -- a team-related push flashes the Teams
        // toolbar's reload button, a job-related one flashes the Jobs
        // toolbar's, mirroring exactly what a manual click there would
        // refresh. taskingUpdated/taskingCreated touch both since a tasking
        // links a job and a team.
        const TEAM_PUSH_EVENTS = new Set(['teamCreated', 'teamUpdated', 'taskingUpdated', 'taskingCreated']);
        const JOB_PUSH_EVENTS = new Set([
            'jobCreated', 'jobUpdated', 'jobRejected', 'opsLogUpdated', 'taskingUpdated', 'taskingCreated',
            'NotificationAcknowledged', 'IUMReceived', 'UrgentIUMReceived', 'rsuReceived', 'iuaReceived', 'isuReceived',
        ]);
        myViewModel.teamsLivePulse = ko.observable(0);
        myViewModel.jobsLivePulse = ko.observable(0);
        messageReceived.subscribe((eventName) => {
            if (TEAM_PUSH_EVENTS.has(eventName)) myViewModel.teamsLivePulse(myViewModel.teamsLivePulse() + 1);
            if (JOB_PUSH_EVENTS.has(eventName)) myViewModel.jobsLivePulse(myViewModel.jobsLivePulse() + 1);
        });

        // Wire pushed SignalR events into the live view model. Polling stays
        // running in parallel as a safety net -- if a payload shape guess is
        // wrong or an event is missed, the next poll cycle self-heals it.
        // jobCreated/jobUpdated aren't scoped by our HQ/status/sector/type/date
        // filters the way polling's own query is, so a push can arrive for a
        // job REST would never have fetched. Admit it, then evict it again if
        // it's genuinely new and doesn't pass the same filter polling applies
        // server-side -- but never evict a job we already had tracked, since
        // an in-scope job simply changing to an out-of-filter state should
        // stay tracked and just flip isFilteredIn (handled reactively).
        // See utils/pushNotificationMapping.js for mapJobNotificationToJobJson
        // and withJobReceivedFallback.

        // holdUntilFetched: the caller is about to refreshData() it, so keep a
        // newly admitted job out of the filtered set (list, map, alerts) until
        // that GET fills in the type/sector the filters couldn't check yet.
        const admitJobIfInFilter = (notification, { holdUntilFetched = false } = {}) => {
            const jobJson = mapJobNotificationToJobJson(notification);
            const alreadyTracked = myViewModel.jobsById.has(jobJson.Id);
            withJobReceivedFallback(jobJson, notification, alreadyTracked);
            const job = myViewModel.getOrCreateJob(jobJson);
            if (!alreadyTracked && !myViewModel.jobMatchesConfigFilters(job)) {
                myViewModel.jobsById.delete(job.id());
                myViewModel.jobs.remove(job);
                return null; // evicted -- out of filter, not tracked
            }
            if (!alreadyTracked && holdUntilFetched) job.awaitingFullData(true);
            return job;
        };

        // jobCreated is the one case where a full fetch is worth it: the
        // notification carries enough (status/priority/entity) to check it
        // against the current filters without hitting the network, but not
        // enough to populate a real job (no Address/Sector/Tags/Categories).
        // So admit-or-evict using just those fields first -- same as
        // admitJobIfInFilter -- and only pay for a REST round-trip when it's
        // both genuinely new AND actually in scope.
        const admitJobCreatedIfInFilter = (notification) => {
            const jobJson = mapJobNotificationToJobJson(notification);
            const alreadyTracked = myViewModel.jobsById.has(jobJson.Id);
            withJobReceivedFallback(jobJson, notification, alreadyTracked);
            const job = myViewModel.getOrCreateJob(jobJson);
            if (alreadyTracked) return; // duplicate/late delivery, already handled elsewhere

            if (!myViewModel.jobMatchesConfigFilters(job)) {
                myViewModel.jobsById.delete(job.id());
                myViewModel.jobs.remove(job);
                return;
            }

            // force: true -- a brand-new job's cooldown starts at 0 so this
            // would pass unforced anyway, but forcing makes the intent
            // explicit: this fetch must happen to backfill what this
            // notification-derived job is missing (Address/Sector/Tags/...).
            // Held out of the list/map/alerts until it lands -- see
            // Job.awaitingFullData.
            job.awaitingFullData(true);
            job.refreshData({ force: true });
        };

        getSubject('jobCreated').subscribe(admitJobCreatedIfInFilter);

        // jobUpdated's notification payload is a fixed field set (status/
        // priority/entity/identifier) regardless of what actually changed --
        // it doesn't say whether the real change was e.g. the address or
        // sector, which aren't in it at all. The merge above still applies
        // immediately (fast status/priority display, and it's what the
        // filter check needs), but pull a full copy too so nothing outside
        // that fixed set goes silently stale. force: true -- same rule as
        // every other push-triggered refresh: SignalR telling us this
        // specific job changed is authoritative, not a generic maybe-stale
        // trigger, so it shouldn't get swallowed by the cooldown that
        // exists to dedupe redundant timer/click refreshes.
        getSubject('jobUpdated').subscribe((notification) => {
            const job = admitJobIfInFilter(notification, { holdUntilFetched: true });
            job?.refreshData({ force: true });
        });

        getSubject('jobRejected').subscribe(admitJobIfInFilter);
        // Same reasoning as admitJobIfInFilter -- team search is also
        // HQ/status/sector/date filtered server-side by polling, so a pushed
        // team could be out of scope. Only evict on first admission, never
        // once a team's already tracked.
        const admitTeamIfInFilter = (message) => {
            const alreadyTracked = myViewModel.teamsById.has(message.Id);
            const team = myViewModel.getOrCreateTeam(message);
            if (!team) return;
            if (!alreadyTracked && !myViewModel.teamMatchesConfigFilters(team)) {
                myViewModel.teamsById.delete(team.id());
                myViewModel.teams.remove(team);
                unlinkTeam(team);
            }
        };
        getSubject('teamCreated').subscribe(admitTeamIfInFilter);
        getSubject('teamUpdated').subscribe(admitTeamIfInFilter);
        // See signalr/taskingPush.js.
        const upsertTaskingFromPush = (message) => handleTaskingPush(myViewModel, message);

        getSubject('taskingUpdated').subscribe(upsertTaskingFromPush);
        // Beacon registers created/updated pairs for jobs and teams, but only
        // taskingUpdated showed up in the handlers we've seen so far -- if
        // there's a symmetric taskingCreated we're not aware of yet, this
        // catches it too rather than silently missing new taskings. Harmless
        // no-op if that name doesn't exist.
        getSubject('taskingCreated').subscribe(upsertTaskingFromPush);

        // Refresh the job timeline modal's ops log lane if it's open and
        // showing the job this entry belongs to. jobTimelineVM.job() holds
        // whatever job the modal was last opened for, which lingers after
        // close, so also check the modal is actually visible right now
        // before treating it as "open for that incident".
        getSubject('opsLogUpdated').subscribe((message) => {
            const timelineVm = myViewModel.jobTimelineVM;
            const openJob = timelineVm?.job();
            const modalVisible = document.getElementById('jobTimelineModal')?.classList.contains('show');
            if (openJob && modalVisible && openJob.id() === message.JobId) {
                timelineVm.refreshCurrentJob({ silent: true });
            }

            // An ops log entry being added, edited or resolved is the only
            // thing that changes a job's unresolved action-required tags, and
            // nothing in the jobUpdated payload reflects it -- so this push is
            // the sole live signal for the action-required badges/alerts on
            // the job card, marker and popup. Re-pull the unresolved actions
            // log for the affected job whenever it's tracked locally,
            // regardless of expanded state (the fetch is cheap and the badges
            // show while collapsed).
            const job = myViewModel.jobsById.get(message.JobId);
            if (job) myViewModel.fetchUnresolvedActionsLog(job);
        });

        // ICEMS unaccepted-notifications refresh: refreshUnacceptedNotifications
        // itself already no-ops for non-ICEMS jobs (guards on
        // icemsIncidentIdentifier), and a full refetch correctly reflects
        // either a new IUM arriving or an existing one being acknowledged
        // (by us or someone else) without needing to distinguish which.
        const refreshUnacceptedNotificationsFromPush = (message) => {
            myViewModel.jobsById.get(message.JobId)?.refreshUnacceptedNotifications();
        };
        getSubject('NotificationAcknowledged').subscribe(refreshUnacceptedNotificationsFromPush);
        getSubject('IUMReceived').subscribe(refreshUnacceptedNotificationsFromPush);
        getSubject('UrgentIUMReceived').subscribe(refreshUnacceptedNotificationsFromPush);

        // ICEMS agency data: no periodic poll at all now, so apply every
        // push regardless of expanded state -- otherwise a collapsed job's
        // data goes stale and never catches up until its next expand.
        // refreshIcemsIncident() itself already no-ops for non-ICEMS jobs.
        // force: true -- an authoritative push shouldn't get swallowed by
        // the same cooldown that gates the expand-triggered call.
        const refreshIcemsIncidentFromPush = (message) => {
            myViewModel.jobsById.get(message.JobId)?.refreshIcemsIncident({ force: true });
        };
        getSubject('rsuReceived').subscribe(refreshIcemsIncidentFromPush);
        getSubject('iuaReceived').subscribe(refreshIcemsIncidentFromPush);
        getSubject('isuReceived').subscribe(refreshIcemsIncidentFromPush);

        // The SignalR connection is gated on the config modal: it starts only
        // whenever the config modal closes -- never before. The modal opens
        // on load (and on every later Config open) with the filters and the
        // Live Updates toggle still editable; reconciling only on close means
        // we negotiate against committed settings, and flipping the toggle
        // back and forth mid-edit costs nothing until you close the window.
        // By the time this runs, every subject subscription above is
        // registered (so nothing pushed at connect time is silently dropped
        // -- Subject has no replay) and myViewModel/config exist.
        const reconcileSignalRToConfig = async () => {
            if (!myViewModel.config.signalrEnabled()) {
                myViewModel.signalrConnectionAttempted(false);
                stopBeaconSignalRConnection();
                return;
            }
            const negotiateUrl = params.signalr;
            if (!negotiateUrl) {
                console.warn('[SignalR] no signalr param on the page URL -- skipping connection');
                return;
            }
            if (await needsHostPermission(negotiateUrl)) {
                myViewModel.signalrNeedsPermission(true);
                return;
            }
            myViewModel.signalrNeedsPermission(false);
            await getToken();
            if (!myViewModel.config.signalrEnabled()) return; // toggled off meanwhile
            if (tabDormancy.isDormant()) return; // went dormant while waiting for the token
            // Closure over the module-level `token` var (kept current by
            // setToken() on every renewal), so each reconnect/negotiate
            // re-authenticates with whatever token is live at that moment.
            // startBeaconSignalRConnection no-ops if already connected.
            myViewModel.signalrConnectionAttempted(true);
            window.__beaconSignalRConnection = startBeaconSignalRConnection(negotiateUrl, () => token);
        };
        // The banner's Allow button. No await before the request, or Chrome
        // drops the click's user gesture and refuses.
        myViewModel.allowLiveUpdatesHost = () => {
            requestHostPermission(params.signalr).then((granted) => {
                if (granted) reconcileSignalRToConfig();
            });
        };

        ko.applyBindings(myViewModel);

        // Refresh the sector list whenever a per-incident "Assigned Sector"
        // dropdown opens. Delegated on document so it covers every job card
        // without a per-element binding. Bootstrap 5 fires show.bs.dropdown
        // on the toggle *button*, which bubbles to document — walk up to the
        // enclosing .dropdown and check it's a sector one.
        document.addEventListener('show.bs.dropdown', function (e) {
            const scope = e.target && e.target.closest && e.target.closest('.dropdown');
            if (scope && scope.querySelector('.sectorDropdown')) {
                myViewModel.refreshSectorsForDropdown();
            }
        });

        // The simulated-exercise banner (SimulatedExerciseVM.notice, markup next
        // to #map) goes first in the map's top-right corner, above the map
        // alerts. It stays up until it's closed, so it mustn't cover the
        // registers' toolbars the way a top-of-page alert would.
        const simexNoticeEl = document.getElementById('simexNotice');
        if (simexNoticeEl) {
            const simexNoticeControl = L.control({ position: 'topright' });
            simexNoticeControl.onAdd = () => {
                L.DomEvent.disableClickPropagation(simexNoticeEl);
                L.DomEvent.disableScrollPropagation(simexNoticeEl);
                return simexNoticeEl;
            };
            simexNoticeControl.addTo(map);
            const corner = simexNoticeEl.parentNode;
            corner.insertBefore(simexNoticeEl, corner.firstChild);
        }

        // Alerts overlay
        installAlerts(map, myViewModel);


        //show config modal on load
        const configModalEl = document.getElementById('configModal');
        // Start/stop the SignalR connection to match the Live Updates toggle
        // every time the config modal closes -- see reconcileSignalRToConfig
        // above. Fires on the initial on-load modal too, so nothing connects
        // until the user dismisses it.
        configModalEl.addEventListener('hidden.bs.modal', reconcileSignalRToConfig);
        const configModal = bootstrap.Modal.getOrCreateInstance(configModalEl);
        // Esc mustn't get past a headquarters Production Beacon still needs.
        // Close and the X are stopped by saveAndCloseAndLoad; hide.bs.modal
        // can't be used, as Restore Defaults has to hide it too.
        ko.computed(() => { configModal._config.keyboard = !myViewModel.config.hqFilterMissing(); });
        configModal.show();

        // reveal the page now that bindings are applied and the modal is open,
        // so we don't flash unbound placeholder content beforehand
        document.body.style.opacity = '1';

        installModalHotkeys({
            modalEl: configModalEl,
            onSave: () => myViewModel.config.saveAndCloseAndLoad(),
            onClose: () => myViewModel.config.saveAndCloseAndLoad(),
            allowInInputs: true // text-heavy modal
        });

        // Compact NSW map in the config modal: shades every HQ that's in the
        // "Only Show Incidents From" filter.
        initHqCoverageMap({
            config: myViewModel.config,
            getToken,
            apiHost,
            userId: params.userId,
        });

        document.addEventListener("keydown", (e) => {
            // Opens Spotlight Search on the configured hotkey (Cmd/Ctrl+K
            // by default, or a custom combo from the Appearance config tab).
            if (myViewModel.config.spotlightHotkeyCapturing()) return;
            if (!matchesHotkeyEvent(myViewModel.config.spotlightHotkey(), e)) return;

            // don't stack if already open
            const open = document.getElementById("SpotlightSearchModal")?.classList.contains("show");
            if (open) return;

            e.preventDefault();
            myViewModel._openSpotlight();
        }, { capture: true });


        //large amount of bs to fix this chrome aria hidden warning that wont go away
        const configTrigger = () => document.querySelector('[data-bs-target="#configModal"]');

        // a guaranteed focusable sink outside the modal
        let focusSink = document.getElementById('focusSink');
        if (!focusSink) {
            focusSink = document.createElement('div');
            focusSink.id = 'focusSink';
            focusSink.tabIndex = -1;
            focusSink.style.position = 'fixed';
            focusSink.style.left = '-9999px';
            focusSink.style.top = '0';
            document.body.appendChild(focusSink);
        }

        // BEFORE Bootstrap applies aria-hidden
        configModalEl.addEventListener('hide.bs.modal', () => {
            const inst = bootstrap.Modal.getInstance(configModalEl) || bootstrap.Modal.getOrCreateInstance(configModalEl);

            // stop Bootstrap from forcing focus back into the modal (private API but works)
            inst?._focustrap?.deactivate?.();

            // get focus out of modal immediately
            document.activeElement?.blur?.();
            (configTrigger() || focusSink).focus();
        });

        // AFTER hidden, restore focus to the real trigger (optional)
        configModalEl.addEventListener('hidden.bs.modal', () => {
            configTrigger()?.focus();
        });

    })

    // Toggle submenu on click
    document.querySelectorAll('.dropdown-submenu > a').forEach(function (element) {
        element.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const submenu = this.nextElementSibling;
            if (!submenu) return;

            // Close any open sibling submenus
            const parentMenu = this.closest('.dropdown-menu');
            parentMenu.querySelectorAll('.dropdown-menu.show').forEach(function (openMenu) {
                if (openMenu !== submenu) {
                    openMenu.classList.remove('show');
                }
            });

            submenu.classList.toggle('show');
        });
    });

    // When the main dropdown closes, close all submenus
    document.querySelectorAll('.dropdown').forEach(function (dd) {
        dd.addEventListener('hidden.bs.dropdown', function () {
            this.querySelectorAll('.dropdown-menu.show').forEach(function (submenu) {
                submenu.classList.remove('show');
            });
        });
    });

})



// See utils/urlParams.js for parseSearchParams.
function getSearchParameters() {
    var prmstr = window.location.search.substr(1);
    return prmstr != null && prmstr != "" ? parseSearchParams(prmstr) : {};
}
