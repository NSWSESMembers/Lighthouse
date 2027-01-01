---
title: Spotlight
description: Search LAD and run commands from the keyboard.
nav_order: 1
icon: search
---

Press <kbd>Ctrl</kbd> + <kbd>K</kbd> (<kbd>⌘</kbd> + <kbd>K</kbd> on a Mac) anywhere in LAD to open Spotlight.

## Search

Type what you know, then press <kbd>Enter</kbd> to go to the highlighted result.

- **Incidents:** ID, type, status, HQ, LGA, address, tags, situation on scene, caller or contact.
- **Teams:** callsign, HQ, team leader or members.

Spotlight only searches the incidents and teams in your LAD filters.

## Commands

| Type | To | Example |
| --- | --- | --- |
| `task` *team* *incident* | Task a team | `task DEM01 1206` |
| `radio` *team and/or incident* | Create a radio log | `radio DEM01` |
| `log` *incident* | Create an ops log | `log 1206` |
| `msg` *team* | Send an SMS to a team | `msg DEM01` |
| `enroute` *team* *incident* *mins* | Set En route, with optional ETA | `enroute DEM01 1206 20` |
| `onsite` *team* *incident* *mins* | Set On site, with optional ETC | `onsite DEM01 1206 45` |
| `offsite` *team* *incident* | Set Off site | `offsite DEM01 1206` |
| `complete` *team* *incident* | Complete the tasking in Beacon | `complete DEM01 1206` |
| `calloff` *team* *incident* | Call off a team that is Tasked or En route | `calloff DEM01 1206` |
| `find` *asset* | Zoom to any asset by callsign, PSN ID or satellite ID | `find DEM01` |

Team and incident can go in either order. Each one turns green when it's matched, then press <kbd>Enter</kbd>.

- **`enroute`, `onsite` and `offsite` are sent to Beacon straight away**, so check the highlighted row first. Going back a status takes <kbd>Enter</kbd> twice.
- **`task` is also immediate:** <kbd>Enter</kbd> tasks, or press <kbd>↓</kbd> first for **Task & SMS**.
- Every other command opens a form or Beacon screen for you to finish.
- **Several at once:** separate with commas. `task DEM01,DEM02 1206,1207` tasks both teams to both incidents. `enroute`, `onsite`, `offsite` and `calloff` take several teams on one incident; `complete` takes one team.
- **Radio log afterwards:** end `task` or a status command with `? radio`, such as `enroute DEM01 1206 20 ? radio`.

![Spotlight with the team and incident both matched in green](../lad/images/spotlight-task-3.png)

## Keys

| Key | What it does |
| --- | --- |
| <kbd>↑</kbd> <kbd>↓</kbd> | Move through the results |
| <kbd>Enter</kbd> | Open the result, pick it for a command, or run the command |
| <kbd>Esc</kbd> | Close Spotlight |
| <kbd>?</kbd> | List every command (in an empty search box) |

## If it doesn't match

- **Too many results:** type more, or pick one from the list.
- **Address in a command:** put it in quotes, such as `log "12 smith"`.
- **Part of a word:** start from its beginning. `smi` finds Smith, `mith` doesn't. Numbers match anywhere.
- **Incident or team missing:** check your LAD filters.

More detail: [Spotlight in the LAD User Guide](https://lighthouse.ses.nsw.gov.au/guides/lad/spotlight.html).
