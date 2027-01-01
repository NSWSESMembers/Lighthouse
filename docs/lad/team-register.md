---
title: Team Register
nav_order: 5
---

# Team Register

The Team Register is in the top left of LAD. It lists all filtered teams. Each row displays:

- Callsign
- Status, with a pill showing how many whole hours the team has been in it, e.g. **<1h** or **3h**. For **Activated** teams it turns yellow at 10 hours and red at 12. Hover over it to see when the status started.
- HQ (assigned HQ)
- Tasking: current active taskings (Tasked, Enroute, Onsite and Offsite), with the team's soonest [ETA or ETC](tasking.md#arrival-and-completion-times) underneath
- Members: the team leader and how many others are on the team, e.g. Alex Nguyen + 4

Sort by Callsign, Status, HQ or Tasking by clicking the column heading; click again to swap between ascending and descending. The order updates as teams change, so a team moves when its status or number of taskings changes.

![Team Register with a white, green, yellow and red row](images/team-register.png)

If a team can't be matched to a radio asset, a car icon with a red no-entry badge <img class="icon" src="images/icon-unmatched-team.png" alt="Unmatched" height="24"> takes the place of its **Focus on map** button. See [Setting up a Team for Radio Tracking](assets.md#setting-up-a-team-for-radio-tracking).

## Row Colours

Each row's background colour shows the team's current tasking load, so you can quickly spot teams that are (or will soon be) available, teams that may be overloaded, or teams yet to complete their taskings in Beacon:

| Colour | Active taskings |
| --- | --- |
| White (dark grey in dark mode) | None |
| Green | 1–2 |
| Yellow | 3 |
| Red | 4 or more |

