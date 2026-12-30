---
title: Situation Map
nav_order: 4
---

# Situation Map

The Situation Map is on the right of the screen (by default, see [Layout](configuration.md#layout)). It displays all filtered incidents and matched teams, giving you a visual picture to support tasking and decision making.

![The Situation Map with incidents, teams on their way to incidents, alerts, the map controls, minimap and legend](images/situation-map.jpg)

Map layers (incidents, assets, routes and each overlay) are stacked in order, with higher layers drawn over lower ones. By default incident photos and incident markers are drawn on top and weather imagery at the bottom. You can change the order, and make any layer see-through, on the [Map layers](configuration.md#map-layers) tab of the Configuration screen.

## Map Control

### Zoom

Use the **+** and **−** buttons in the top left, or the mouse wheel.

### Panning

Click and hold the left or middle mouse button and drag.

### Minimap

The minimap in the bottom right shows the current view in context of the wider area, and can be dragged to move the map. The orange box marks what the main map is showing; while you drag the minimap, a grey box marks where the view was before you started. Hide or expand it with the arrow in its bottom right corner.

### Hiding All Popups

Hold <kbd>Space</kbd> to temporarily hide all popups; release to bring them back.

### Moving a Popup

If a popup covers part of the map you need to see, drag it out of the way. With a mouse, drag any blank part of the popup (the pointer turns into a hand); dragging across text still selects it so you can copy it. You can also drag the grip (six dots) under the cross in the top right, which is the way to move a popup on a touch screen. A moved popup stays where you put it next to its marker as you pan and zoom, and a dashed line joins it to the marker. Close the popup, or click its marker again, and next time it opens in the normal place.

![A popup moved aside by its grip, with a dashed line back to its marker](images/popup-moved.png)

### Measuring Tool

Measure distances between multiple points. Several separate measurements can be on the map at once.

1. Click the ruler icon on the left of the map.
2. Click two or more points. The distance between each pair of markers is shown in green, and the total in blue.

- <kbd>Shift</kbd> + click a marker to delete it.
- Press <kbd>Esc</kbd> to start a new set of markers.
- Click the ruler icon again, or press <kbd>Esc</kbd> twice, to turn the tool off.
- The **X** icon under the ruler clears all measurements.

## Layers

Layers control what is shown on the map. Open the Layers menu with the layer button <img class="icon" src="images/icon-layers.png" alt="Layers" height="20"> in the top left of the map.

The menu has a list of sections down the left: **Basemap**, **Markers** (see [Overlay Notes](#overlay-notes)), **On the map** (every layer that's turned on), **Presets** (see [Layer Presets](#layer-presets)), then the other groups of overlays in alphabetical order. Click a section to show its layers. Larger sections are split under sub-headings; **Markers** has **Incidents** and **Teams and Assets**. A number beside a group shows how many of its layers are on. The menu fits itself to the map and stops above the Legend. On a narrow map the sections become a row of buttons along the top.

### Basemap

The basemap is the underlying street or imagery map. The default is **Esri Topographic**; basemaps are available from Esri, Spatial NSW and SIX Maps, covering both street and satellite imagery.

How far you can zoom in depends on the basemap. The Esri basemaps go down to street level, and the Spatial NSW and SIX Maps basemaps one level further. Esri Dark has less detail, so at the closest zoom levels it shows its most detailed map enlarged, which looks blurry.

To change basemap, open the **Layers** menu, click **Basemap** at the top of the list and click a basemap's picture. The section shows the current basemap's name under **Basemap**.

![Basemap selector](images/basemap.png)

### Overlays

Overlays sit on top of the basemap to add information. Pick a group in the Layers menu and toggle its overlays on and off, or use the search bar at the top to find a layer in any group (or a basemap). Click **On the map** to see everything that's on and turn layers off. A layer you turn off stays in that list until you pick another section, so you can turn it back on. The <img class="icon" src="images/icon-layer-order.png" alt="Layer order and transparency" height="20"> button next to the search bar opens the [Map layers](configuration.md#map-layers) settings, where you can move an overlay above or below other layers or make it see-through. Anything typed in the search bar is carried across.

![Overlay layers](images/overlays.png)

#### Overlay Loading Status

When you turn an overlay on, its row in the Layers menu shows how it's going:

- A **spinner** while it loads.
- A **green number** once it has loaded: how many items it put on the map. Overlays that are pictures, such as radar and satellite, show a tick instead. Hover over the row to see how many items are in your current view and when the overlay last updated.
- A **grey 0** and *Nothing to show right now* when the overlay loaded but has nothing to show, such as HazardWatch with no active warnings.
- **failed** and a red row when it couldn't load, with the reason. Click **Retry** to try again.
- **stale** when a later refresh failed. The overlay keeps showing what it last loaded, and the row says what time that was.
- An **amber** number or count of map tiles when only part of it loaded, for example when some radar tiles failed.

The Layers button <img class="icon" src="images/icon-layers.png" alt="Layers" height="20"> shows a small spinner while any overlay is loading, a green tick when they've all loaded, and a red number if any have failed or gone stale, so you can tell without opening the menu.

![Overlay loading status in the Layers menu: counts for loaded overlays, a failed overlay with Retry, and the red failed count on the Layers button](images/overlay-status.png)

#### Clickable Overlay Markers

Some overlays drop their own markers on the map. Click one to open a popup with more detail.

![Overlay markers on the map: an SES unit HQ, a council report, an RFS fire, a traffic incident, a HazardWatch warning and a traffic camera](images/overlay-markers.png)

| Overlay | Marker | Click it to see |
| --- | --- | --- |
| **Transport NSW Incidents** | Live Traffic icon for the type of incident (crash, hazard, breakdown, traffic lights out, changed conditions, flooding, fire, bad weather, snow and ice) | What happened, where, traffic advice (with the speed limit when it's reduced), when it started and ends, who is attending and who reported it. Council reports are titled *Council Report* and show the council's name and contact details. Details the report doesn't include are left out |
| **Aircraft** | A small lime plane or helicopter outlined in black, with its registration beside it. While it's moving, it's turned the way it's heading, with a line out the front that gets longer the faster it goes. Grey when its position is more than 30 minutes old, red for a distress signal | The aircraft's name, type, registration, altitude (metres) and speed (km/h) as reported by its tracker, when its position was last reported, and its last event (such as take-off, landing or engine off) and when |
| **Transport NSW Cameras** | Camera icon | What the camera faces and its latest image (click the image to enlarge it) |
| **HazardWatch Active Warnings** | Warning icon in the middle of each warning area | The full published warning. Clicking anywhere in the area also works |
| **RFS Fires Near Me** | Warning triangle with a flame, coloured for the fire's alert level: yellow (Advice), orange (Watch and Act) or red (Emergency Warning). Incidents with no alert level get a white diamond with a blue flame. Where the RFS has mapped the fire, its area is shaded grey with an outline in the same colour | The alert level, location, council area, status, type, size, responsible agency and when it was last updated, with a link to the major fire update when there is one |
| **SES Units** | SES logo at each unit headquarters | The unit's status (Monitoring, Not Monitoring or Unavailable), its active teams and incidents, SRB accreditations and contacts |
| **EPA Contamination Sites** | Red dot | Site name, address, activity type and management class |
| **NSW Declared Dams** | Blue dot | Dam name, place, owner and declared status |
| **Power Outages (Unplanned)** and **(Planned, next 48 hrs)** | Warning triangle with a lightning bolt: yellow with a red border (unplanned) or white with a blue border (planned). Where the company maps the outage area, it's shaded in the border colour | The power company, customers affected, status, cause, suburbs (and streets for Ausgrid), when it started or starts, the estimated restore time and the company's faults number |
| **Council Flood Cameras** (Tweed, Clarence Valley, Bellingen, Coffs Harbour, Lismore, Byron) | A blue camera drawn from above, turned the way it looks, with a cone showing its view about 150 m out (drawn to scale, so it only appears once you zoom in to suburb level). A camera whose direction isn't known yet is upright with no cone. A dashed outline means the council doesn't publish where the camera is, so its position is approximate | The camera's latest image and when it was taken, with a warning if it's more than 45 minutes old. Links to the camera's time lapse, its river gauge or the council's live video, where there is one |
| **Parramatta Flood Impacts (forecast next ~12 hrs)** | A round icon for the type of asset (road or crossing, houses, healthcare, landmark, levee, bushland): large and red if it's forecast to flood, small and white if not | The asset, whether the council's flood model forecasts it flooded in its current run, and the run's times |

**Transport NSW Incidents** shows both incidents managed by Transport NSW and road closures and hazards reported by local councils. Council reports are often regional road closures, such as flooded causeways, that don't appear as Transport NSW incidents. Council roadworks are left out. Where Transport NSW maps the affected stretch of road or area, it's drawn as a coloured line or shaded area, coloured as on Live Traffic NSW: blue for flooding and weather, dark red for fire and heavy impact, orange for moderate and grey for low impact. Click a line or area for the same details.

![Popup from clicking a traffic incident marker](images/overlay-marker-popup.png)

**WaterNSW Special & Controlled Areas** also opens a popup when you click inside an area, with the area's name and class. So do the Council Systems areas (see [Overlay Notes](#overlay-notes)): the Parramatta flood warning areas, the flood hazard shading and the rainfall catchments. Other overlays, such as boundaries, radar, BOM warnings and BOM observations, are pictures only and don't respond to clicks.

Overlay markers are drawn under incidents by default. If one is hidden behind an incident, move it up on the [Map layers](configuration.md#map-layers) tab of the Configuration screen.

#### Overlay Notes

Most layers are described by their name. Those that need more explanation:

**Markers**

- **Incidents**: shows or hides every incident marker, along with their [status indicators](#incident-status-on-markers). Focusing an incident from an [alert](interface.md#alerts), the Incident Register or [Spotlight](spotlight.md) turns the layer back on.
- **Incident Photos**: each incident shown in LAD that has photos gets a small framed print of its first photo just above its marker, with the rest of its photos stacked behind it and a count. Hover over it to fan the photos out and see the incident, its address and how many photos it has. Click it to open the incident's [photo viewer](incident-register.md#incident-photos). Where incidents are grouped into a cluster, the cluster gets one print instead, stacking a photo from up to three of its incidents with the cluster's total number of photos. Click it to zoom in on the cluster. Photos are only looked up for incidents in or near the part of the map you're looking at. The prints are drawn over the incident markers.

  ![An incident's photo print on the map, hovered so its three photos fan out, with the incident, its address and photo count above](images/map-incident-photos.png)

- **Aircraft**: tracked firefighting and emergency planes and helicopters from Beacon, in and around NSW, updated every minute. While an aircraft is moving, it turns the way it's heading, with a line out the front that gets longer the faster it goes. Its registration is shown beside it. Parked aircraft stay on the map at their last position, greyed out once their last position is more than 30 minutes old. An aircraft sending a distress signal is red and drawn above the others. Hover over one for its name.
- **Enroute Team Lines (Varley Lines)**: a dashed teal line from each Enroute team's asset to the incident it's heading to, with arrows along it pointing towards the incident. It's redrawn as the team's status and asset position change. Only teams and incidents shown in LAD get a line, and only teams with a matched asset that has a position (the team's [default asset](team-register.md#default-asset) if it has more than one). The line is faded when the asset's position is more than 15 minutes old. Hover over a line for the team, the incident, the straight-line distance and how old the position is. It's on by default; turn it off in the Layers menu if you don't want it.

**Terrain**

- **Elevation (Height Above Sea Level)**: colours the ground by height across NSW, from green on low ground through tan to pale grey on the highest ranges, with relief shading so hills and valleys stand out. It's most useful for seeing low ground and floodplains at a glance. A colour key shows on the map while it's on. Heights come from NSW Spatial Services 5 m data derived from stereo imagery, so treat them as indicative and don't use them to judge flood levels at a property. It starts at 70% so the basemap shows through; you can change that on the [Map layers](configuration.md#map-layers) tab.
- **Hillshade**: grey shading that makes hills, ridges and valleys stand out. It shows the shape of the land rather than heights, so it fades out on flat ground.
- **Steepness**: colours slopes by how steep they are, from yellow at 5 degrees to purple at 45 degrees or more. Gentler ground is left clear. It's most accurate zoomed in, because steep ground gets averaged out when you zoom out. It uses the same indicative heights as **Elevation**, so it doesn't tell you whether a slope is stable.

**Historical Imagery**

- Aerial photos taken during past floods, from NSW Spatial Services, with one layer per flood. Each layer only covers the places in its name, so zoom in on those areas to see it. A photo shows the day it was taken, which may not be the peak of the flood.

**Assets**

- **Matched against Teams** and **Unmatched against Teams**: radios and satellite trackers, split by whether they're matched to a team. See [Asset Layers](assets.md#asset-layers).

**Infrastructure**

- **Power Outages (Unplanned)** and **Power Outages (Planned, next 48 hrs)**: current outages from Ausgrid, Endeavour Energy and Essential Energy, refreshed every 5 minutes while the layer is on. Planned outages are only shown if they're under way or start within 48 hours. Ausgrid only gives a location, so its outages have a marker but no shaded area. Single-home outages and retailer meter changes aren't shown. An estimated restore time that has already passed is marked *overdue*. The details come from each company's public outage map and can lag behind what crews on the ground know. If a company's feed stops updating, its outages stay on the map and the popup says when they were last loaded.

**Council Systems**

Data from councils' own flood systems, through Lighthouse's backend. Anything marked *forecast* comes from the council's flood model: it isn't an observed level or an issued warning, so check NSW SES warnings.

- **Parramatta FloodSmart**, from City of Parramatta's FloodSmart dashboard:
  - **Parramatta Flood Warning Areas (forecast next 5 hrs)**: the council's 10 flood warning areas, shaded by what its flood model forecasts for the next 5 hours. Areas forecast to reach the public information, Minor, Moderate or Major level have a dashed outline and a label on the map (for example *Forecast: Minor*). Click an area for the forecast peak and when it's expected, and the area's warning levels.
  - **Parramatta Flood Impacts (forecast next ~12 hrs)**: the council's key assets, such as road crossings, hospitals and levees, and whether its current 12-hour model run forecasts each one flooded.
  - **Parramatta Flood Hazard H1–H6 (forecast max, ~36 hrs)**: the national flood hazard categories H1 (generally safe) to H6 (unsafe for vehicles and people, buildings may fail), worked out from the model's forecast maximum depth and speed of water over its whole run, on a grid of about 25 m. A key shows on the map while it's on. Click a shaded square for its forecast depth and velocity. Rivers, lakes and basins always show H5–H6 because they're deep even in dry weather.
  - **Parramatta Rainfall since 9am** and **Parramatta Rainfall forecast next 3 hrs**: each catchment shaded on the FloodSmart rainfall scale, with its total in mm. Click a catchment for both totals.
- **Northern Beaches FLASH**: **Northern Beaches Rainfall since 9am** and **forecast next 3 hrs**, the same as Parramatta's, from Northern Beaches Council's FLASH dashboard.
- **Council Flood Cameras**: councils' flood monitoring cameras at bridges, causeways and flood-prone roads, one layer per council: **Tweed Flood Cameras**, **Clarence Valley Flood Cameras**, **Bellingen Flood Cameras**, **Coffs Harbour Flood Cameras**, **Lismore Flood Cameras** and **Byron Flood Cameras**. Turning a layer on only shows where the cameras are. A camera's latest image is loaded when you click it, so the councils' sites aren't asked for images nobody looks at. Most cameras take a picture every 15 to 30 minutes, or hourly, and more often during a flood. Lismore's take one twice a day until they detect rising water, then every 15 minutes, so check the time on the image. Some only have the time stamped on the image itself. Seven of Clarence Valley's cameras are only published as one live video: their pictures are taken from that video when you click, and a camera that's switched off says so. The images are automated and not checked by the council.

The layers refresh every 5 to 15 minutes while they're on. If a council's system stops responding, the last data Lighthouse loaded stays on the map.

**NSW SES Geoservices**

- **Filtered Unit Boundaries**: a pink outline around your filtered headquarters.
- **NSW SES Zone Boundaries**: SES zone boundaries.
- **NSW SES Cluster Boundaries**: SES cluster boundaries, with each cluster's name.
- **Unit/Zone Boundaries Hybrid**: SES zone and unit boundaries.
- **SES Units**: the location of every SES unit headquarters.
- **Active FRAOs**: active FRAO declarations, from the Beacon FRAO register.

**Warnings**

- **HazardWatch Active Warnings**: flood, tsunami, severe weather, coastal erosion and snow warnings. Click a warning to see the published product details. Refer to the Public Information Manual for more on warnings.
- **RFS Fires Near Me**: the fires and other incidents on the NSW Rural Fire Service's Fires Near Me map, with their alert level and mapped fire area. It refreshes every 5 minutes while it's on. It's a copy of the public feed and can lag behind it, so check [Fires Near Me](https://www.rfs.nsw.gov.au/fire-information/fires-near-me) before acting on a fire.
- **BOM Land Warnings**: BOM's current flood warnings, flood watches, severe weather, severe thunderstorm and fire weather warnings, drawn by BOM in its own colours. It's a picture only: clicking a warning area doesn't open a popup.
- **BOM Severe Thunderstorm Warning**: the areas under a current severe thunderstorm warning.
- **BOM Severe Thunderstorm Cells**: the storm cells named in those warnings, with an arrow for the direction each is moving and the time of the cell's position (UTC).
- **BOM Volcanic Ash Advisory**: advisories from the Darwin Volcanic Ash Advisory Centre: the erupting volcano, the ash cloud now, and where it's forecast to be in 6, 12 and 18 hours.

**Radar & Observations**

- **BOM River Observations**: BOM's NSW river gauges, each marked with its flood class and whether the river is rising or falling, labelled with the gauge's name and its latest water level in metres. It's a picture only: clicking a gauge doesn't open a popup.
- **BOM Rain Radar Still**, **BOM Thunderstorm Tracking**, **BOM Satellite Composite True Colour** and the two **BOM Lightning** layers load as one picture of the area you're looking at, so the whole map always shows the same radar scan or satellite image. After you pan or zoom, the new picture replaces the old one once it has loaded. A big jump can show a blank edge for a moment.
- **BOM Sea Surface Temperature (°C)**: the daily sea surface temperature analysis, shaded with contour lines.
- **RainViewer Animated Rainfall Radar**: the last two hours of rainfall radar, played on a loop. While it's on, a small **Radar** bar sits above the [Legend](#legend) with play/pause, the time of the frame showing, and how far that frame is behind the latest one. Click **Radar** to open the step buttons, a slider to drag through the frames, the playback speed and the colour scale (hover over a colour to see its rain or hail level). Click the time badge, or **Latest**, to jump back to the newest frame. New frames are added every few minutes: if you've paused on an earlier frame it stays on that frame, and if you're on the latest it moves on to the new one. The bar remembers whether you left it open. To make the radar more or less see-through, use the [Map layers](configuration.md#map-layers) tab; it starts at 60%.

**Collaborative layers** you've subscribed to are also listed here. See [Collaborative Map Layers](#collaborative-map-layers).

### Layer Presets

A preset is a named set of overlays you can turn on or off with one click. Lighthouse comes with three:

- **Weather**: BOM Severe Thunderstorm Cells and BOM Rain Radar Still.
- **Roads**: Transport NSW Cameras and Transport NSW Incidents.
- **Boundaries**: Unit/Zone Boundaries Hybrid.

Open the **Layers** menu and click **Presets**, under **On the map**. Click a preset to turn all of its layers on. If they're all on already, clicking it turns them all off. Layers that aren't in the preset are left as they are. A preset with only some of its layers on is shown with a dashed outline and how many are on (e.g. *1/2*). The number beside **Presets** shows how many presets are fully on. Searching the Layers menu finds presets by name, too.

Up to three presets can have a button on the map, grouped with the Layers button <img class="icon" src="images/icon-layers.png" alt="Layers" height="20">. All three shipped presets have one to start with. Click the pin button beside a preset to add or remove its button. To pin a different preset when three are pinned, unpin one first. A map button is shaded while all of its preset's layers are on, and has a dot in the corner while only some are. Hover over it to see the preset's layers.

![The Presets section of the Layers menu, with Roads on from its map button under the Layers button](images/layer-presets.png)

To make your own preset, turn on the layers you want, then go to **Presets**. Under **Save the layers on now as a preset**, type a name, pick an icon for its map button and click **Save preset**.

To change a preset, click the pencil button beside it. You can rename it or change its icon. Tick **Replace its layers with the ... on now** to make it the layers that are on now. **Delete** removes it.

If you've deleted Weather, Roads or Boundaries, a **Restore** link under the presets brings it back and keeps your own presets. **Reset to defaults** puts the presets back to just Weather, Roads and Boundaries, all pinned, and deletes your own. It asks you to click a second time first. Presets are saved in this browser, separately from your [Configuration](configuration.md) settings.

## Legend

The legend is in the bottom left of the map and explains the icons shown: incident shapes and priority colours, flood rescue categories, job status indicators, overlays and asset types. Each asset type is listed with its marker colour and its [capability code](assets.md#capability-codes). It can be hidden and re-opened at any time.

![Map legend](images/legend.png)

## Incidents on the Map

All filtered incidents are shown on the map, with shape and colour depending on incident type and priority (see the [Legend](#legend)). Incidents without a geocoded address aren't shown, and are listed in the *Incidents missing geolocation* [alert](interface.md#alerts).

### Incident Popup

Clicking an incident opens its popup and selects it in the Incident Register. The popup shows:

- Incident ID
- Type and status
- Priority
- Outstanding *Action Required* tags, grouped with a count when the same tag appears more than once (e.g. *Further Action Required ×2*). Click a tag to open the incident's timeline.
- Address
- Situation
- Incident tags
- Tasked teams
- Date and time received
- Assigned HQ

Close the popup with the cross in its top right, or by clicking elsewhere on the map. Drag a blank part of the popup, or the grip under the cross, to [move it](#moving-a-popup) out of the way. When your mouse moves off the popup it becomes slightly transparent so you can see the map behind it.

![Incident popup](images/incident-popup.jpg)

### Incident Popup Actions

**Incident details section**

![Incident popup action buttons](images/incident-popup-actions.png)

- **Task Team**: opens [Instant Task](tasking.md#instant-task).
- **Incident Timeline**: opens the [Incident Timeline](incident-register.md#incident-timeline).
- **New Ops Log Entry**: opens [New Ops Log](logs-and-messages.md#new-ops-log).
- **Open Incident in Remote Tab**: opens the incident in the Beacon [remote tab](getting-started.md#remote-beacon-tab).
- **Refresh Incident**: reloads the incident's details, including tasked teams and their statuses.

**Incident taskings section**

![Incident popup taskings](images/incident-popup-taskings.png)

- **Team row**: click to zoom to the team's location and open it in the Team Register. A team with no tracked vehicle or radio just opens in the Team Register. Hover over the row to draw a green dashed line from the team's asset to the incident, labelled with the straight-line distance, e.g. *524 m* or *3.2 km*.
- **Team status**: click to [change the tasking status](tasking.md#tasking-status).
- **Route to Asset** (left button): shows a road route from the team's current location to the incident with an approximate ETA.
- **Fit Bounds** (right button): zooms in as far as possible while keeping both the team and incident in view.

### Hovering over an Incident

Hover over an incident marker to see a quick summary without opening its popup:

- Incident ID, priority and type (including the flood rescue category, e.g. `FR-1`)
- Address
- Situation on scene
- Status and assigned HQ
- ICEMS agencies involved, each with a coloured dot for its status. Hover over an agency to see its status in words.
- Outstanding *action required* tags: the first tag, plus how many more (e.g. *Call Made +1*)

![Incident hover popup](images/incident-hover.png)

| Dot colour | Agency status |
| --- | --- |
| Green | On scene / responded |
| Blue | En route |
| Teal | Acknowledged / will attend |
| Amber | Requested / sent |
| Grey | Left scene / closed |
| Red | Will not attend / timed out |

> **Note:** ICEMS agencies appear once LAD has loaded them for that incident, which happens when you expand the incident in the register or when Beacon pushes an ICEMS update.

### Incident Status on Markers

When enabled under [Map Markers](configuration.md#incident-status-on-markers) (on by default), extra indicators are drawn on incident markers:

| Indicator | Meaning |
| --- | --- |
| <img class="icon" src="images/marker-unacknowledged.png" alt="" height="28"> <img class="icon" src="images/marker-unacknowledged-cluster.png" alt="" height="28"> | **Unacknowledged**: a pulsing yellow circle. Also shown on a cluster that contains an unacknowledged incident. |
| <img class="icon" src="images/marker-active.png" alt="" height="28"> | **Active** (not tasked): a moving purple dotted ring that follows the marker's shape. |
| — | **Tasked**: no extra indicator. |
| <img class="icon" src="images/marker-complete.png" alt="" height="28"> | **Referred, Complete or Finalised**: a black diagonal line through the icon. |
| <img class="icon" src="images/marker-cancelled.png" alt="" height="28"> | **Cancelled or Rejected**: a black cross through the icon. |
| <img class="icon" src="images/marker-action-required.png" alt="" height="28"> | **Action Required**: a red exclamation mark when the incident has an outstanding action required tag, whatever its status. |

### Incident Clustering

Incidents can be clustered to make them easier to access and to deal with overlapping addresses. Clustering is enabled by default and happens in two situations:

- **Incidents at the same address / GPS location**: stops incidents being missed when they're stacked on top of each other. The cluster shows how many incidents are at the location.
- **Incidents close together**: as you zoom out, incidents within a set distance of each other are grouped to keep the map readable.

![Incident cluster](images/marker-cluster.png)

Clusters display as a hexagon. The number inside is the number of incidents in the cluster; a **red** number means at least one is a rescue incident.

The border works like a pie chart of incident priorities, using the same colours as the [Legend](#legend). For example, a cluster of 20 incidents with a border that is half green, a quarter blue and a quarter yellow contains 10 general, 5 immediate and 5 priority incidents.

Click a cluster to zoom in to its incidents. When they share an address, zooming can't separate them, so they spread out around the cluster instead and each can be clicked. Click the cluster again, click the map or press **Esc** to bring them back together.

Clustering settings are under [Incident Marker Clustering](configuration.md#incident-marker-clustering).

## Teams on the Map

Teams are shown at the position reported by their matched radio or satellite tracker. Click a team's marker to see the asset's details, the team it's matched to and that team's taskings. Assets have their own page, covering [radio matching](assets.md#setting-up-a-team-for-radio-tracking), the [asset popup](assets.md#asset-popup), [capability codes](assets.md#capability-codes), [overlapping markers](assets.md#overlapping-asset-markers) and [breadcrumb trails](assets.md#asset-breadcrumb-trails).

## Address Search

Open Address Search by right-clicking the map and choosing **Address Search**, or with the search tool <img class="icon" src="images/icon-map-search.png" alt="Search" height="20"> in the map controls.

![Address Search in the map context menu](images/map-context-address-search.png)

Type an address and results appear automatically. Select a result or press <kbd>Enter</kbd> to go to that address. Click anywhere outside the search box to close it. The address you found stays on the map until you click the map, which clears it.

![Address search results](images/address-search.png)

## Creating Incidents from the Map

You can create an incident from a map location using reverse geocoding.

The quickest way is to right-click the location and choose **Create Incident here**. LAD looks up the nearest address and opens the red pin's details straight away, showing the address the incident will get. Click **Create Incident** to open Beacon's *Create New Incident* page in your [remote tab](getting-started.md#remote-beacon-tab), with the incident pinned where you clicked and the nearest address filled in. The additional address information says **Near** that address, so it isn't mistaken for the exact location. If there's no address nearby, the coordinates are used as the address and the additional address information says it was a pin drop.

![Create Incident here in the map context menu](images/map-context-create-incident.png)

To see all the nearby addresses first:

1. Right-click the location and choose **Geocode here**.

   ![Geocode here in the map context menu](images/map-context-geocode.png)

2. The map shows the nearest mappable addresses. Your selected location is a **red** pin and the found addresses are **blue** pins. Clicking anywhere else on the map cancels the search.

   ![Geocode results on the map](images/geocode-pins.jpg)

3. Click a blue pin to see the address, its distance from your red pin, the address type (e.g. *PointAddress* or *Street*), the area and the GPS coordinates.

   ![Geocode result details](images/geocode-result.png)

4. Click **Create Incident** to open Beacon's *Create New Incident* page in your [remote tab](getting-started.md#remote-beacon-tab) with the address pre-filled, then create the incident as normal. The red pin also has a **Create Incident** button, which pins the incident exactly where you clicked instead of at the address.

## Collaborative Map Layers

Collaborative map layers let users place markers on the map that other users can see. You can create, view and edit multiple collaborative layers at once. Layers are managed on the **Collaborative layers** tab of the [Configuration](configuration.md) screen, and shown or hidden from the map's **Layers** menu.

![Collaborative Layers settings](images/config-collab-layers.png)

### Subscribing to a Layer

1. In Configuration, open the **Collaborative layers** tab and click **Find a layer**. You'll see all layers for the selected headquarters. Click the **X** to remove the headquarters and choose a different one, or leave it blank to search all headquarters.
2. Click **Subscribe** next to the layer you want.

![Subscribe button next to a layer](images/config-collab-subscribe.png)

### Creating a New Layer

On the **Collaborative layers** tab, click **New layer**, enter a layer name and select the headquarters the layer belongs to.

Expand **Advanced options** for more settings:

- **Attach to event**: attach the layer to a specific event.
- **Marker permissions**: who can add, modify and delete markers on the layer.
- **Delete permissions**: who can delete the layer.
- **Comment permissions**: who can comment on markers on the layer.

If any setting gives permissions to moderators, a **Moderators** box appears. Add moderators by searching for their name or member number.

![New layer form with advanced options](images/config-collab-new-layer.png)

### Adding a Marker

1. Right-click the map and choose **Add marker to collaborative layer**.

   ![Add marker to collaborative layer in the map context menu](images/map-context-collab-marker.png)

2. If you're subscribed to more than one layer, choose the layer to add the marker to.

   ![Choose a layer](images/collab-choose-layer.png)

3. Choose the marker icon and colour, enter a title and description, and click **Save**. Actions on markers are logged to the Ops Log.

   ![New marker form](images/collab-new-marker.jpg)

### Viewing and Changing a Marker

Click a marker to open it and see its details and comments.

- Use **Edit** or **Delete** to change or remove the marker.
- To comment, type in the comment field and click **Comment**.

![Collaborative marker popup](images/collab-marker-view.jpg)
