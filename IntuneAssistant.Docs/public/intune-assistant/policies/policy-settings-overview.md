# Policy Settings Overview

## What Is This Page?

The **Policy Settings Overview** page unpacks every configuration policy in your Intune tenant into its individual settings and shows them all in one table. Where the [Policy Overview](policy-overview.md) answers "which policies exist?", this page answers "what is each policy actually doing?" — right down to the setting name, the configured value, the source policy, the platform, and whether the policy is currently assigned. You can read the table as a flat list of settings, or grouped with one row per policy that unfolds into its settings (see [Flat or by policy](#flat-or-by-policy)).

Compliance policies are included too — instead of their configuration rules, each row shows one of their **Actions for non-compliance** (mark non-compliant, grace period, message template, additional recipients), since that's the part of a compliance policy that's easy to lose track of across dozens of policies.

The page also does something the Intune portal cannot do on its own: it automatically cross-references all settings across all policies and flags **duplicate settings** (the same setting configured to the same value in multiple policies targeting the same groups) and **conflicting settings** (the same setting configured to _different_ values in policies that overlap in their assignment targets). This makes it the primary tool for configuration hygiene and security auditing.

You can also tick two or more policies and [compare them side by side](#compare-policies-side-by-side) on the same page, settings and assignments, and use the **Firewall** button to see every [firewall setting and rule](#firewall-settings-and-rules) at once.

***

## Why Would You Use This?

* You want to understand your device configuration at the individual setting level, not just the policy level
* You need to find settings that are configured in more than one place — common after tenant growth, migrations, or team changes over time
* You need to detect and resolve **conflicting settings** before they cause unpredictable device behaviour
* You are migrating from legacy Device Configuration profiles or ADMX Group Policy to the modern Settings Catalog and need to see exactly which settings are already covered
* You want to see how two or more policies differ, in their settings and in who they are assigned to
* You want to review all firewall settings and firewall rules of the tenant in one place
* You need to audit the complete configuration state of a tenant for a security review, ISO 27001 assessment, or compliance framework
* You want a structured export of all settings including values, sources, platforms, and conflict status

***

## How Data Is Loaded

Clicking **Load Settings** fetches and analyzes everything in a single request: Settings Catalog, Device Configuration, Group Policy, and Compliance settings are combined and cross-referenced for duplicates and conflicts on the server before anything is sent back. A loading card is shown while this runs.

> **Cancel:** A **Cancel** button appears during loading. Clicking it stops the request and shows a retry card.

### Categories to Check

Above the **Load Settings** button, a row of checkboxes — **Settings Catalog**, **Device Config**, **Group Policy**, **Compliance** — lets you choose which categories to fetch. All four are selected by default. Unchecking a category skips it entirely on the server, so if you only care about, say, Settings Catalog, unchecking the others makes the load noticeably faster on large tenants. At least one category must stay checked — **Load Settings** is disabled otherwise. Changing the selection and clicking **Refresh** re-runs the load with the new selection.

***

## Understanding the Table

In the flat view, each row in the table is a single **setting** from a single policy. The columns are:

| Column             | What It Shows                                                                                                                                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| *(checkbox)*       | Ticks the **policy** of the row for the [side-by-side compare](#compare-policies-side-by-side). Ticking any row of a policy ticks every row of that policy |
| **Policy Name**    | The name of the policy this setting belongs to. Below the policy name, a coloured **source badge** shows the origin (see Source Badges below). If the setting has been flagged as a duplicate or conflict, an additional **clickable badge** appears here |
| **Setting Name**   | The display name of the setting. A Settings Catalog group that Intune itself calls "Top Level Setting Group Collection" shows a readable name instead, with the original name below it (see [Readable names for group collections](#readable-names-for-group-collections)). For Device Configuration OMA-URI custom settings, the OMA-URI path is shown in smaller muted text below the setting name. If the setting ID was used as the name (no display name resolved), the ID is shown. If the OMA-URI setting has a modern Settings Catalog equivalent, a blue **Migration Available** badge appears underneath — see [Settings Catalog Migration Suggestions](#settings-catalog-migration-suggestions) below. For **Compliance** rows, this shows `Non-compliance action: <type>` (e.g. `notification`, `block`, `retire`) instead of a configuration setting name. While you search, a line in amber below the name says why the row matches (see [Why a row matches your search](#why-a-row-matches-your-search)) |
| **Setting Value**  | The configured value for this setting, wrapping onto up to two lines — widen the column by dragging its border to see more, or hover for the full value. For settings flagged as **Conflict**, the value is highlighted in **red** to draw attention. For **Compliance** rows, this shows a compact list — Grace Period, Message Template, Additional Recipients — instead of one sentence, so it's readable at a glance; the same three items are also available under **Child Settings** in an expandable form |
| **Platform**       | The platform string of the parent policy (e.g., `windows10`, `iOS`, `Android`)                                                                                                                                                                            |
| **Assigned**       | Whether the parent policy has at least one assignment. Shows a clickable green **Assigned** badge (opens the Assignments dialog) or a grey **Not Assigned** badge                                                                                         |
| **Child Settings** | For settings that have sub-options, shows a `N child settings` expandable link. This count includes settings nested at any depth (a sub-setting can itself have its own sub-settings, and so on). Click to expand the sub-settings inline — nested sub-settings are shown indented under their parent. Automatically expands the full path to any matching child, at any depth, and highlights the match in amber when a search word matches. For a firewall rules setting the link says `N firewall rules` and lists one entry per rule (see [Firewall settings and rules](#firewall-settings-and-rules)). **Compliance** rows use the same expandable breakdown to show Grace Period, Message Template, and Additional Recipients individually, instead of one dense line |

***

## Flat or by policy

Above the table, two buttons switch the view:

* **Flat** — one row per setting, as described above. This is the default.
* **By policy** — one row per policy. A policy row shows a chevron, the policy name, its source badge and a count such as `12 settings · 1 conflict · 2 duplicates`, plus its Platform and Assigned cells. The setting-level cells (Setting Name, Setting Value, Child Settings) stay empty on a policy row. Click the policy row (or its chevron) to unfold it: its settings appear right below it, lightly tinted, in the same columns as the flat view.

A Device Configuration profile, which the flat view shows as one row per property, is a single row in the **By policy** view. The text next to the buttons shows how many policies and settings are listed.

The page remembers your choice in this browser, so it opens in the same view next time. Filters, search and export work in both views: a policy row is listed when at least one of its settings passes the filters and the search, and unfolding it shows only those settings. The counts in the stats bar and the export always count settings, one line per setting, in both views.

***

## Source Badges

Every row has a source badge in the Policy Name cell indicating which Intune engine the setting came from:

| Colour | Source               | Description                                                                        |
| ------ | -------------------- | ---------------------------------------------------------------------------------- |
| Blue   | **Settings Catalog** | Modern policy settings — the recommended approach for new configurations           |
| Purple | **Device Config**    | Legacy Device Configuration profiles — older approach, still widely used           |
| Green  | **Group Policy**     | ADMX-based Administrative Templates or Group Policy Analytics ingested into Intune |
| Amber  | **Compliance**       | Actions for non-compliance from Compliance policies                                |

***

## Duplicate and Conflict Detection

After all three sources are loaded, the page runs an automatic analysis across the full dataset. Every setting is checked against every other setting of the same name, looking for cases where:

1. The same setting appears in multiple policies
2. Those policies have **overlapping assignment targets** — meaning at least one group (or built-in target) is shared between them

Only settings in policies that actually target the same devices or users are compared. A setting that appears in two policies assigned to completely different groups is **not** flagged.

### Duplicate (yellow badge)

A **Duplicate** means the same setting is configured to the **same value** in two or more policies that overlap in their assignments.

* This is not necessarily causing harm, but it is unnecessary and can create confusion
* It commonly appears during migrations when a new Settings Catalog policy is created to replace an old Device Configuration profile but the old profile has not yet been removed
* Click the yellow **Duplicate** badge to open the Duplicate Details dialog

### Conflict (red badge)

A **Conflict** means the same setting is configured to **different values** in two or more policies that overlap in their assignments.

* This means Intune is sending contradictory instructions to the same device
* The device will apply one value or the other depending on policy conflict resolution precedence — which may not be the intended outcome
* Conflicts should be investigated and resolved: either consolidate into one policy or ensure the conflicting policies target different groups
* Click the red **Conflict** badge to open the Conflict Details dialog

> ⚠️ **Conflicts represent a real configuration risk.** A device receiving conflicting settings may end up in an indeterminate state that does not match either policy's intent. Treat conflict badges as action items.

**For Compliance rows**, duplicate/conflict detection works the same way but on non-compliance actions instead of configuration settings — for example, a **Conflict** on a `Non-compliance action: notification` row means two compliance policies with overlapping assignments handle non-compliance differently (different grace period, message template, or recipients). That's not a device-state risk like a Settings Catalog conflict, but it usually means non-compliant users get an inconsistent experience depending on which policy catches them first — worth reviewing.

A Windows endpoint protection profile's firewall network profiles (Domain, Private, Public) are now compared by their real settings. Before, every such profile looked the same, so two of them with different settings could show **Duplicate**; now they show **Conflict** when their settings differ.

***

## Settings Catalog Migration Suggestions

Many legacy OMA-URI custom settings in Device Configuration profiles have a direct equivalent in the modern Settings Catalog. When that's the case, the row for that setting shows a blue **Migration Available** badge underneath the setting name.

Click the badge to open the **Migration Suggestion** dialog, which shows:

* The current OMA-URI setting name and path
* The name of the equivalent Settings Catalog setting, with a **Copy name** button so you can search for it directly when creating a Configuration Policy in Intune
* A description of what the Settings Catalog setting does
* The full JSON for a ready-to-import Configuration Policy that reproduces the same configuration, with **Copy** and **Download** buttons — the downloaded file can be uploaded straight into Intune to create the migrated policy

Migrating flagged settings to the Settings Catalog gets you improved reporting and Intune's built-in policy conflict detection, which OMA-URI custom settings do not support.

The **N migrations available** badge in the [Clickable Stats Bar](#clickable-stats-bar) shows how many settings across the tenant have a migration suggestion, and the **Migration Available** status filter isolates just those rows.

***

## The Duplicate / Conflict Details Dialog

Clicking a **Duplicate** or **Conflict** badge opens a detail dialog. The dialog is structured into two sections:

### This Policy

Shows a highlighted card for the current row's policy with:

* Policy name
* Configured setting value

The card is highlighted in **yellow** for duplicates and **red** for conflicts.

### Conflicting / Duplicate in N Other Policies

Lists every other policy that has the same setting with overlapping assignments. Each entry shows:

* Policy name
* Source badge (Settings Catalog / Device Config / Group Policy / Compliance)
* The setting value configured in that policy
* A **red triangle icon** if the value differs from the current row's value
* A short explanation of **why** the two policies were flagged together — the specific group, "All Devices", or "All Users" they both target (with the group's real display name, not just its ID). If assignment information could not be determined for one of the policies, this instead says the scope is unknown and the pair was flagged conservatively rather than silently hidden

This gives you exactly what you need to decide which policy to keep and which to clean up or merge.

***

## The Assignments Dialog

When a row shows a green **Assigned** badge in the Assigned column, clicking it opens the **Assignments dialog** for that policy.

The dialog shows:

* A section for **Group Assignments** — each assigned group is shown with its display name (fetched live), the GUID below it in small monospace text, and a **View Group** button
* A section for **Other Assignments** — built-in targets (All Users, All Devices) shown as their raw odata type string
* The total assignment count in the dialog header

The display names of groups are loaded asynchronously while the dialog is open — a shimmer placeholder appears until the name resolves. Clicking **View Group** on any entry closes the Assignments dialog and opens the **Group Details dialog** for that group.

***

## Filters Panel

The **Filters** header is a clickable toggle. Click it to expand or collapse the filter controls.

When collapsed, any **active filters are shown as chips** in a summary row beneath the header — so you always know what is filtering the table even with the panel closed. The header also shows a badge like `2 active` when filters are set. The Firewall button in the stats bar counts as a filter here and shows as the chip **Preset: Firewall**.

| Filter         | Options                                       | What It Does                                                                  |
| -------------- | --------------------------------------------- | ----------------------------------------------------------------------------- |
| **Source**     | Settings Catalog, Device Config, Group Policy, Compliance | Show settings from one or more specific policy engines            |
| **Platform**   | Values from your tenant                       | Limit to a specific device platform                                           |
| **Status**     | OK, Duplicate, Conflict, Migration Available  | Show only clean settings, only duplicates, only conflicts, only settings with a Settings Catalog migration available, or any combination |
| **Assignment** | Assigned, Not Assigned                        | Show only settings from assigned policies, or only from unassigned ones       |

When filters are active, a count shows: `Showing X of Y settings`.

Click **Clear All** to reset everything at once, the Firewall preset included.

***

## Clickable Stats Bar

Below the filters panel, a row of **clickable stat badges** is shown. Each badge both displays a count and acts as a shortcut to toggle a filter:

| Badge                  | Click Action                                               |
| ---------------------- | ---------------------------------------------------------- |
| **N total settings**   | Clears all filters — shows the complete unfiltered dataset |
| **N Settings Catalog** | Toggles the Settings Catalog source filter on/off          |
| **N Device Config**    | Toggles the Device Config source filter on/off             |
| **N Group Policy**     | Toggles the Group Policy source filter on/off              |
| **N Compliance**       | Toggles the Compliance source filter on/off                |
| **N duplicates**       | Toggles the Duplicate status filter on/off                 |
| **N conflicts**        | Toggles the Conflict status filter on/off                  |
| **N migrations available** | Toggles the Migration Available status filter on/off   |
| **N firewall settings** | Toggles the Firewall preset: only firewall settings and rules (see [Firewall settings and rules](#firewall-settings-and-rules)) |

An active filter badge shows a **coloured ring** around it. Clicking again removes the filter. If both duplicates and conflicts are zero, those badges are not shown; the same goes for the firewall badge when the tenant has no firewall settings.

When any filter is active, a text suffix shows: `— showing X of Y`.

> 📸 _\[Screenshot placeholder: Stats bar showing six badges in a row: a dark total badge, blue Settings Catalog, purple Device Config, green Group Policy, yellow duplicates, and a red conflicts badge with a ring indicating it is currently active]_

***

## Search

A search box is available at the top of the table. It searches the setting itself:

* Setting name (including the readable name of a group collection, and the OMA-URI or setting ID)
* Setting value
* Child settings, at any depth
* Other details of the row, such as the platform or the source

The **policy name is not searched**: a word that only appears in a policy's name does not list that policy's settings. To find the settings of one policy, switch to **By policy**: each policy is one row, which you unfold to see its settings. The filters (Source, Platform, Status, Assignment) narrow the table, but none of them picks a single policy.

Results update live as you type. Several words must all be found in the row, each one anywhere in it.

You can exclude results by prefixing a word with `!` — for example `windows !conflict` shows Windows settings that are not flagged as conflicts. This works together with child-setting search below.

**Child settings aware, at any depth:** Search also looks inside child sub-settings — and their own child settings, no matter how deeply nested (for example, a "OneDrive" setting group containing a "Tenant Restrictions" setting, which itself contains an "Allowed Tenant IDs" value). When a search word matches anywhere in that nested structure, the parent row is included in the results, the child settings panel automatically expands down to the matching entry, and the match is highlighted in **amber**. Each word is matched on its own, so a child is highlighted when it holds one of your words. The match count next to the expand link reflects matches at every level: `4 child settings (1 match)`.

### Why a row matches your search

While a search is active, each setting row shows a line in amber under the setting name that says why the row is in the results, for example:

* `Matched on: setting name`
* `Matched on: value`
* `Matched on: child setting “Gatekeeper options › Allow Identified Developers”` — the path of the matching child, also when the child list is folded. Up to three children are named, then `+N more`
* `Matched on: other details` — the word is only in another field of the row, such as the platform

Several reasons are joined, for example `Matched on: setting name · child setting “Allow Identified Developers”`. In the **By policy** view the policy row says how many of its settings match, for example `Matched on: 3 settings`.

***

## Compare policies side by side

Tick the checkbox of two or more policies — in either view; ticking any row of a policy ticks the whole policy. A bar above the table shows how many policies are selected, with **Clear selection** and **Compare**. **Compare** needs at least two policies.

**Compare** opens a panel above the table, titled **Compare N policies**. It shows one chip per policy (name, source badge and a **×** to take it out of the compare) and **Close**. The compare always uses all loaded settings of the selected policies: the filters and the search of the table do not apply to it. Policies of different sources can be compared; a setting is only lined up with the same setting of the same source.

### Settings tab

One row per setting, one column per policy, and a **Status** column:

| Status | Meaning |
| ------ | ------- |
| **Same** | Every selected policy configures the setting, with the same value |
| **Different** | At least two policies configure the setting with different values. The differing values are shown in red |
| **Not in every policy** | Some policies do not configure the setting (their cell says *Not configured*); the ones that do agree |

**Only differences** (on by default) lists only **Different** and **Not in every policy** rows; switch it off to see every setting. The counts next to it show how many settings there are of each status. A cell with child settings or firewall rules has a toggle to show them. The table has its own search box.

### Assignments tab

One row per assignment target — a group (included or excluded), **All devices** or **All users**, with its assignment filter — and one column per policy with a ✓ when that policy has this target. The column header shows how many assignments the policy has, or *No assignments*. Each target shows **Include** or **Exclude** and either `Filter: <name> (Include|Exclude)` or `No filter`. Group names are read from the tenant; a group that cannot be read shows its ID.

| Status | Meaning |
| ------ | ------- |
| **In every policy** | Every selected policy has this exact target (same group, same filter) |
| **Differs** | At least one selected policy does not have it |

***

## Firewall settings and rules

Firewall configuration is readable on this page, from all three configuration sources:

* **Settings Catalog and Endpoint Security firewall policies** (Windows Firewall and macOS firewall settings)
* **Device Configuration** endpoint protection profiles (Windows and macOS)

**Firewall rules.** A firewall rules setting lists one child per rule under **Child Settings**, which says `N firewall rules`. Each rule shows its name and a summary line — direction, action, protocol, local and remote ports, for example `In · Allow · TCP · local 443 · remote Any` — and unfolds to the rule's own settings (addresses, application, network profiles and so on). A rule without a name is shown as `Rule 1`, `Rule 2`, …

**Windows endpoint protection profiles.** The Domain, Private and Public network profile settings show their configured values as readable text, with each value as a child setting, instead of a technical type name. The firewall rules of such a profile are shown as rules, as above.

**macOS endpoint protection profiles.** The firewall apps are child settings: one per app, with *Allow incoming connections* or *Block incoming connections*.

**The Firewall button.** Click **N firewall settings** in the stats bar to show only firewall settings and rules across all sources; click it again to show everything. While it is on, the Filters panel shows **Preset: Firewall** and it counts as an active filter. Administrative Templates are not part of this preset.

***

## Readable names for group collections

Intune calls many Settings Catalog setting groups **Top Level Setting Group Collection**, which says nothing about what is in them. IntuneAssistant shows a readable name instead: the name of the Intune category the group belongs to (for example *Firewall*, *Gatekeeper* or *Microsoft Edge*), or, when that cannot be read, the name of the group's first configured setting. On this page the original name is shown in small text below the readable one.

The readable name is used everywhere IntuneAssistant shows Settings Catalog setting names: this page and its export, the policy compare pages, device compare and its export (for example *Firewall > Enable Firewall*), the troubleshooter and the setting analyzer. It is a display name only: which settings count as the same setting — in Duplicate and Conflict detection and in the compare pages — does not change.

***

## Exporting the Data

After data is loaded, an **Export** button appears in the top-right area.

**Available formats:** CSV, PDF, HTML

**Filename:** `policy-settings` (with the appropriate extension)

The export respects all active filters, the Firewall preset included. It always holds one row per setting, also in the **By policy** view.

The export includes one row per setting with these columns:

| Export Column | Content                                                                |
| ------------- | ---------------------------------------------------------------------- |
| Policy Name   | Name of the parent policy                                              |
| Setting Name  | Display name of the setting (the readable name of a group collection)  |
| Setting Value | Configured value                                                       |
| OMA-URI       | The OMA-URI path (Device Config custom settings only, blank otherwise) |
| Source        | `catalog`, `deviceconfig`, `grouppolicy`, or `compliance`              |
| Platform      | Platform string                                                        |
| Assigned      | `true` or `false`                                                      |
| Status        | `ok`, `duplicate`, or `conflict`                                       |

The export stats summary includes:

* Total setting count
* Settings Catalog count
* Device Config count
* Group Policy count
* Compliance count
* Duplicate count
* Conflict count

***

## Common Use Cases

**Are there any conflicting settings in my tenant?**\
Check the stats bar immediately after loading. If the red **Conflicts** badge shows any number greater than zero, click it to jump straight to a filtered view showing only conflicting rows. Click each Conflict badge to understand which policies are involved and what values they are each setting.

**How do these two policies differ?**\
Tick both policies, click **Compare** and keep **Only differences** on. The Settings tab lists every setting they disagree on or that only one of them sets; the Assignments tab shows which groups and filters they do not share.

**What does my firewall configuration look like across all policies?**\
Click **N firewall settings** in the stats bar. Unfold a firewall rules setting to read each rule.

**I am migrating from Device Configuration to Settings Catalog — what is already covered?**\
Enable both **Settings Catalog** and **Device Config** source filters, then set **Status** to `Duplicate`. Every row that appears is a setting that exists in both systems with the same value — those Device Config settings are safe to remove once you have confirmed the Settings Catalog policy is assigned correctly.

**Full audit of all device configuration settings**\
Load the page with no filters active and click **Export → CSV**. This produces a complete, line-by-line manifest of every setting configured across your entire tenant.

**A device has a setting applied that I cannot explain**\
Search for the setting name in the search box. All policies that configure that setting will appear. Check the source and the Assigned badge to understand which one is reaching the device.

**Which ADMX / Group Policy settings have been imported into Intune?**\
Set the **Source** filter to `Group Policy`.

**Which OMA-URI settings can be migrated to the Settings Catalog?**\
Set the **Status** filter to `Migration Available`, or click the **N migrations available** stat badge. Click each **Migration Available** badge to see the equivalent Settings Catalog setting and download a ready-to-import Configuration Policy JSON.

**Check whether an unassigned policy contains any settings worth keeping**\
Set the **Assignment** filter to `Not Assigned`, and switch to **By policy** to see one row per policy. Unfold a policy to review its settings — if it contains valuable settings, assign it or merge them into an existing active policy before deleting it.

**Compare Windows and iOS configuration**\
Set **Platform** to `Windows10` first, export the result. Then reset and set **Platform** to `iOS`, export again. You now have a per-platform configuration manifest.

**What does each compliance policy actually do when a device is non-compliant, without opening every policy?**\
Set the **Source** filter to `Compliance`. Each row shows the grace period, message template, and additional recipients for one non-compliance action — no more opening each compliance policy individually in the Intune portal to check.

**I only care about Compliance actions right now — can I skip the rest to load faster?**\
Yes — before clicking **Load Settings**, uncheck the categories you don't need in the **Categories to check** row. Only the checked categories are fetched from Intune.

***

## Related Pages

* [Intune Policy Overview](policy-overview.md) — see the policies these settings belong to, and manage them in bulk
* [All Assignments](../assignments/all-assignments.md) — see which groups each policy is assigned to
* [Group Assignments](../assignments/group-assignments.md) — see all configuration policies assigned to a specific group