These are the defaults. To change how many taskings each colour starts from, use **Team row colours** in the [Appearance](configuration.md#appearance) settings.

> **Note:** The task count includes taskings to incidents outside your LAD incident filters (e.g. local storm incidents when your filter is set to flood rescues only).

## Searching

Type in the **Search teams…** box above the register to list only matching teams. It matches anywhere in the callsign (e.g. `n13` finds BAN13) or in the name, number plate or radio ID of an asset matched to the team, and the start of a team member's first or last name, or their member number. Each word you type has to match, so `ban alex` finds BAN teams with an Alex in them. Suggestions (callsigns, members, assets and plates) appear as you type: use the arrow keys and <kbd>Enter</kbd>, or click one, to fill it in, and <kbd>Esc</kbd> to close the list. Click **×** to clear the search.

The search only narrows what's shown within your LAD team filters. [Spotlight](spotlight.md) also searches teams (including by HQ) and takes you straight to the one you pick.

## Team Row Actions

Every team row has four action buttons, whether or not the team is expanded:

![Team row action buttons](images/team-row-actions.png)

- **Radio Log**: opens [New Radio Log](logs-and-messages.md#new-radio-log) with the team filled in. The log isn't attached to an incident.
- **Message Team**: opens [Send SMS](logs-and-messages.md#send-sms) with the team members as recipients. Greyed out if the team has no members.
- **Open in Remote Tab**: opens the team's edit page in the Beacon [remote tab](getting-started.md#remote-beacon-tab), e.g. to change the team's name or members.
- **Focus on map**: focuses the Situation Map on the team's radio location. If no radios are matched, the button is replaced by a car with a red no-entry badge <img class="icon" src="images/icon-unmatched-team.png" alt="Unmatched" height="16">.
  - If multiple radios are matched, the button shows the count <img class="icon" src="images/icon-multiple-radios.png" alt="2" height="16"> and toggles between them on each click.
  - If one radio is matched to multiple teams, a yellow group icon <img class="icon" src="images/icon-shared-radio.png" alt="Shared radio" height="16"> is shown.

## Expanded Team Details

Click anywhere on a team row (or the **+** at its left) to expand it; click again to collapse it. Expanding a team reloads its details and taskings from Beacon. Everything in this section is only shown once a team is expanded:

- [Team Members](#team-members), including the team leader
- [Team Capabilities](#team-capabilities), how many members hold each one
- [Matched Assets](#matched-assets), the radios and satellite trackers tracked against the team
- [Team Taskings](#team-taskings), with actions for each tasking
- [Team History](#team-history), a button under Matched Assets

To collapse every team at once, use the **collapse all** button in the [register controls](interface.md#register-controls).

![Expanded team details](images/team-expanded.png)

### Team Members

The expanded view lists the team's members, including the team leader.

#### Toggle Member Capability

Show or hide member capabilities with the tags icon to the right of the **Members** heading. Hidden by default; LAD remembers your choice.

![Member capability toggle](images/team-member-capability-toggle.png)

### Team Capabilities

The **Team Capabilities** box across the top of the expanded view counts how many of the team's members hold each capability, such as **2 Storm Heights**, so you can see what a team can do without opening each member. Each member is counted at their highest level. A count labelled **only**, such as **1 Storm Ground only**, is the members at just that level, so anyone with Storm Heights isn't included in it even if they also hold Storm Ground.

This applies to Storm Ground and Heights, Chainsaw L1 and L2, FR Land Based and FR On Water or FR In Water, Boat Operator and FR On Water, High Clearance Vehicle levels, Driver levels, Job Ready, Field Foundations and Field Operator, and the Beacon access levels. Anyone with a technical capability, such as a storm, chainsaw, rescue or land search accreditation, isn't counted under Field Operator, Field Foundations or Job Ready. Driver levels are also counted at the highest level, but aren't labelled **only**. All other capabilities are counted separately, including FR On Water and FR In Water.

Click **Team Capabilities** to collapse the box, and again to open it. LAD remembers your choice for every team, including after a reload.

### Matched Assets

The bottom left of the expanded view lists each matched radio or satellite tracker. Click one to zoom to it on the Situation Map.

Which assets are matched depends on the team's name. See [Assets & Radio Tracking](assets.md#setting-up-a-team-for-radio-tracking).

### Default Asset

When a team has more than one matched asset, a star shows next to each one. The gold star marks the team's **default asset**, which LAD uses as the team's location for:

- [Instant Task](tasking.md#instant-task) distances, bearings and [suggestions](tasking.md#instant-task-suggestions)
- routes and distance lines from the team to an incident
- the team's **Zoom to** button

A team with only one matched asset has no stars, and that asset is always used.

- Until someone chooses one, the default is the first asset in the list.
- Click a faded star to make that asset the default. Click the gold star to clear the choice and go back to the first asset.
- The choice is shared with all LAD users. Other browsers pick it up when they next refresh their asset data.
- An asset can be the chosen default for only one team. Choosing it for another team clears it from the first.

The team's **Zoom to** button flies to the default asset first. Click it again while that asset's popup is open to move on to the team's other matched assets in turn. [In Map View](interface.md#listing-only-whats-in-the-map-view) still uses all of a team's matched assets.

### Team History

Click **Team History**, under Matched Assets, to see everything Beacon has recorded for the team, such as when it was activated, who was added to it and what it was tasked to. Entries are listed newest first, each with the time and who made it. While the dialog is open it checks Beacon for new entries every 30 seconds.

![Team History](images/team-history.png)

### Team Taskings

The **Taskings** list in the expanded view shows the incidents tasked to the team that match your **Tasking Status** filter (by default Tasked, Enroute, Onsite and Offsite), including incidents outside your incident filter. If the team has taskings outside your filters, a **(x hidden)** count appears next to the **Taskings** heading.

#### Refresh

Click **Refresh** to reload the team's tasking details.

![Refresh button](images/team-taskings-refresh.png)

#### Reordering Taskings

1. Click the reorder button to enter reordering mode.

   ![Reorder button](images/team-taskings-reorder.png)

2. Use the up and down arrows next to each tasking to change the order.

   ![Reordering taskings](images/reorder-taskings.png)

3. Click **Save** to confirm, or **Cancel** to discard your changes.

   ![Save or cancel the new order](images/reorder-save.png)

#### Team Tasking Actions

Each tasking in the list has four actions:

- **Radio Log** (against the incident): opens [New Radio Log](logs-and-messages.md#new-radio-log) with the incident and team filled in. You can also [change the team's status](logs-and-messages.md#changing-the-teams-status) when you submit.
- **Message Team** (against the incident): opens [Send SMS](logs-and-messages.md#send-sms) with the team members as recipients, associated with the incident.
- **Open Incident in Remote Tab**: opens the incident in the Beacon remote tab.
- **Focus on map**: focuses the Situation Map on the incident if it is geocoded and within your incident filters. Greyed out if the incident is outside your filters or has no GPS location (it won't be on the map).

![Team tasking actions](images/team-tasking-actions.png)

#### Tasking Status

Click a tasking's status to change it, e.g. to *En-Route* or *On-Site*. See [Tasking Status](tasking.md#tasking-status).
