---
title: Spotlight
nav_order: 10
---

# Spotlight

Spotlight is LAD's keyboard search and command bar. Open it with <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> (the hotkey can be changed under [Appearance](configuration.md#appearance)).

Click the **?** button at the end of the search box, or type `?` in an empty search box, to open **Spotlight commands**: a list of every command, what Spotlight searches and its keyboard shortcuts. Click a command to go back to Spotlight with it typed in, or press <kbd>Esc</kbd> to go back without one.

![Spotlight commands help](images/spotlight-help.png)

## Spotlight Menu

Spotlight searches incidents and teams within your LAD filters. Selecting a result takes you to that incident or team in its register and zooms the map to it (if it is on the map).

**Searchable incident fields:** ID, type, status, assigned HQ, LGA, address, tags, situation on scene, caller and contact details.

**Searchable team fields:** callsign, assigned HQ, team leader's name, team members' names.

## Spotlight Commands

Spotlight also accepts commands. Type the command name (e.g. `task`) and then provide the information it asks for. The command instructions appear under the search box once the command name is recognised. The highlighted row is what <kbd>Enter</kbd> acts on; use <kbd>↑</kbd> and <kbd>↓</kbd> to move it.

| Command | What it does |
| --- | --- |
| `task` | [Task a team](#task-team-command--task) to an incident |
| `radio` | Create a [radio log](#radio-log-command--radio) against a team, an incident or both |
| `log` | Create an [ops log](#ops-log-command--log) entry against an incident |
| `find` | [Find any asset](#find-asset-command--find) and zoom the map to it |
| `msg` | [Send an SMS](#sms-team-command--msg) to a team |
| `enroute`, `onsite`, `offsite` | [Set a team's status](#status-commands) on an incident |
| `complete` | [Complete a tasking](#status-commands) in Beacon |
| `calloff` | [Call off a team](#call-off-command--calloff) from an incident |

### Task Team command — `task`

Tasks a team to an incident. You need to provide a team and an incident, in either order.

1. Type `task`. The command instructions appear.

   ![task command instructions](images/spotlight-task-1.png)

2. Start typing the team's name. LAD tries to match your text to a single team. Enter enough of the name to match just one, or select it from the results. You can search by any searchable team field. When matched, the **team** part of the instructions turns green.

   ![Team matched](images/spotlight-task-2.png)

3. Search for the incident using any searchable incident field, such as ID or address. When matched, the **incident** part turns green.

   ![Team and incident matched](images/spotlight-task-3.png)

4. Press <kbd>Enter</kbd> to task the team straight away. To task and then message the team, press <kbd>↓</kbd> to the **Task & SMS** row first: LAD tasks the team and opens the [Send SMS](logs-and-messages.md#send-sms) dialog with the incident details filled in.

Once you have chosen a team, incidents it is already tasked to aren't listed, and the same goes for teams once you have chosen an incident. With several chosen, anything any of them is already on is left out.

#### Tasking several at once

Separate teams, or incidents, with commas: `task PAR14,PAR21 8824,8830` tasks both teams to both incidents. Spaces after the commas are fine. Picking from the results puts each name in quotes; typed names only need quotes if they contain a space or a comma.

Every team is tasked to every incident, so with two of each, both teams go to both incidents. The **Task** and **Task & SMS** rows work the same way. **Task & SMS** opens a single message to the members of every team just tasked, starting `TASKED:` and listing each incident. If that would pass 500 characters, it reads `TASKED: MULTIPLE INCIDENTS TASKED TO TEAM - CHECK BEACON` instead. `? radio` works with one team and one incident only.

### Radio Log command — `radio`

Creates a radio log against a team, an incident, or both. Give them in either order, like `task`.

1. Type `radio`.

   ![radio command instructions](images/spotlight-radio-1.png)

2. Type the team's name until the **team** part turns green.

   ![Team matched](images/spotlight-radio-2.png)

3. To log against both, search for the incident until the **incident** part turns green. To log against only the team, skip this step: the **Radio Log** row at the top of the list is already highlighted.

   ![Team and incident matched](images/spotlight-radio-3.png)

4. Press <kbd>Enter</kbd> to open the [New Radio Log](logs-and-messages.md#new-radio-log) dialog with the incident and team filled in. If the team is tasked to the incident you can [change its status](logs-and-messages.md#changing-the-teams-status); if not, you can [task it](logs-and-messages.md#tasking-the-team-from-a-log).

You can also start with the incident, and leave out the team in the same way.

### Ops Log command — `log`

1. Type `log`.

   ![log command instructions](images/spotlight-log-1.png)

2. Select the incident from the list, or search by its address, situation on scene, headquarters or incident ID. The **incident** part turns green when matched.

   ![Incident matched](images/spotlight-log-2.png)

3. Press <kbd>Enter</kbd> to open the [New Ops Log](logs-and-messages.md#new-ops-log) dialog.

### Find Asset command — `find`

Finds any trackable asset, including ones not matched to a team, and zooms the map to it.

1. Type `find` followed by part of the asset's callsign, PSN radio ID or satellite ID (e.g. `find ctn7`).
2. Matching assets are listed with their capability and marker code, type, HQ, PSN ID and when they were last seen. Callsigns that start with what you typed come first.
3. Press <kbd>Enter</kbd> (or click an asset) to zoom to it and open its popup. If its [asset layer](assets.md#asset-layers) is hidden, LAD turns it on.

### SMS Team command — `msg`

1. Type `msg`. Teams are listed below the instructions.
2. Select the team from the list, or type any searchable team field (such as its callsign or a member's name) until the **team** part turns green.

   ![Team matched](images/spotlight-msg.png)

3. Press <kbd>Enter</kbd> to open the [Send SMS](logs-and-messages.md#send-sms) dialog with the team's members listed, the same as the team's **SMS** button.

### Status commands

`enroute`, `onsite`, `offsite`, `complete` and `calloff` change a team's tasking. Like `task`, give the team and the incident in either order. Only teams and incidents the command can act on are listed, each with a badge showing the tasking's current status in its usual colour. They follow the same rules as the [tasking status menu](tasking.md#updating-tasking-status).

| Command | What <kbd>Enter</kbd> does |
| --- | --- |
| `enroute <team> <incident>` | Sets the team En route. Add `20` for an ETA 20 minutes from now |
| `onsite <team> <incident>` | Sets the team On site. Add `45` for an ETC 45 minutes from now |
| `offsite <team> <incident>` | Sets the team Off site |
| `complete <team> <incident>` | Opens the completion screen in your Beacon Remote tab |
| `calloff <team> <incident>` | Opens the [Call off](#call-off-command--calloff) dialog |

The minutes are optional: after the team and incident, type just the number (1 to 1440). A dashed **ETA mins (optional)** or **ETC mins (optional)** label beside the incident shows where it goes, and turns into the clock time once typed.

![Status command ready to send](images/spotlight-status.png)

- **En route, On site and Off site are sent to Beacon as soon as you press <kbd>Enter</kbd>.** Check the highlighted row first: it names the team, the incident and the new status.
- To change only the ETA of a team that is already En route, run `enroute` again with the minutes. The same goes for `onsite` and the ETC. The time the team reached the status is kept.
- You can go back a status (On site or Off site to En route, Off site to On site). The row shows the status you're setting, later status times are removed, and you press <kbd>Enter</kbd> **twice**. The earlier status keeps the time it was first set.

`enroute`, `onsite`, `offsite` and `calloff` also take several teams on **one** incident, separated by commas: `enroute PAR14,PAR21 8824 20`. While you pick the incident, each one shows the teams’ tasking status, or **Mixed statuses** with each team’s status underneath. The minutes apply to all of them, and if any of those teams can't be set to that status, nothing is sent. A team already in that status doesn't stop the others: without minutes it is left as it is. If any of them is going back a status, press <kbd>Enter</kbd> twice. `calloff` opens one **Call off** dialog, and the reason you type applies to every team. `complete` and `? radio` take one team and one incident at a time.

### Opening a radio log afterwards — `? radio`

Finish `task`, `enroute`, `onsite`, `offsite`, `complete` or `calloff` with `? radio` to open a radio log once you've done it. It takes nothing else: the log is for the team and incident already in the command.

`enroute PAR14 8824 20 ? radio` sets PAR14 En route to 8824 with a 20 minute ETA, then opens the [New Radio Log](logs-and-messages.md#new-radio-log) dialog for PAR14 on 8824.

| Command | The radio log opens |
| --- | --- |
| `enroute`, `onsite`, `offsite` | After Beacon accepts the new status |
| `complete` | As the completion screen opens in Beacon |
| `calloff` | After you submit the **Call off** dialog and Beacon accepts it |
| `task` | After Beacon accepts the tasking (and, with **Task & SMS**, you close the SMS dialog) |

If Beacon refuses the change, or you cancel the dialog, no radio log opens.

### Call Off command — `calloff`

Calls a team off an incident. Like `task`, you can give the team and the incident in either order.

1. Type `calloff`.
2. Type the team's name until the **team** part turns green. Only incidents the team can be called off from are listed (taskings that are Tasked or En route).
3. Select the incident, or search for it until the **incident** part turns green. If you started with the incident, only teams that can be called off from it are listed.

   ![Team and incident matched](images/spotlight-calloff.png)

4. Press <kbd>Enter</kbd> to open the **Call off** dialog, type the reason, then click **Call off** (or press <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Enter</kbd>). The Call off button stays greyed out until you enter a reason.

   ![Call off dialog](images/spotlight-calloff-dialog.png)
