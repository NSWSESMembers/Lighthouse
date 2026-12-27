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
| `radio` *team* *incident* | Create a radio log | `radio DEM01 1206` |
| `log` *incident* | Create an ops log | `log 1206` |
| `msg` *team* | Send an SMS to a team | `msg DEM01` |
| `calloff` *team* *incident* | Call off a team that is Tasked or En route | `calloff DEM01 1206` |
| `find` *asset* | Zoom to any asset by callsign, PSN ID or satellite ID | `find DEM01` |

Team and incident can go in either order. Each one turns green when it's matched. Press <kbd>Enter</kbd> once everything is green to open the form. Nothing is sent until you confirm it there.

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
