---
title: SITREP Generator
nav_order: 1
---

# SITREP Generator

The SITREP Generator helps you write a Situation Report for an event, with incident statistics and warnings, share it with others at your headquarters as you work, and publish it as Word and PDF.

> **Disclaimer:** The SITREP Generator is still in early stages of development. There may be errors or mistakes. Confirm the information before disseminating.

## Opening the SITREP Generator

In Beacon, open the **Lighthouse** menu and choose **SITREP Generator** under **Community Projects**.

## Your Headquarters' Events

The first screen lists the events of the headquarters selected in Beacon. Search in the headquarters box to see another unit, zone or cluster. Everyone signed in to Beacon sees the same list, and can open, edit or delete any SITREP in it.

- **New Event** starts an event and its SITREP 1.
- **View SITREPs** lists an event's SITREPs, to view or edit. **Draft** and **Published** narrow the list.
- **Next Issue** starts the event's next SITREP, once the last one is published.
- The bin deletes an event or a SITREP from the list for everyone. The report's Ops Log entries stay in Beacon.

## Making a SITREP

1. **New Event:** click **Event Number** to see the five most recent events, or type a number or name to search. Pick the event from the list, which also fills in **Event Name** (you can change it, or type it yourself). **Event Number** is optional: leave it blank, or enter it in the form `26/2627`. Choose the **Event HQ**, then **Create event**. These details can't be changed afterwards, and a headquarters can only have one event with each number. An event without a number is listed by its name.
2. **Event details:** fill in the SITREP number, date and time, the reporting period, who is authorising it, when the next one is due and the included headquarters. The reporting period sets which incidents are counted.
3. **Report:** work through Situation, Impact, Resources, Execution, Emerging Issues, Prognosis and Safety. Each block's **Consider** notes suggest what to write. They aren't included in the report. **SES Resources**, **Execution**, **Emerging Issues** and **Safety Points** start on a dot point; one left empty still counts as empty.
4. **Fill from Beacon and warnings:**
   - **Statistics** charts the incidents of the included headquarters. Status and type are ticked to start with; assigned unit, locality, storm damage and hazard tags can be ticked too. Hazard tags counts tags, so an incident with two is counted under each. **Refresh** gets them again.
   - **SES Resources** → **Fetch Field Team Data**, in the editor’s toolbar, counts the field teams active now and their members. It also counts the SES members in the field during the reporting period (shown beside the **Resources** heading), each once, from Beacon's **Member Activity** report: storm, flood and rescue work by the included headquarters. You need to be signed in to Beacon.
   - **Current Warnings** → **Fetch** lists Bureau of Meteorology warnings and NSW SES warnings to choose from.
   - **River Levels** is typed by hand: **+ Add river system**, then each gauge's location, time (from the date and time picker), level and state. A river system needs at least one gauge, with every field filled.

## Saving and Publishing

- A draft saves itself every 30 seconds while you work. **Save draft** saves it straight away.
- **Publish** marks the SITREP as published and downloads it as Word and PDF. You can still edit it afterwards, but it no longer saves itself: use **Save changes**.
- An event can only have one draft at a time.
- **Print** prints the report.

The report is kept in Beacon's Ops Log, as entries under the event's headquarters. It is compressed, so the entries can only be read by opening the SITREP here. Leave those entries as they are: a SITREP won't open if one is changed.

## One Person at a Time

Editing a SITREP checks it out to you, and the list shows who has it. If someone else has it, you're asked before taking it over. They are told, and can no longer save, so anything they hadn't saved may be lost. Going back to the list checks it in again.

## The Next Issue

Choose **Next Issue** on the event. The SITREP number goes up by one, and the reporting period starts where the last one ended. Text that's new or changed since the last issue is shown in red. Check the date, time and every section before publishing.

## Getting Support

**Get Support**, at the top of the page, shows who to contact.

---

The SITREP Generator is a community add-on to Lighthouse. It is developed and maintained by Rowan Macdonald - [Rowan.Macdonald@member.ses.nsw.gov.au](mailto:Rowan.Macdonald@member.ses.nsw.gov.au)
