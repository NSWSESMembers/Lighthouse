---
title: What's New
description: New features and fixes in each Lighthouse release.
---

# What's New

Changes to Lighthouse that you'll notice, newest first. The full developer release notes are on [GitHub](https://github.com/NSWSESMembers/Lighthouse/releases).

<!--
Add an entry in the same PR as any user-facing change. Edits go live on
the website with the next store build: the Development Preview copy from
master-dev, the main copy from master.

Format: one `##` heading per release (a short title), then a line with the
date and the release tag. Until it is in a release, that line is
`*Development Preview · not in the main Lighthouse release yet*`: readers of the
preview copy already have the change, so don't call it unreleased. Under it, one `###` heading per page or feature the
change is in, named in full (e.g. `### Lighthouse Aided Dispatch (LAD)`,
`### Team Summary`, `### Beacon incident page`), even when there's only one,
then one bullet per change. When LAD has several areas, group them under
`####` headings (Map, Tasking, Assets...). Link LAD changes to the matching
section of the LAD guide with a full https://lighthouse.ses.nsw.gov.au/guides/lad/... URL.
Images go in images/ (take them with `npm run lad:shots`, fake data only),
on the line under their bullet, after a <br>. The home page shows the first three `##` entries, so keep the title short.
-->

## Teams on the Incident Register

*Development Preview · not in the main Lighthouse release yet*

### Beacon Incident Register

- **See each incident's teams without expanding it.** A new **Teams** column after **Status** lists the teams assigned to each incident with their status, such as `ABC31 - Onsite`, in Beacon's own status colours. Teams that were untasked or called off aren't listed.

## Backdate Log Entries

*Development Preview · not in the main Lighthouse release yet*

### Lighthouse Aided Dispatch (LAD)

- **Backdate a radio log or ops log entry.** Click **Backdate Entry** below the text box and set when it happened; otherwise the entry is stamped with the time you submit it. A status change made at the same time takes the backdated time too, unless you set its time yourself. See [Backdating an Entry](https://lighthouse.ses.nsw.gov.au/guides/lad/logs-and-messages.html#backdating-an-entry).
- **Starred incidents and teams stand out.** Both registers show a solid gold star for a starred row and an outline star for the rest. See [Starring Incidents and Teams](https://lighthouse.ses.nsw.gov.au/guides/lad/interface.html#starring-incidents-and-teams).
- **Map hover labels are readable in dark mode.** Aircraft names, and other labels in a white box, now use dark text.

### Beacon incident page

- **Set when an Instant Radio Log was received.** The dialog now has a **Received** field, set to the time you opened it. Change it to record something that came in earlier.

## Spotlight enhancements

*Development Preview · not in the main Lighthouse release yet*

### Lighthouse Aided Dispatch (LAD)

#### Incident Register

- **Read a cut-off Situation without opening the incident.** If it ends in **…**, rest the mouse on it and the whole text opens in place.
- **The HQ filter Clear buttons are now Reset** on the Configuration screen. They work as before.

#### Spotlight

- **Update tasking statuses from the keyboard.** New `enroute`, `onsite`, `offsite` and `complete` commands join `calloff`. Each takes a team and an incident, in either order, and only offers what the tasking's status allows. En route, On site and Off site are sent to Beacon when you press Enter; going back a status asks you to press Enter twice. See [Status commands](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html#status-commands).
  <br>![Spotlight ready to set a team On site with an ETC](images/spotlight-status.png)
- **Several teams at once.** Separate them with commas: `task PAR14,PAR21 8824,8830` tasks both teams to both incidents, and `enroute PAR14,PAR21 8824` sets both En route. `calloff PAR14,PAR21 8824` calls both off with one reason. Names picked from the results go in quotes. If the teams' tasking statuses differ, **Mixed statuses** shows each one. See [Tasking several at once](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html#tasking-several-at-once).
- **Task from the keyboard.** `task` no longer opens a confirmation. Press Enter on **Task** to task straight away, or pick **Task & SMS** to task and then message the team. With several teams or incidents, one message goes to everyone just tasked. Incidents a chosen team is already on are no longer listed.
- **SMS messages stop at 500 characters.** The Send SMS box now counts against the limit, instead of letting you write a message that fails to send.
- **Set an ETA or ETC as you go.** Add the number of minutes after the team and incident, e.g. `enroute PAR14 8824 20`.
- **Log the radio call straight after.** Finish `task` or a status command with `? radio` to open a radio log for the same team and incident. See [Opening a radio log afterwards](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html#opening-a-radio-log-afterwards---radio).
- **Radio log against just a team or just an incident.** `radio` no longer needs both. See [Radio Log command](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html#radio-log-command--radio).
- **Easier to read.** Suggestions show each tasking's status in its usual colour, and the highlighted and hovered rows are clearer, including in dark mode.
- **Zooming to a radio asset moves the map once.** `find`, picking a team and Zoom to now leave room for the asset's popup, instead of jumping again when the popup opens.

## Teams at a glance on incidents

*Development Preview · not in the main Lighthouse release yet*

### Lighthouse Aided Dispatch (LAD)

- Hover over an incident's status in the Incident Register to see its teams, each with its tasking status and how long ago it was set. See [Incident Register](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register/).
  <br>![An incident's teams and their tasking statuses](images/incident-status-hint.png)

## Team History and time in status

*Development Preview · not in the main Lighthouse release yet*

### Lighthouse Aided Dispatch (LAD)

- **See a team's history without leaving LAD.** Expand a team and click **Team History** to see when it was activated, who was added to it and what it was tasked to, newest first. See [Team History](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html#team-history).<br>
  ![Team History](images/team-history.png)
- **See how long each team has been in its status.** The Team Register shows the hours beside the status. For Activated teams it turns yellow at 10 hours and red at 12. See [Team Register](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html).

## IAP and SITREP Generators

*Development Preview · not in the main Lighthouse release yet*

Two new tools under **Community Projects** in the Lighthouse menu. Both are still in early development, so confirm the information before disseminating it.

### IAP Generator

- Build an Incident Action Plan in SMEACS order from a Storm, Storm + Flood or blank template, then export it as Word, PDF and a data file you can open again later. On the Storm templates, **Generate** writes the current situation from your selected HQ’s incident numbers. See the [IAP Generator guide](https://lighthouse.ses.nsw.gov.au/guides/iap/).

### SITREP Generator

- Write a Situation Report with incident statistics and warnings (pick a recent event, or search by number or name, and its name is filled in for you), export it as Word, PDF and a data file, and start the next issue from that file, with what’s new or changed in red. **SES Resources** → **Fetch Field Team Data** counts the active field teams, and the members in the field during the reporting period. Storm damage and hazard tag charts can be added to the statistics. See the [SITREP Generator guide](https://lighthouse.ses.nsw.gov.au/guides/sitrep/).

## Incident photos on the map

*Development Preview · not in the main Lighthouse release yet*

### Lighthouse Aided Dispatch (LAD)

#### Map

- **New map layer: Incident Photos.** Turn it on under **Markers** in the Layers menu to see a small print of each incident's photos just above its marker, with a count when there's more than one. Hover over one to fan its photos out, and click it to open the photo viewer. Clustered incidents share one print, with the cluster's total number of photos. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).<br>
  ![An incident's photo print on the LAD map, hovered so its three photos fan out](images/map-incident-photos.png)
- **Markers layers are grouped.** The **Markers** section of the Layers menu is now split into **Incidents** and **Teams and Assets**. See [Layers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#layers).

#### Incident Register

- **When and where a photo was taken.** The photo viewer now shows when the selected photo was taken, and how far and in which direction from the incident, with a small aerial map of where the photographer stood and which way they faced. It reads the details the phone stored in the photo, so some photos won't have them; the viewer says when they're missing. See [Photo Details](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html#photo-details).<br>
  ![Photo details in the photo viewer: when the photo was taken, how far from the incident, and a small aerial map](images/incident-photo-details.png)

## Smoother LAD

*Development Preview · not in the main Lighthouse release yet*

### Lighthouse Aided Dispatch (LAD)

#### Alerts

- **Hear new incidents arrive.** Turn on **Sound on new incidents** under **Configuration** › **Appearance** and LAD plays a tone when a new incident passes your filters. Choose which priorities play the **General** tone, the **Emergency** tone or nothing, and how loud. It's off unless you turn it on, and plays at most once every 10 seconds, except that an Emergency still sounds after a General. See [Sound on New Incidents](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#sound-on-new-incidents).

#### Spotlight

- **A one-page Spotlight guide to print.** The new [Spotlight quick reference](https://lighthouse.ses.nsw.gov.au/guides/quick/spotlight.html) lists every command with an example, the keys, and what to do when something doesn't match.
- **Spotlight's help no longer says it searches by sector.** It never did.

#### Team Register

- **New row colours, and you can set when they change.** Teams with no active taskings are now white, 1–2 is green, 3 is yellow and 4 or more is red. Change the numbers with **Team row colours** in the [Appearance settings](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#appearance).


#### Performance

- **LAD stays quick after a busy tasking session.** The marching ring on Active incidents, the pulse on New incidents and the glow on the **Unacknowledged incidents** alert are now drawn by your computer's graphics hardware (GPU) instead of its main processor. They look the same, but LAD no longer slows down as more incidents become Active. With a few hundred incidents on the map, these animations used to keep the processor busy for up to a fifth of the time even while you weren't touching LAD. Now they use almost none. The ring around a round marker now marches like the rings on the other shapes, instead of spinning.
- **Smoother map dragging while live updates arrive.** With long Team and Incident Registers, dragging the map stuttered each time a live update arrived, because LAD laid out every row of both registers again. Now it only lays out a register when something in it changes, so the map keeps moving, and changing incidents' statuses is quicker too.
- **The New pulse and the alert hold still if you've turned on reduce motion.** If your computer is set to reduce motion (on a Mac, **System Settings** › **Accessibility** › **Display** › **Reduce motion**; in Windows, **Settings** › **Accessibility** › **Visual effects** › **Animation effects** off), the pulse on New incidents and the **Unacknowledged incidents** alert now stay still, as the ring on Active incidents already did.

#### Fixes

- **No more alerts flashing up for incidents outside your filters.** A new incident arriving by live update briefly showed in the registers and the **Unacknowledged incidents** alert before LAD had its type and sector, then disappeared again once it found the incident was outside your filters. LAD now waits for the incident's full details before showing it anywhere, so only incidents that pass your filters appear.
- **Active FRAOs shows how many FRAOs are on the map.** The Layers menu showed a grey **0** and *Nothing to show right now* for **Active FRAOs** even while it was drawing FRAO areas, because it counted them before their boundaries had loaded. It now shows the layer loading until the boundaries arrive, then the number of FRAOs drawn. See [Overlay Loading Status](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-loading-status).
- **Active FRAOs draws only the councils in each FRAO.** A FRAO area could include a council that wasn't in the FRAO but had a similar name. Every Metro Zone FRAO that listed Liverpool also shaded Liverpool Plains, near Tamworth. Each FRAO now covers only its own councils. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).

### Beacon Create Team, Team Edit and team Incidents pages

- **See who holds each team capability.** Hover over a tag under **Team Capabilities** on the Create Team and Team Edit pages, or beside **Capabilities** under **Team Details** on a team's Incidents page, to see the names of the team members who hold that capability, under its full name and count. While you create or edit a team, the names stay up to date as you add and remove members.

## Fires Near Me, Varley Lines and movable popups

*17 December 2026 · [v2026.12.17](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.12.17)*

### Lighthouse Aided Dispatch (LAD)

#### New features

- **New map layer: RFS Fires Near Me.** Turn it on under **Warnings** in the Layers menu to see the fires and other incidents from the NSW Rural Fire Service's Fires Near Me map. Each one is marked with its alert level (Advice, Watch and Act or Emergency Warning), with the mapped fire area shaded where the RFS has drawn one. Click a fire for its status, type, size and responsible agency. See [Clickable Overlay Markers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#clickable-overlay-markers).<br>
  ![An RFS fire on the LAD map: its Advice icon, the shaded fire area and its popup](images/rfs-fires-near-me.jpg)
- **New Enroute Team Lines (Varley Lines) layer.** **Enroute Team Lines (Varley Lines)**, on by default under **Markers** in the Layers menu, draws a dashed line from each Enroute team's asset to the incident it's heading to, with arrows pointing towards the incident, and keeps it up to date as the team moves. Hover over a line for the distance and how old the asset's position is. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).<br>
  ![A dashed Varley Line from DEM02's asset to the incident it's heading to, with the hover tooltip giving the distance and position age](images/enroute-team-lines.jpg)
- **BOM Flood Levels is now BOM River Observations, with water levels.** The layer under **Radar & Observations** in the Layers menu has been renamed to match BOM's name for it, and now labels each river gauge with its name and latest water level in metres, as well as its flood class and whether the river is rising or falling. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **Drag a LAD map popup out of the way.** Drag any blank part of a popup on the Situation Map, or the grip (six dots) under its cross, to move it off whatever it's covering. Dragging across text still selects it. A moved popup stays next to its marker as you pan and zoom, with a dashed line back to the marker, and opens in the normal place again next time. See [Moving a Popup](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#moving-a-popup).<br>
  ![A popup dragged off its marker, with a dashed line back to the marker](images/popup-moved.png)
- **Incident popups no longer task a team by dragging.** Dragging an incident popup now moves it. To task by dragging, drag the incident's row in the Incident Register onto a team instead. See [Drag & Drop Team Tasking](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html#drag--drop-team-tasking).
- **Hover over an asset to see where it has been.** An asset's breadcrumb trail used to show only while its popup was open. Now it also shows while the mouse is over its marker, so you can check a vehicle's recent travel without opening it. See [Asset Breadcrumb Trails](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#asset-breadcrumb-trails).<br>
  ![An asset's breadcrumb trail showing while the mouse is over its marker, with no popup open](images/asset-trail-hover.jpg)
- **Change a team's status from the incident's map popup.** The status of each tasked team in an incident's popup on the LAD map is now a button that opens the same status menu as the registers: move the tasking forward, call the team off, correct an earlier status, or change the ETA or ETC, without finding the incident in the Incident Register first. See [Incident Popup Actions](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#incident-popup-actions).<br>
  ![The status menu opened from a team's status in an incident's map popup](images/popup-status-menu.png)
- **See who owns an asset by hovering over it.** Turn on **Hover Details** in the Configuration screen, under **Map markers** › **Asset markers**, and hovering the mouse over an asset marker on the LAD map shows the unit that owns the asset and its type, with the class for a vessel (such as **Vessel · Class 3**), without opening its popup. It's off by default. See [Asset Hover Details](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#asset-hover-details).<br>
  ![Hover Details over a vessel's marker: the owning unit, then Vessel · Class 4](images/asset-hover-details.png)
- **Add any number of minutes to an ETA or ETC.** Under the +5m to +1h buttons, type a number of minutes in **Or add minutes** and press Enter or **Add**, instead of typing the whole time. It adds on top of the time picked so far, the same as the buttons. It's in the status menu (going **En route** or **On site**), in **Change ETA** / **Change ETC**, and when changing a team's status from **New Radio Log** or **New Ops Log**, where the ETA and ETC now look and work the same as in the status menu (the quick buttons there were +1 to +60). See [Tasking](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html#tasking-status).<br>
  ![The En route step of the status menu, with Or add minutes under the quick buttons](images/eta-add-minutes.png)
- **Close spread-out incidents with Esc.** When you click a cluster of incidents at the same address on the LAD map and they spread out, pressing **Esc** now brings them back together, as does clicking the cluster again or clicking the map. See [Incident Clustering](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#incident-clustering).
- **Clusters work with the keyboard and screen readers.** A cluster can be reached with **Tab** and opened with **Enter**, and is announced with the number of incidents in it.
- **Lismore City Council's flood cameras on the LAD map.** Under **Council Systems** › **Council Flood Cameras**, **Lismore Flood Cameras** shows the council's cameras at Wyrallah Road (Monaltrie), Boatharbour Road (Boat Harbour) and Nimbin Road (Coffee Camp). Click one for its latest image. They take a picture twice a day until they detect rising water, then every 15 minutes, so check the time on the image. See [Clickable Overlay Markers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#clickable-overlay-markers).
- **Byron Shire Council's flood cameras on the LAD map.** **Byron Flood Cameras**, in the same place, shows the council's four cameras around Mullumbimby: Mullumbimby Road, Left Bank Road, Main Arm Road and Myocum Road. They take a picture every 15 minutes, and the time is on the image. See [Clickable Overlay Markers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#clickable-overlay-markers).
- **Sharing a LAD configuration now shares your map too.** The code from **Share** now also captures which map layers are switched on, the basemap and whether incidents are shown, so whoever loads it sees the same map as you. Before, it only carried the layer order and transparency, and the other operator kept their own layers. Codes shared before this change still load, and leave the map as it was. See [Sharing Configurations](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#sharing-configurations).

#### Fixes

- **ETAs and ETCs set elsewhere now show straight away.** When a team's status or ETA/ETC was changed in Beacon or by another LAD user, Live Updates brought the new status but not the ETA or ETC, so the team showed no countdown, and wasn't counted as overdue, until LAD next reloaded. The time the status was set also stayed at the previous status's time. Now both arrive within a second or two. An ETA or ETC you set yourself also shows as soon as Beacon accepts it. See [Arrival and Completion Times](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html#arrival-and-completion-times).
- **History set to Today now loads from midnight.** LAD counted back from the current time, so with **Today** it loaded next to nothing. Now it loads everything since midnight this morning. With **Lookahead** set to **None**, LAD also loads up to midnight tonight, where before it stopped at the current time. See [History](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#history).
- **No more freezes when lots changes at once.** When a refresh or live update changed many incidents or teams together, the map and registers could freeze for a second or more while every changed value flashed. The flashes look the same, but now cost almost nothing, so the map keeps moving.
- **Sorted registers keep up with changes.** When the Team Register was sorted by Tasking or Status, a team stayed where it was after its count or status changed, and the Incident Register did the same when sorted by Status, Type or HQ. Both now re-sort as soon as the value changes. Sorting incidents by **Recv** also now orders them by the time received across different months, where before it went by the day of the month first. See [Team Register](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html) and [Incident Register](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html).
- **Taskings pick up a new task order.** When a team's taskings were reordered in Beacon or another LAD, refreshing the team or a live update left them in the order they were first loaded in. They now follow the new order. See [Reordering Taskings](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html#reordering-taskings).
- **A team's Zoom to button goes to its starred asset first.** For a team with more than one matched asset, **Zoom to** used to fly to the first asset in the list, even when another one was starred as the team's default. It now flies to the starred asset first, and clicking again moves on to the team's other assets. See [Default Asset](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html#default-asset).
- **Team taskings show the incident type the same way as the incident list.** The **Taskings** list in an expanded team, and the taskings in an asset's popup, showed the full type without its category, such as *Storm*, where the incident list showed *Storm-2*. They now show the same short type and category as the incident list, such as *Storm-2* or *Flood Evac-1*. See [Team Taskings](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html#team-taskings).
- **No more stray grey box on the minimap.** After zooming and panning the LAD map quickly, a grey box could be left on the minimap until you next dragged it. The grey box now shows only while you drag the minimap itself. See [Minimap](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#minimap).
- **Holding Space hides LAD map popups again.** Holding **Space** to see the map under the popups had stopped working for incident, asset and overlay popups. It now hides them all again until you let go. See [Hiding All Popups](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#hiding-all-popups).
- **The "This tab was paused" message is readable in dark mode.** When LAD had been left in the background for 30 minutes, the message asking you to reload showed pale text on a white box in dark mode, so only the **Reload** button could be read. It now has a dark box like LAD's other dialogs.<br>
  ![The This tab was paused message in dark mode](images/tab-paused-dark.png)
- **Middle-clicking the remote tab warning's link closes the warning.** Opening **Open this page in a new window** with a middle-click opened the page but left the warning showing. It now closes, as it does on a normal click. See [Remote Beacon Tab](https://lighthouse.ses.nsw.gov.au/guides/lad/getting-started.html#remote-beacon-tab).

### Beacon map and incident pages

#### Fixes

- **Headquarters details now show the right unit.** On Beacon's map and on the map in an incident, the details for an SES headquarters (status, contacts, incident and team counts) could be another unit's when two units matched the search, for example Denman showing Deniliquin-Conargo's. Lighthouse now picks the unit whose code or name matches exactly.

### Lighthouse menu in Beacon

#### New features

- **What's New is in the Lighthouse menu.** Open **What's New** under **About** in Beacon's Lighthouse menu to see this page. After an update that adds to it, a **Just updated** badge on the Lighthouse menu and an **Unread** label on **What's New** show until you open it.

## No false login banner from asset feeds

*5 December 2026 · [v2026.12.05](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.12.05)*

### Lighthouse Aided Dispatch (LAD)

- **The Beacon login banner no longer shows when only the asset feeds are refused.** Beacon refuses the radio and telematics asset feeds for some logins that otherwise work, and LAD took that as an expired login, so it showed the red banner and said the whole page might be out of date. Now the asset layers just stay empty and the banner only shows when the rest of Beacon refuses LAD's login. See [Beacon Login](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#beacon-login).

## Aircraft, council flood data and clusters

*2 December 2026 · [v2026.12.02](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.12.02)*

### Lighthouse Aided Dispatch (LAD)

#### Map

- **New Aircraft layer.** Under **Markers** in the Layers menu, **Aircraft** shows the firefighting and emergency planes and helicopters Beacon tracks, updated every minute. Each shows its registration, and while it's moving, it turns the way it's heading, with a line out the front that gets longer the faster it goes. Aircraft without a position in the last 30 minutes are greyed out, and one sending a distress signal shows in red. Click an aircraft for its type, registration, altitude, speed, when its position was last reported and its last event, such as take-off or landing. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **New Council Systems layers.** The Layers menu has a new **Council Systems** section with data from councils' own flood systems. **Parramatta FloodSmart** shows City of Parramatta's flood warning areas shaded by what its flood model forecasts for the next 5 hours, which key assets the model forecasts to flood, forecast flood hazard (H1 to H6) and catchment rainfall. **Northern Beaches FLASH** shows Northern Beaches Council's catchment rainfall. Everything from a flood model is labelled as a forecast: it isn't an observed level or a warning. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **Council flood cameras.** Under **Council Systems**, **Council Flood Cameras** has a layer each for Tweed, Clarence Valley, Bellingen and Coffs Harbour councils' flood cameras at bridges, causeways and flood-prone roads. Cameras point the way they look, with their view drawn on the map when you zoom in. Click one for its latest image and when it was taken. See [Clickable Overlay Markers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#clickable-overlay-markers).
- **New NSW SES Cluster Boundaries layer.** Under **NSW SES Geoservices** in the Layers menu, it shows each SES cluster's boundary and name. The unit boundaries in **Unit/Zone Boundaries Hybrid** are also up to date, including Blue Mountains East and Blue Mountains West. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **Live Traffic icons are back.** Transport NSW hazard, flood and traffic camera markers had lost their icons after Live Traffic NSW moved them. This also fixes the Lighthouse map in Beacon.

#### Creating incidents and address search

- **Create Incident here.** Right-click the map and choose **Create Incident here**. LAD finds the nearest address and shows it with a **Create Incident** button, which opens Beacon's *Create New Incident* page with the incident pinned where you clicked and **Near** the address in the additional address information. The red pin from **Geocode here** has the same button now. See [Creating Incidents from the Map](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#creating-incidents-from-the-map).
- **Tidier address search.** The search box now closes when you click anywhere else, and clicking the map clears the address you found, like the **Geocode here** pins. It no longer leaves an empty box under it after you pick a result. In dark mode the results are now readable. Picking a result goes straight to that address, without searching again for its name. See [Address Search](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#address-search).

#### Assets

- **Asset pins no longer disappear when a hidden team is created or tasked.** If a team your filters hide was created or tasked with a callsign matching a radio (another unit's team, a stood-down team, or an Operations team when you only show Field teams), that radio's pin vanished from both asset layers until you reloaded LAD. It now stays on the map, on the **Unmatched against Teams** layer unless a team you can see matches it. See [Asset Layers](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#asset-layers).
- **No more frozen duplicate pins.** A radio that briefly dropped out of the feed, often while LAD was in a background tab, could leave an old pin stuck where it was next to the live one.
- **Pins no longer jump off the map when a radio has no position.** They stay at the last known position, and a new radio gets its pin as soon as it reports one.
- **Load asset positions on demand.** The Team Register's **Refresh Data** button now also loads asset locations straight away, instead of waiting for the next 30-second update. The [asset popup](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#asset-popup) now shows when its details were last refreshed (**Updated just now**), and **Last seen** is now **Position reported**, so the two times are easier to tell apart.

#### Beacon login and loading

- **A banner when Beacon stops accepting LAD's login.** If Beacon refuses LAD's login, usually because it has expired, a red banner across the top of the page now says LAD may be out of date and how to fix it: open LAD again from the **Lighthouse** menu in Beacon, then reload. It offers **Reload** once LAD has a new login, and goes away by itself once incidents and teams have loaded again. On the Configuration screen, before anything has loaded, it goes away as soon as LAD has a new login. See [Beacon Login](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#beacon-login).
- **Searches in the Configuration screen say when they fail.** The Headquarters search, and the HQ, event and moderator searches for collaborative layers, used to show **No results found** when they couldn't reach Beacon. They now say why. Expanding a zone, and loading the HQ LAD was opened for, also say when they fail instead of doing nothing. See [Adding Headquarters](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#adding-headquarters).
- **Teams load when a very long list of units is selected.** Selecting every unit, or close to it, made Beacon reject the team search, so no teams loaded. LAD and Team Summary now split the search into smaller ones.
- **LAD no longer slowly fills up memory.** Alerts kept every incident from when they first showed, so a LAD tab left open for a long time kept growing. It now lets go of incidents it no longer shows.

## Team Summary, terrain and power outages

*16 November 2026 · [v2026.11.16](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.11.16)*

### Team Summary

- **Team Summary has been rebuilt.** It works as before: the same team cards and Team Filter, with the activated field teams shown when it opens. It's now easier to read across a room, with dark mode and a heading coloured by the Beacon you opened it from (orange, green for Train, blue for Dev). Open it from **Team Summary** in the Lighthouse menu, or **Summary Screen** on Beacon's Teams screen. See the new [Team Summary guide](https://lighthouse.ses.nsw.gov.au/guides/teams/).
- **Your Team Filter options are remembered.** Which parts of each card to show, automatic display of activated teams and the grid width are now saved in your browser, instead of resetting each time the page opens. Colours are in the new Settings (the gear in the footer).
- **Clearer when Beacon doesn't answer.** The page says why a load failed, keeps the teams on screen and tries again after 30 seconds. A team whose history can't be loaded says so on its card.
- **Works on a phone or tablet.** Narrow windows show fewer teams across, down to one on a phone.

### Lighthouse Aided Dispatch (LAD)

#### Map

- **New Elevation overlay.** Colours the ground by height across NSW, so low ground and floodplains stand out on the map. Find it under **Terrain** in the **Layers** menu. Heights are indicative. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **New Hillshade and Steepness overlays**, also under **Terrain**, show the shape of the land and how steep it is.
- **New Historical Imagery section.** Aerial photos of floods from 2012 to 2022 in the places where they were taken, including Lismore, Grafton, Forbes and the Hawkesbury-Nepean.
- **A shorter Layers menu.** Layers are now grouped by what they show, in fewer sections, listed alphabetically with an icon each: **Forecasts**, **Historical Imagery**, **Infrastructure**, **NSW SES Geoservices**, **Radar & Observations**, **Terrain** and **Warnings**. **Visibility** is now called **Markers** and sits just below **Basemap**. Your layers and presets are unchanged.
- **New Power Outages overlays.** Current Ausgrid, Endeavour Energy and Essential Energy outages, with the area affected, customers, cause and estimated restore time. Unplanned and planned outages (next 48 hours) are separate overlays under **Infrastructure** in the **Layers** menu. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **Zoom in closer on the Situation Map.** Every basemap now zooms in to at least zoom 20, and you can go as far as zoom 22 with [Zoom in as far as](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#map-zoom) in the Configuration screen. Past a basemap's closest imagery, the map enlarges it instead of going blank.

#### Teams and phones

- **See what a team can do at a glance.** Expanding a team in the Team Register now shows a [Team Capabilities](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html#team-capabilities) box counting how many members hold each capability. Each member counts at their highest level, so a count such as **Storm Ground only** leaves out anyone with Storm Heights.
- **Members column in the Team Register.** The Team Leader column is now Members and shows the team leader and how many others are on the team, such as Alex Nguyen + 4.
- **Team callsigns stay visible on narrow screens.** On a phone, the callsign column in the [Team Register](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html) had been squeezed to nothing. It now keeps its space, and long callsigns wrap. When the list is narrow, the task count is just the number (**2** rather than **2 Active**), the status is shortened (**Act**, **Stby**, **Alert**, **Rest**, **Down**; hover for the full name) and the team's action buttons move into a **⋮** menu.
- **The Incident Register fits on a phone.** It no longer runs off the side of the screen. When the list is narrow, the received time and date sit under the incident number, and the status is shortened (**Act (0)**, **Tskd**, **Ack**, **Ref**, **Comp**, **Fin**, **Canc**, **Rej**; hover for the full name). See the [Incident Register](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html).
- **Members beside Team Capabilities.** On a phone or an iPad in portrait, an expanded team shows Members next to Team Capabilities. Collapsing Team Capabilities puts Members next to Matched Assets instead.
- **The Configuration screen and Trackable Assets Library work on a phone.** Both open full screen and fit without scrolling sideways. In the Configuration screen the sections are one row you swipe along. In the library, each asset's details sit under its callsign, and on an iPad in portrait the library uses the full width.

#### Refreshes and background tabs

- **The full refresh now defaults to 10 minutes.** With Live Updates on, changes already arrive as they happen, so LAD doesn't need to reload as often. If you were on the old 3-minute default you move to 10 minutes, and any other value you picked stays as it was. See [Full Refresh Interval](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#full-refresh-interval).
- **Clearer wording with Live Updates off.** The Configuration screen now says what happens: LAD reloads every minute, and expanding an incident or team refreshes it.
- **Tasking keeps up with the full refresh.** It could skip every second refresh, and with Live Updates off it followed the Full Refresh setting instead of reloading every minute.
- **LAD catches up when Live Updates reconnect.** Changes made in Beacon while the connection was down used to be missing until the next full refresh. LAD now reloads incidents, teams and tasking as soon as it reconnects. See [Live Updates](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#live-updates).
- **LAD pauses after 30 minutes in the background.** A forgotten tab stops calling Beacon. When you go back to it, it asks you to reload, because what's on screen is out of date. If its Beacon login has expired too, it asks you to open LAD again from Beacon's Lighthouse menu first. See [Background Tabs](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration/#background-tabs).
- **Tasking keeps refreshing in large events.** With more than about 180 incidents showing, the regular tasking refresh could fail without any message, leaving the teams shown on incidents out of date or missing. LAD now splits large refreshes into several smaller requests.
- **A team deleted in Beacon now disappears from LAD** without a page reload, whatever your team filters are set to. Taskings it had on an incident still show its callsign, and it comes back if the team is restored.

#### On Production Beacon

- **LAD always loads at least one headquarters on Production Beacon.** An empty Teams or Incidents filter, including after **Clear**, now uses your Beacon focus unit instead of loading every unit. Train and Dev Beacon can still load all units. See [Resetting Headquarters](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#resetting-headquarters).
- **Each Beacon keeps its own LAD Configuration.** Changes on Train or Dev Beacon no longer carry over to Production Beacon, or the other way around. Train and Dev go back to the default settings the first time you open them after this update.

### Lighthouse map in Beacon

- **Power outages on the Lighthouse map in Beacon work again.** Ausgrid and Endeavour Energy outages had stopped showing after both companies changed their websites. **All Power Outages** is now two buttons, **Unplanned Power Outages** and **Planned Power Outages (next 48 hrs)**.

### Beacon Non-Incident Task Cards

- **Summed hours are back on Non-Incident Task Cards.** The total of all participants' hours shows beside the duration at the top of a task card again. It had stopped appearing after a change to Beacon's page layout.

## New Statistics, Summary and Export pages

*5 November 2026 · [v2026.11.05](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.11.05)*

### Incident Statistics

- **Job Statistics is now Incident Statistics, rebuilt.** It has the same charts, with a cleaner layout that fits any window size and follows your computer's light or dark mode. It's in the Lighthouse menu in Beacon as **Incident Statistics**. See the [Incident Statistics guide](https://lighthouse.ses.nsw.gov.au/guides/stats/).
- **Sleeker, easier-to-read charts.** The pie charts are now donuts with a legend that lists each slice's count and percentage. Hover over a slice or a legend row to highlight both and see the details in the middle. No two slices in a chart share a colour. See [Breakdown](https://lighthouse.ses.nsw.gov.au/guides/stats/#breakdown).
- **Two new charts:** **LGA** (the incident's local government area) and **ICEMS** (how many incidents came in from other agencies through ICEMS). See [Breakdown](https://lighthouse.ses.nsw.gov.au/guides/stats/#breakdown).
- **Charts are grouped and arrangeable.** The breakdown charts are in three groups (Incident, Location, Damage and tags). Drag a chart by its title to move it, or its corner to resize it. Your layout is remembered, and **Reset layout** puts it back. See [Arranging the Charts](https://lighthouse.ses.nsw.gov.au/guides/stats/#arranging-the-charts).
- **The header is coloured by Beacon, as in LAD:** orange for Beacon, green for Train Beacon and blue for Dev Beacon, so you can tell at a glance which one you're looking at.
- **Pick the time range from the toolbar:** as opened, the last 24, 48 or 72 hours, or the last 7 days.
- **Every chart has a reset link** while it's filtered, and **Clear all filters** removes them all. The toolbar shows how many incidents match your filters.
- **The word cloud follows your filters**, like the other charts. Before, it always showed every incident.
- The **25% / 50% / 75% of incidents completed within** figures were swapped, so *25%* showed the time three quarters of incidents were completed within. They're now the right way round.
- The latest incidents table shows each incident's status, and an incident that isn't closed yet shows a dash instead of a blank.
- **See how far a load has got.** While incidents load, a ring counts them as they arrive (e.g. *9,200 of 20,316 incidents*), with the page it's on and the time left. If Beacon is slow to answer, it says so and offers to load the last 24 hours instead. See [Loading](https://lighthouse.ses.nsw.gov.au/guides/stats/#loading).
- If Beacon can't be reached, the page now says why and offers **Try again**, instead of a red progress bar. It also keeps trying by itself, so a screen left showing the statistics recovers when Beacon comes back.

### Incident Summary

- **Job Summary is now Incident Summary, refreshed.** Same layout and colours, with numbers that fit the window, from a phone to a wall screen. The text is now Atkinson Hyperlegible, a typeface designed to keep look-alike characters (1, l and I; 0 and O) apart, so it's easier to read from across the room. It's in the Lighthouse menu in Beacon as **Incident Summary**. See the [Incident Summary guide](https://lighthouse.ses.nsw.gov.au/guides/summary/).
- **The boxes are coloured by Beacon, as in LAD:** orange for Beacon, green for Train Beacon and blue for Dev Beacon.
- **New incidents light up.** When a refresh finds more New incidents, the New number is highlighted for a few seconds, as well as playing your alert sound. See [New Incidents](https://lighthouse.ses.nsw.gov.au/guides/summary/#new-incidents).
- **Pick the time range from the footer:** as opened, the last 24, 48 or 72 hours, or the last 7 days.
- **Simpler colour settings:** follow your computer's light or dark mode, or keep it Light or Dark. Your old theme carries over. The sound setting now has a **Test** button. See [Settings](https://lighthouse.ses.nsw.gov.au/guides/summary/#settings).
- If Beacon is slow or can't be reached, the page now says so and offers **Try again**, instead of a red progress bar. It also keeps trying by itself, so a wall screen recovers when Beacon comes back. A failed refresh keeps the last numbers on screen.
- The page no longer stops loading when Beacon's report leaves out an incident type.

### Incident Export

- **Job Export is now Incident Export, rebuilt.** Same column groups, with a cleaner layout that follows your computer's light or dark mode, and a header coloured by Beacon as in LAD. It's in the Lighthouse menu in Beacon as **Incident Export**. See the [Incident Export guide](https://lighthouse.ses.nsw.gov.au/guides/export/).
- **Preview before you download.** The page shows the newest 10 incidents and how many there are, with the columns you've ticked, changing as you tick. **Download CSV** then fetches every incident, with a ring counting them and a **Cancel** button. See [Preview](https://lighthouse.ses.nsw.gov.au/guides/export/#preview) and [Downloading](https://lighthouse.ses.nsw.gov.au/guides/export/#downloading).
- **Your columns are remembered**, and each group has **All** and **None**. **Reset to the default columns** goes back to the usual set. See [Choosing Columns](https://lighthouse.ses.nsw.gov.au/guides/export/#choosing-columns).
- **Times are in ISO 8601 format** (e.g. *2026-10-15T09:41:00+11:00*), instead of the long *Thu Oct 15 2026 09:41:00 GMT+1100 (…)* text that spreadsheets couldn't sort. See [Downloading](https://lighthouse.ses.nsw.gov.au/guides/export/#downloading).
- **ICEMS update counts are about four times faster**, with a progress bar, and they now include the last incident (the old export always missed it). The preview shows them for its 10 incidents as soon as you tick the column.
- **Premises Access - Info** is filled in. It was always empty before.
- **Acknowledged** is when the incident first went Active, and **Completed** and **Finalised** are the last time it reached that status. Before, ticking Acknowledged could change which Completed and Finalised times you got.
- If Beacon can't be reached, the page says why and offers **Try again**. The page also says so if you tick no columns, and no longer sits on *Loading* when it has no Beacon login.

### NITC Export

- **NITC Export, rebuilt.** The **Export (Filtered)** button on Beacon's NITC screen opens it in a new tab with the screen's filters. Same two reports, Activity List and Member List, with a cleaner layout that follows your computer's light or dark mode, and a header coloured by Beacon as in LAD. See the [NITC Export guide](https://lighthouse.ses.nsw.gov.au/guides/nitc/).
- **Preview before you download.** The page shows the report for the newest 10 tasks and how many tasks match. **Download CSV** then fetches every task, with a ring counting them and a **Cancel** button. Your report choice is remembered. See [Preview](https://lighthouse.ses.nsw.gov.au/guides/nitc/#preview).
- **Participants are written with their hours in square brackets and separated by semicolons**, e.g. *Alex Sample[2.5]; Sam Example[3]*, so a name with round brackets in it can't be mistaken for hours, and a spreadsheet can split the list on *;*. If a spreadsheet or Power Query step reads the old *Alex Sample(2.5) Sam Example(3)* format, it needs updating. See [Activity List columns](https://lighthouse.ses.nsw.gov.au/guides/nitc/#activity-list-columns).
- **The Member List has a TotalHours column**, puts hours from untagged tasks under **No tag** (they were left out before), lists the tags A to Z, and gives two members with the same name a row each (they were added together before). See [Member List columns](https://lighthouse.ses.nsw.gov.au/guides/nitc/#member-list-columns).
- **Times are right, in ISO 8601 format** (e.g. *2026-10-15T09:41:00+11:00*). The old export's times were 11 hours early in daylight saving (10 hours outside it), and in the long *Thu Oct 15 2026 09:41:00 GMT+1100 (…)* text. See [Hours and times](https://lighthouse.ses.nsw.gov.au/guides/nitc/#hours-and-times).
- Task names keep any *#* in them (it used to be removed), and a member with no sign-off time gets the task's end time instead of a nonsense number of hours.
- If Beacon can't be reached, or no tasks match, the page now says so, instead of doing nothing.

### CADence Simulated Exercise

- **Show simulated teams from a CADence training exercise.** On Train Beacon and Test Beacon, the Lighthouse menu has a new **CADence Simulated Exercise** page under **Community Projects**. Choose a running exercise there and its simulated vehicles and vessels take the place of real radio positions in every Lighthouse tab on that Beacon, until you switch back, the exercise ends or you close Chrome. In a group exercise, pick your headquarters: only teams assigned to it get its positions, so a team with the same callsign at another headquarters doesn't take them. See [Choosing an Exercise](https://lighthouse.ses.nsw.gov.au/guides/lad/simulated-exercises.html#choosing-an-exercise).
- **Exercise radio:** the page also has a link and a QR code for CADence's radio join page, so you can join the exercise radio from your phone and talk to the simulated teams. See [Exercise Radio](https://lighthouse.ses.nsw.gov.au/guides/lad/simulated-exercises.html#exercise-radio).
- **In LAD**, the simulated teams move on the map, match their Beacon teams and appear in Instant Task suggestions. A map alert shows while they're on, with a quick way back to real positions. When the exercise ends, LAD switches back to live asset locations and shows a banner with a link to choose another exercise. See [In LAD](https://lighthouse.ses.nsw.gov.au/guides/lad/simulated-exercises.html#in-lad).
- **On Beacon's own maps**, the Nearest Asset Locations map on a job shows the exercise's vehicles and vessels for the job's own headquarters, with a note under the map, and the situational awareness map gets a **Simulated Exercise Assets** layer. See [On Beacon's Job and Situational Awareness Pages](https://lighthouse.ses.nsw.gov.au/guides/lad/simulated-exercises.html#on-beacons-job-and-situational-awareness-pages).
- **A reminder in Beacon:** while an exercise is chosen, a **Simulated locations** pill next to the **Lighthouse** menu on every Beacon page says the locations Lighthouse shows aren't live. Click it to change or stop the exercise. See [Choosing an Exercise](https://lighthouse.ses.nsw.gov.au/guides/lad/simulated-exercises.html#choosing-an-exercise).
- The [privacy policy](https://lighthouse.ses.nsw.gov.au/privacy/#the-cadence-exercise-service) now covers the CADence exercise service: what Lighthouse sends to it, and what it keeps.

### Beacon incident page

- **Instant Category shows the incident's current category.** On an incident in Beacon, the **Instant Category** menu now checks the incident when you open it and shows its current category in bold, as **Instant Sector** does for sectors.

### Lighthouse Aided Dispatch (LAD)

#### Tasking and alerts

- **Work out an ETA from the drive time.** When setting a team En route or changing its ETA, click **Or the drive time** to use the road travel time from the team's asset, with how long ago the asset last reported its location. See [Drive time](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html#drive-time).
- **New alert: Arrived, not marked Onsite.** When a team is still *Tasked* or *Enroute* but its asset has been reported near the incident in the last 15 minutes, it's listed in a low-priority alert, as a reminder to set it to *Onsite*. Click a team in the alert to fly to its asset and open its popup. Turn it off, or change how close counts as arrived (200 m to start), under **Map markers** → **Asset markers** on the **Configuration** screen. See [Alerts](https://lighthouse.ses.nsw.gov.au/guides/lad/interface.html#alerts).
- **The green dashed line from a team's asset to an incident now shows its length**, e.g. *524 m* or *3.2 km*, on a label along the line. See [Incident Popup](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#incident-popup).

#### Teams

- **Search teams by member or asset.** The **Teams** search box now finds teams by member name or member number, and by the name, number plate or radio ID of the team's matched asset, as well as callsign. It suggests matches as you type, like the **Incidents** search. Searching no longer warns that the team you had open was "filtered out". See [Searching](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html#searching).
- **Member capabilities are hidden by default** in an expanded team, under a shorter **Members (count)** heading. Click the tags icon to show them. See [Toggle Member Capability](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html#toggle-member-capability).
- A team with no matching radio asset shows a car with a red no-entry badge in place of its **Focus on map** button. See [Team Row Actions](https://lighthouse.ses.nsw.gov.au/guides/lad/team-register.html#team-row-actions).
- Status, sector and task-team menus now close when you click anywhere else.

#### Tablets and layout

- **LAD works on tablets such as an iPad.** Buttons, dividers and close buttons are easier to hit with a finger, and a long press on the map opens its menu. Status menus open over the other list instead of being cut off at the edge of the one you're in, incident popups fit a narrow map, and the searches on the **Configuration** screen and elsewhere no longer drop letters as you type on an iPad. Desktop LAD is unchanged.
- **New Tabs layout: one list at a time, at full height.** Switch between **Teams** and **Incidents** with the tabs at the top of the side drawer. It's the starting layout on tablets. With the iPad in portrait, the map moves below the lists at full width; drag the divider between them to share the height. See [Layout](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#layout).
- **Simpler Layout settings.** The **Layout** tab of the **Configuration** screen now shows each layout as a picture to pick, with a **Map on the left** switch, instead of a card for every combination. See [Layout](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#layout).

#### Map layers

- **Layer presets: turn a set of map layers on or off with one click.** The **Layers** menu has a new **Presets** section under **On the map**. Lighthouse comes with **Weather** (BOM Severe Thunderstorm Cells and BOM Rain Radar Still), **Roads** (Transport NSW Cameras and Transport NSW Incidents) and **Boundaries** (Unit/Zone Boundaries Hybrid). Save the layers you have on as your own preset, and pin up to three presets as buttons on the map, grouped with the Layers button. See [Layer Presets](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#layer-presets).
- **Reorder and fade any map layer.** The new **Map layers** tab of the **Configuration** screen lists every map layer, each overlay on its own, instead of the five fixed groups that were under **Map markers**. Drag a layer or use the arrows to move it, use the slider to make it see-through (BOM Rain Radar Still now starts at 50%, so roads and boundaries show through), and turn it on or off with its switch. Search the list, or show only the layers on the map. Layers showing now are marked **On map**. To get there from the map, use the new button next to the search bar in the **Layers** menu. See [Map Layers](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#map-layers).
- **BOM Thunderstorm Tracking is now drawn above BOM Rain Radar Still** by default, so storm cells and their tracks aren't hidden under the rain. If you've already arranged your layers, use **Reset** on the Map layers tab to get the new order. See [Map Layers](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#map-layers).
- **BOM radar, satellite and lightning no longer tear or change between zoom levels.** BOM map layers used to be stretched out of place, by up to tens of kilometres when zoomed out, and the radar could show different scans side by side. All BOM layers now line up with the map, and radar, thunderstorm tracking, satellite and lightning load as one picture of the area you're looking at, so the whole map shows the same scan. **BOM Wind Barbs & Raster** and **BOM MSLP Contours** show the same forecast hour across the whole map. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **New BOM overlays:** **BOM Severe Thunderstorm Warning** (the warning areas), **BOM Severe Thunderstorm Cells** (the warned storm cells, which way they're heading and when), **BOM Volcanic Ash Advisory** and **BOM Sea Surface Temperature (°C)**. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **BOM radar, satellite, lightning and the thunderstorm layers now show their loading status** in the **Layers** menu, like the other overlays: a spinner while they load, and *failed* or *stale* if they don't. See [Overlay Loading Status](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-loading-status).
- **BOM Land Warnings now comes from BOM itself**, through Beacon, instead of a Queensland copy of the feed that is being shut down. The warnings are drawn in BOM's own colours, and clicking one no longer opens a popup. See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **The RainViewer radar playback bar no longer covers the map.** It's now a small **Radar** bar above the Legend showing play/pause, the frame time and how far behind the latest frame it is. Click it to open the slider, step buttons, speed and colour scale. Its opacity slider has moved to the **Map layers** tab (still 60% to start). See [Overlay Notes](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-notes).
- **The Layers menu fits smaller screens.** Instead of every group side by side, it has a list of sections down the left: **Basemap**, **On the map** and each group of overlays, with a count of how many layers are on in each. It sizes itself to the map, so it no longer runs off the edge or under the Legend, and on a narrow map the sections become a row of buttons. Basemaps are now pictures to pick from in the **Basemap** section, and search finds basemaps as well as overlays. See [Layers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#layers).

#### Map markers

- **The pulsing ring on New incidents and the marching ring on Active incidents now move with their marker.** They used to stay behind for a moment when markers gathered into a cluster or spread out of one, and could go missing until the next zoom. See [Incident Clustering](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#incident-clustering).
- With clustering turned off, an incident that drops off the list now disappears from the map too.
- **Breadcrumb trails show which way the asset went**, with a small arrow along each stretch, so a trail is no longer mistaken for the line of a spread-out marker. See [Asset Breadcrumb Trails](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#asset-breadcrumb-trails).

#### Configuration and performance

- **Restore Defaults lets you choose what to reset.** It lists Configuration settings, Layout, Map layers, Layer presets, Collaborative layer subscriptions and Asset trails, with the first three ticked. It also no longer clears settings for other Lighthouse pages: before, it wiped the Radio Console's quick messages and callsign checks, the Statistics chart layout and the export choices too. See [Restoring Default Settings](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#restoring-default-settings).
- **Performance improvements** for LAD left open for a long time.

### All Lighthouse pages

- Lighthouse pages now only open from Beacon, and say **Open this page from Beacon** otherwise.
- On the Incident Statistics, Incident Summary, Incident Export and NITC Export pages, the footer stays at the bottom of the window instead of sitting partway up a short page.

## LAD arrival times, overlay status and street zoom

*26 October 2026 · [v2026.10.26](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.10.26)*

### Lighthouse Aided Dispatch (LAD)

#### Arrival times and the status menu

- **See when teams will arrive and finish.** When a team is En-Route with an ETA, or On-Site with an ETC, LAD counts down to it in the Team Register, the Incident Register, expanded teams and incidents, the map popups and the incident hover tooltip. Blue is on track, amber is due within 5 minutes and red is overdue. Hover over a countdown to see the clock time. See [Arrival and Completion Times](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html#arrival-and-completion-times).
- **New alert: Teams overdue on ETA/ETC.** Lists teams that are 5 minutes or more past their ETA or ETC. Click a team to jump to it. See [Alerts](https://lighthouse.ses.nsw.gov.au/guides/lad/interface.html#alerts).
- A team's ETA and ETC now update in LAD when they're changed in Beacon. Before, LAD kept showing the time from when the tasking first loaded.
- **A clearer status menu.** A tasking's status menu now shows its progress, leads with the next step, and lists skip-aheads (including Complete) and Call off / Remove tasking separately. See [Tasking Status](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html#tasking-status).
- **Change a team's ETA or ETC without changing its status.** Click **Change** next to the ETA or ETC in the status menu, add time with the +5 to +60 buttons (each click adds on) or type a time, and save. The team's En route or On site time stays the same. See [Changing the ETA or ETC](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html#changing-the-eta-or-etc).
- **Correct an earlier status on purpose.** Setting a tasking back, e.g. On site to En route, is now under **Correct an earlier status…**, shows which status times Beacon will clear, and needs a tick to confirm. See [Correcting an Earlier Status](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html#correcting-an-earlier-status).
- **Call off is only offered when Beacon will accept it.** LAD now uses the same rule as Beacon's own screens, so it no longer offers Call off for a team that has been on site (unless corrected back to En route) or Off site. If Beacon still refuses a status change, call off or remove, LAD now shows Beacon's reason instead of failing silently.

#### Map

- The Layers menu now shows whether each overlay loaded. A spinner shows while it loads, then the number of items it put on the map, *Nothing to show right now* if it loaded empty, or **failed** with the reason and a **Retry** link. Before, an overlay that failed looked the same as one with nothing to show. See [Overlay Loading Status](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlay-loading-status).
- If an overlay loaded but a later refresh fails, it keeps showing what it last loaded and is marked **stale** with the time of that data.
- The Layers button shows a spinner while overlays load and a red number when any have failed, so you can see problems with the menu closed, including overlays switched on from your last session.
- **BOM Land Warnings now shows thunderstorm warnings.** Their areas were never drawn before, because LAD asked the BOM service for details it doesn't have.
- **Double-click an incident's address to zoom in to street level.** A single click still focuses the map on the incident and opens its popup. A double-click goes on to street level, so you can see the exact location. This also works on the zoom button in an expanded team's taskings. See [Incident Register](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html).
- The **Transport NSW Incidents** overlay now also shows road closures and hazards reported by local councils, such as regional road closures and flooded causeways. Their popups are titled *Council Report*. The separate **Transport NSW Council Reports** overlay has been folded into it. See [Clickable Overlay Markers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#clickable-overlay-markers).
- Transport NSW incident markers use the same icons as Live Traffic NSW, so flooding, fire, bad weather, and snow and ice each have their own icon instead of the general hazard icon.
- Closed or affected stretches of road are drawn on the map as coloured lines, and affected areas as shaded areas, as on Live Traffic NSW. Click one for the incident's details.
- Transport NSW incident popups no longer show *Speed Limit: -1 km/h* or a list of *Unknown* fields. They show only the details the report includes, the way Live Traffic NSW does, and the speed limit appears in the advice only when it has been reduced. Popups also say who reported the incident, and council reports include the council's contact details.
- If you use a basemap other than Esri Topographic, the map no longer loads Esri Topographic underneath it as well. Panning and zooming download fewer map tiles, so the map is quicker on slow connections. If you use Esri Topographic, nothing changes.
- You can still zoom in as far as before on Esri Dark.
- Panning back and forth over the same area shows fewer grey squares, because the map keeps more of the surrounding map tiles loaded.
- Dragging the map onto new ground shows fewer grey squares too, because the map loads a row of tiles just past each edge before you get there. This is turned off on slow connections and when Chrome's data saving is on, so it doesn't use extra data there. It doesn't apply to the NSW Vector basemap.

#### Incidents and teams

- The photo icon on incident rows shows again for every incident with photos. A Beacon change meant it only appeared on incidents that had a team tasked, and not always then.
- The photo icon now turns blue when you hover over it, so it's clear you can click it to view the photos.
- LAD makes fewer requests to Beacon each time it refreshes incidents.
- Spotlight no longer matches incidents by sector name.
- Clicking a tasked team in an incident's popup now opens that team in the Team Register even if it has no tracked vehicle or radio. Before, nothing happened. See [Incident Popup Actions](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#incident-popup-actions).

#### Radio and ops logs

- If Beacon returns an error when a radio or ops log changes a team's status or tasks a team, LAD now checks whether the change went through anyway. If it did, the log entry is saved as normal. Before, the dialog reported a failure and didn't save the log, and submitting again was refused by Beacon. See [Changing the Team's Status](https://lighthouse.ses.nsw.gov.au/guides/lad/logs-and-messages.html#changing-the-teams-status).
- When a status change or tasking from a log does fail, the dialog shows Beacon's reason followed by *Try again*.

### NITC Export and Advanced Export

- NITC Export and Advanced Export CSV files no longer break when a field contains quotation marks or line breaks, so they open correctly in Excel and import into ArcGIS. Line breaks within a field become spaces.

## LAD radio log status changes and Spotlight commands

*21 October 2026 · [v2026.10.20](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.10.20)*

### Lighthouse Aided Dispatch (LAD)

#### Radio and ops logs

- **Change a team's status from a radio log.** When a radio or ops log's **Incident** and **Team** fields point at a team tasked to that incident (straight away when you open **Radio Log** from a tasking, or once you fill them in), the bottom of the dialog shows the team's current status with an **update to** menu. The new status is only set when you click **Submit**, and the log entry is only saved if the status change worked. If it doesn't, the dialog explains why and nothing is logged. See [Changing the Team's Status](https://lighthouse.ses.nsw.gov.au/guides/lad/logs-and-messages.html#changing-the-teams-status).
- **Task a team from a radio or ops log.** If the team in the log isn't tasked to the incident, choose **Task Team** or **Task Team & SMS** at the bottom of the dialog. The team is tasked when you click **Submit**, before the log entry is saved, and **Task Team & SMS** opens Send SMS once the dialog closes. See [Tasking the Team from a Log](https://lighthouse.ses.nsw.gov.au/guides/lad/logs-and-messages.html#tasking-the-team-from-a-log).
- **Radio Log on teams and taskings, and the Spotlight `radio` command, open the full dialog.** It now uses the same dialog as New Ops Log, with the *Radio* tag already selected, so you can add other tags. The incident, team and subject are filled in for you. See [New Radio Log](https://lighthouse.ses.nsw.gov.au/guides/lad/logs-and-messages.html#new-radio-log).
- If a log entry fails to save, the **Submit** button no longer stays stuck on *Submitting…*.
- In dark mode, selected tags in the New Ops Log and New Radio Log dialogs are readable.

#### Spotlight

- **SMS a team from Spotlight.** Type `msg` and a team's callsign, then press Enter to open the Send SMS dialog for that team. See [SMS Team command](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html#sms-team-command--msg).
- **Call off a team from Spotlight.** Type `calloff` with a team and an incident, in either order, then press Enter and give a reason. Only taskings that can be called off are offered. See [Call Off command](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html#call-off-command--calloff).
- **Spotlight help.** Click the **?** button in Spotlight, or type `?`, to see all the commands, what you can search for and the keyboard shortcuts. Click a command to start it. See [Spotlight](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html).
- The Spotlight `radio` command now lists teams when you type the incident before the team.

#### Map

- The *SES Unit Locations* overlay is now called *SES Units*, and its popup has a cleaner layout. Long contact details no longer spill out of the popup, and the unit's status now shows correctly: it always said *Not Monitoring* before. Units with a hyphen in their name, such as Waverley-Woollahra, now load their details. See [Overlays](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlays).

## LAD map and dark mode fixes

*15 October 2026 · [v2026.10.14](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.10.14)*

### Lighthouse Aided Dispatch (LAD)

- **Clicking an incident in an alert works when the Incidents layer is hidden.** The map turns the layer back on, zooms to the incident and opens its popup. This also applies to Spotlight. See [Overlays](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#overlays).
- Hiding the **Incidents** layer now also hides the unacknowledged and Active rings, and rescue markers when they aren't clustered. Before, these stayed on the map.
- The Active ring follows the shape of the incident marker (square, diamond, triangle and so on) instead of always being a circle. See [Incident Status on Markers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#incident-status-on-markers).
- **Incidents with no GPS location can't be zoomed to.** The address in the Incident Register is shown in italics and can't be clicked, and a tasking's **Focus on map** button is greyed out. Hover over either to see why. Incidents with no address or GPS location show *No location* instead of "null, null". See [Incident Register](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html).
- In dark mode, statuses that a tasking or incident can't change to are greyed out in the status menus, the **En route** and **On site** tasking statuses are readable, and boundary and FRAO labels on the map are dark again.

## LAD user guide reorganised, with search

*14 October 2026*

### LAD user guide

- **The LAD user guide has been reorganised** so it follows the order you'd use LAD: getting started, the interface, the map and registers, then tasking, logs and messages. Configuration is now a reference page at the end. See the [LAD User Guide](https://lighthouse.ses.nsw.gov.au/guides/lad/).
- Topics that were split across pages now have one page each: [Assets & Radio Tracking](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html), [Tasking Teams](https://lighthouse.ses.nsw.gov.au/guides/lad/tasking.html), [Logs & Messages](https://lighthouse.ses.nsw.gov.au/guides/lad/logs-and-messages.html) and [Spotlight](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html). ICEMS is now part of the [Incident Register](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html#icems) page. Old links still take you to the right section.
- **Search the guide.** Type in the search box at the top of the guide's sidebar (or press <kbd>/</kbd>) and matching sections are listed as you type. Pick one to jump to it, with your search words highlighted.

## LAD capability codes, marker spreading and trails

*12 October 2026 · [v2026.10.12](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.10.12)*

### Lighthouse Aided Dispatch (LAD)

- **Capability codes on asset markers.** Every asset marker shows a short code for its capability, such as HRV (Heavy Rescue), MSV (Medium Storm) or CFR, so capabilities with similar colours can be told apart. Vessels show their class: VC1 to VC4, or VES if the class isn't known. The map legend lists every code, and you can turn the codes off under **Asset markers**. See [Capability Codes](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#capability-codes).
- More capabilities have their own colour and code, including High Clearance, Support, Cell on Wheels, General Land Rescue and Corporate Command. Vessels whose capability is their class now show as vessels, and assets with an unknown capability are grey instead of Command blue.
- **Find any asset from Spotlight.** Type `find` and part of a callsign, PSN ID or satellite ID to list matching assets, then press Enter to zoom to one. See [Spotlight Commands](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html#spotlight-commands).
- The Trackable Assets Library can be filtered by **Capability**. See [Trackable Assets Library](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#trackable-assets-library).
- **Breadcrumb trails.** While an asset's popup is open, a fading line through its recent positions shows where it has come from. Change the trail length (30 minutes by default) or turn it off under **Asset markers**. See [Asset Breadcrumb Trails](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#asset-breadcrumb-trails).
- **Overlapping asset markers spread out.** When zoomed in to street level, asset markers that would sit on top of each other swing around the vehicle's position so each one can be seen and clicked. Where there isn't room, a marker moves out on a line back to a dot where the vehicle is. See [Overlapping Asset Markers](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#overlapping-asset-markers).
- The asset marker whose popup is open is drawn on top and highlighted, and its popup opens over the marker rather than beside it.
- The **Map markers** settings are grouped into **Incident markers**, **Asset markers** and **All markers** sections. Under **Asset markers** you can turn the spreading off, choose the zoom level it starts at, and stop markers moving out on lines. See [Asset Markers](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#asset-markers).
- Panning the map stays smooth with many asset markers shown, including after zooming out and back in.
- Asset markers now point exactly at the vehicle's position (they sat a few pixels low).
- A marker that has to move aside keeps its side when you zoom a step, and swings round the far side of a parked vehicle instead of over it.
- The asset icons in the map legend are all the same pin shape again.
- The section arrows in the Configuration tabs are visible in dark mode.

## LAD satellite trackers and asset library

*7 October 2026 · [v2026.10.07.1](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.10.07.1)*

### Lighthouse Aided Dispatch (LAD)

- **Satellite-tracked assets.** Assets located by a satellite tracker show a satellite icon next to their last-seen time, crossed out if the tracker isn't active. The asset popup and the Trackable Assets Library show the tracker's class, status and battery. See [Satellite-Tracked Assets](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#satellite-tracked-assets).
- **Show an asset on the map from the Trackable Assets Library.** Each entry has a **Show on map** button that focuses the map on the asset and opens its popup, turning on the asset layer it needs. See [Showing an Asset on the Map](https://lighthouse.ses.nsw.gov.au/guides/lad/assets.html#showing-an-asset-on-the-map).
- The Trackable Assets Library can be filtered by **Type** and by location **Source** (satellite tracker or PSN radio), and searched by satellite ID.
- The Trackable Assets Library can also be opened from the bottom of the [Configuration](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html) tabs.

## LAD "In map view" filter and a user guide

*6 October 2026 · [v2026.10.06](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.10.06)*

### Lighthouse Aided Dispatch (LAD)

- **In map view filter.** The Team and Incident registers have a new **Toggle In Map View** button that lists only the teams or incidents inside the area you're looking at on the map. The register header shows how many are in view out of the total. See [Listing Only What's in the Map View](https://lighthouse.ses.nsw.gov.au/guides/lad/interface.html#listing-only-whats-in-the-map-view).
- The **Resolve** and job status buttons stay greyed out until you've entered the required text, so you can't submit an empty note by mistake.
- Tidier ops log cards on the timeline. The Important and Action Required flags and the Resolve button now sit together on one row.
- The rain radar legend and playback controls are readable in dark mode.

### LAD user guide

- **The LAD user guide is online** at [lighthouse.ses.nsw.gov.au/guides/lad](https://lighthouse.ses.nsw.gov.au/guides/lad/). It's based on the v1.6 Learner Guide and can be printed or saved as a PDF. Open it from the new **User guide** link at the bottom of the [Configuration](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html) tabs.

## LAD action-required tags on load

*1 October 2026 · [v2026.10.01](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.10.01)*

### Lighthouse Aided Dispatch (LAD)

- Action-required badges now show as soon as the page loads, rather than only after you expand an incident.

## LAD hover popups show more at a glance

*25–26 September 2026 · [v2026.09.25.1](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.09.25.1), [v2026.09.26](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.09.26)*

### Lighthouse Aided Dispatch (LAD)

- The incident hover popup on the map adds the situation on scene, every ICEMS agency involved (with its status) and any outstanding action-required tags. See [Hovering over an Incident](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#hovering-over-an-incident).
- Incidents with outstanding *action required* notes show a thumbtack with a count under the incident ID, in the register and in the map popup. Repeated action tags are grouped with a count, e.g. *Further Action Required ×2*. See [Incident Register](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html).
- The Team filters in Configuration are now ordered Status, Type, Tasking Status.
- Fixed the HQ search list on the Data tab opening behind other controls.

## A reworked LAD

*24 September 2026 · [v2026.09.24](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.09.24)*

### Lighthouse Aided Dispatch (LAD)

- **Configuration has been reorganised** into sections down the left, starting on a new **Data** tab. See [Configuration](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html).
- **Light, Dark or Auto theme** in the Appearance tab.
- **Incident markers show the job status**, and hovering over a marker shows a summary popup. See [Incident status on markers](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#incident-status-on-markers).
- **Reworked incident photo viewer** with thumbnails, zoom to actual size, pan, rotate, download and open in a new tab. See [Incident Photos](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html#incident-photos).
- **Resolve action-required notes** from the incident timeline, and the action-required alert bars jump to the matching timeline entry. See [Resolving notes](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html#action-required-tags--resolving-notes).
- With Live Updates on, each register's **Refresh Data** button flashes when Beacon pushes a change. See [Register Controls](https://lighthouse.ses.nsw.gov.au/guides/lad/interface.html#register-controls).
- If there's no Beacon remote tab to open a page in, LAD explains why and offers to open it in a new window. See [Opening pages in the Remote Tab](https://lighthouse.ses.nsw.gov.au/guides/lad/getting-started.html#opening-pages-in-the-remote-tab).
- New team type filter, and a configurable hotkey for Spotlight Search.
- Fixes: the map slowing down over long sessions, map popups not panning into view, the Assigned Sector dropdown, and a cramped call-off reason popup.

### Beacon Create Team and Team Edit pages

- The **Recent Activations** panel is on the Team Edit page too, and its load button is easier to find.

## Recent myAvailability activations on Create Team

*1 September 2026 · [v2026.09.01](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.09.01)*

### Beacon Create Team page

- The Create Team page has a **Recent myAvailability Activation Requests** panel. It lists recent activations for the team's unit so you can add responders straight from them.

### myAvailability

- myAvailability wording is now consistent across Lighthouse.

## myAvailability on the job page and live updates in LAD

*22 August 2026 · [v2026.08.22](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.08.22)*

### Beacon incident page

- **myAvailability gems on the job page.** Colour-coded counts (Activation Accepted, Available, Conditional, Unavailable, Unset) appear under the Incident Details header. A **Create Team** action builds a team from the responders.

### Lighthouse Aided Dispatch (LAD)

- **LAD live updates.** LAD now updates as soon as Beacon reports a change, instead of waiting for the next refresh. See [Live Updates](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#live-updates).
- LAD highlights FR-1 incidents, and rows slide in and out as teams and incidents change.

## Collaborative map layers in LAD

*11 August 2026 · [v2026.08.11.1](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.08.11.1)*

### Lighthouse Aided Dispatch (LAD)

- **Collaborative map layers.** Create a shared layer for an HQ or event, drop markers on it and comment on them. Owners and moderators control who can edit, delete or comment. See [Collaborative Map Layer](https://lighthouse.ses.nsw.gov.au/guides/lad/situation-map.html#collaborative-map-layers).
- Fixed map popups appearing behind markers, SMS recipients from contact groups, and the BMB unit's HQ location.

### All Lighthouse pages

- Security updates to third-party libraries.

## LAD maintenance

*June – July 2026 · [v2026.06.26](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.06.26) to [v2026.07.13](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.07.13)*

### Lighthouse Aided Dispatch (LAD)

- Fixed the sort order of incident types and the width of the alerts overlay.
- Moved the Copmanhurst unit to its new location.
- Small UI fixes and security updates.

## LAD layout presets

*24 April – 11 May 2026 · [v2026.04.24](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.04.24), [v2026.05.11.02](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.05.11.02)*

### Lighthouse Aided Dispatch (LAD)

- **Layout presets.** Pick a screen layout for LAD, switch between them, and LAD remembers your choice. See [Layout](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#layout).
- A map settings button, and improvements to the minimap and basemap.
- Hover over a team member to see their capabilities.

## Instant Task suggestions and ICEMS agency status

*March 2026 · [v2026.03.06](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.03.06) to [v2026.03.26](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.03.26)*

### Lighthouse Aided Dispatch (LAD)

- **Instant Task suggestions** suggest a team when you task an incident, based on distance and current tasking count. See [Instant Task Suggestions](https://lighthouse.ses.nsw.gov.au/guides/lad/configuration.html#instant-task-suggestions).
- **ICEMS** messages are handled in LAD, with each agency's status shown. See [ICEMS](https://lighthouse.ses.nsw.gov.au/guides/lad/incident-register.html#icems).
- **Dark mode**, incident marker clustering, distance tools and **Create Incident at Location** on the map.
- About 30 new map layers, including NSW Declared Dams.
- The alerts panel can be collapsed, and incident cards show how long ago they were refreshed.
- Much faster loading and refreshing when there are lots of incidents.

## LAD Spotlight, map tools and new layers

*February 2026 · [v2026.02.03](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.02.03) to [v2026.02.14](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.02.14)*

### Lighthouse Aided Dispatch (LAD)

- **Spotlight search** (with commands) and new map tools in LAD. See [Spotlight Menu](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html#spotlight-menu).
- New map layers: BOM warnings, rain radar, WaterNSW areas and EPA sites, and power network boundaries.
- The Trackable Assets Library is sorted alphabetically, and asset matching prefers vehicles over portable radios.

### All Lighthouse pages

- Lighthouse location services moved to Amazon Location Service.

### Beacon incident pages

- The asbestos register check has been removed because the register is being shut down.

## LAD is here

*January 2026 · [v2026.01.02.01](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.01.02.01) to [v2026.01.22.01](https://github.com/NSWSESMembers/Lighthouse/releases/tag/v2026.01.22.01)*

### Lighthouse Aided Dispatch (LAD)

- **Lighthouse Aided Dispatch (LAD)** is a tasking dashboard for tracking and coordinating teams and incidents during events of any size. Open it from the Lighthouse menu in Beacon. See the [LAD user guide](https://lighthouse.ses.nsw.gov.au/guides/lad/).
- Incident photos in LAD.

### Beacon incident page and map

- Left/right arrow keys in the job photo carousel.
- New power and aircraft layers on the situational awareness map, and updated cluster boundaries.

## 2025

- **22 September** — Fixed the Blue Mountains cluster.
- **1 August** — Fixed the activated status in myAvailability report downloads.
- **29 July** — Removed the postcode lookup now that Beacon shows postcodes itself.
- **1 July** — myAvailability *activate with changes*. Fixed radio locations not loading, and Team Summary not loading in Edge.
- **19 June** — New myAvailability reports, member downloads for out-of-area activation requests, and the nearest HQ by road when creating an incident.
- **9 March** — Fixed zones showing as State on the Job Statistics page.
- **23 January** — Hotkey to open the radio log.

## 2024

- **11 December** — Removed T+ from messages, now that Beacon does it.
- **14 November** — Updated unit codes and clusters for units that changed.
- **23 February** — Fixed the NITC export for events with a `#` in the name.
- **9 February** — Added the Blue Mountains East and West units.
- **29 January** — Added missing rescue tags to the Job Summary.

## 2023

- **December** — myAvailability support.
- **August** — Vehicle telematics data, dynamic banners, and progress shown while Instant Task runs.
- **13 July** — Forward a message from the job page, a nearest-rescue-unit display for every rescue job type when creating a job, and groundwork for message templates.
- **11 May** — Fixes to the situational awareness map, the Create Team page and the NITC export.

## 2022

- **16 March** — An *HQ Filtered Asset Locations* layer on the situational awareness map. Markers are coloured by asset type (blue command, red rescue, orange storm, yellow bus, brown state pool, purple general purpose) and follow the map's HQ filter. Also an updated LHQ location dataset.
- **1 March** — Rescue categories on the Job Advanced Export and Job Statistics pages.
- **February** — **Asset Locations** on the job page: the nearest vehicles to a job with distance, bearing, talkgroup and last update, plus driving routes you can drag to re-route. Three map modes (*All*, *Active Only* and *Filtered Only*), a refresh button and a centre-on-job button.
