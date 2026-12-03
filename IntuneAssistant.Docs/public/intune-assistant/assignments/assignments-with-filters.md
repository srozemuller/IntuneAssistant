# Assignments with filters

## What Is This Page?

The **Filter Assignments** page is about a specific Intune feature called **assignment filters**. If you are not yet familiar with filters, think of them as a precision layer on top of group assignments.

When you assign a policy to a group, that policy normally applies to every device in the group. With a filter, you can refine this: _"Only apply this policy to Windows devices where the OS version is 22H2 or higher"_ or _"Exclude personal devices from this compliance policy."_ The filter evaluates each device individually at the time of policy evaluation — based on device properties — so you can be precise without creating endless groups.

This page lets you explore all filters in your tenant and see exactly where each one is used.

***

## Why Would You Use This?

* You want to know which assignment filters exist in your tenant
* You need to verify that a specific filter is applied to the right policies
* You are troubleshooting why a policy applies (or does not apply) to certain devices, even though the group looks correct
* You are auditing filter usage as part of a security or compliance review
* You want to find and clean up unused or misconfigured filters

***

## How to Use This Page

The page has two views. Switch between them with the **Assignments | Filter overview** buttons under the page title. The page opens on **Assignments**.

### Option 1: Load All Assignments with Filter Info

1. Navigate to **Assistant > Assignments > Filter Assignments**
2. Click **Load Data**
3. All assignments are loaded from the tenant overview collected at sign-in, including which filter (if any) is attached to each. Press **Refresh data** on the Tenant Overview page to collect everything again
4. Use the table filters to narrow down to assignments using a specific filter

### Option 2: Search by a Specific Filter

1. Use the **Select a filter** search box at the top
2. Type the filter name or browse the list
3. Select a filter
4. The table automatically narrows to show only assignments using that filter

### Option 3: The Filter overview

1. Click **Filter overview**
2. Click **Load Filter Usage**. To count where each filter is used, the page needs every assignment of the tenant, so this loads the same data as **Load Assignments**
3. Every assignment filter of the tenant is listed with the number of assignments that use it

***

## Understanding the Filters List

The page shows all available filters in your tenant. Each filter entry shows:

| Field               | What It Shows                                                              |
| ------------------- | -------------------------------------------------------------------------- |
| **Filter Name**     | The display name of the filter                                             |
| **Platform**        | Which device platform the filter applies to (Windows, iOS, Android, macOS) |
| **Management Type** | Whether it applies to MDM-managed or app-managed (MAM) devices             |
| **Rule**            | The filter expression, e.g. `(device.osVersion -startsWith "10.0.19")`     |

***

## Filter overview

The Filter overview lists every assignment filter of the tenant, one row per filter, also the filters that no assignment uses.

| Column                  | What It Means                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------- |
| **Filter**              | The display name of the filter                                                        |
| **Description**         | The description of the filter, or a dash when it has none                             |
| **Platform**            | The device platform the filter applies to                                             |
| **Rule**                | The full filter expression                                                            |
| **Management type**     | Whether the filter is for managed devices or managed apps                             |
| **Last modified**       | The date the filter was last changed                                                  |
| **Include assignments** | The number of assignments on this page that use the filter as an **Include** filter  |
| **Exclude assignments** | The number of assignments on this page that use the filter as an **Exclude** filter  |

The counts are the assignments the page loaded that use the filter, include and exclude counted apart. A filter with **0** and **0** is not used by any of them. One assignment is one policy, app or profile assigned to one target, so a policy assigned to two groups with the same filter counts twice.

The line above the table sums it up: how many filters there are, how many are in use and how many are not used.

* The **search box** above the table finds a word in the name, the description, the rule or the id of a filter.
* The **Platform** dropdown shows only the filters of the platforms you choose.

The counts only show once the page holds every assignment of the tenant. After **Load Filters**, or after you selected one filter's assignments, the Filter overview asks you to click **Load Filter Usage** first. When the filters themselves could not be loaded, the overview says so and offers to try again; it does not show the tenant as having no filters.

***

## Understanding the Assignments Table

| Column          | What It Means                                             |
| --------------- | --------------------------------------------------------- |
| **Resource**    | The Intune policy, app, or profile using this filter      |
| **Type**        | Resource category (Compliance, Configuration, App, etc.)  |
| **Assignment**  | The targeting method (group name, All Devices, All Users) |
| **Target**      | The group or built-in target                              |
| **Platform**    | Device platform                                           |
| **Filter**      | The filter applied to this assignment                     |
| **Filter Type** | Include or Exclude (see below)                            |
| **Status**      | Assigned or Not Assigned                                  |

### Include vs Exclude Filters — What Is the Difference?

| Filter Type | Effect                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------- |
| **Include** | The policy only applies to devices in the group **where the filter rule is TRUE**             |
| **Exclude** | The policy applies to all devices in the group **except** those where the filter rule is TRUE |

An important point: a filter does not replace or change the group assignment. It only refines which devices within the already-targeted group are actually evaluated for that policy.

**Example:** A compliance policy is assigned to `SG-All-Employees` with an Include filter for `device.manufacturer -eq "Microsoft"`. Only Surface devices (Microsoft-manufactured) in that group will get the policy. All other devices in the group are skipped.

***

## Filtering the Table

| Filter              | What It Does                                                                 |
| ------------------- | ---------------------------------------------------------------------------- |
| **Assignment Type** | Show only specific targeting methods                                         |
| **Resource Type**   | Focus on a specific type of Intune resource                                  |
| **Status**          | Show only Assigned or Not Assigned resources                                 |
| **Platform**        | Focus on a specific device platform                                          |
| **Filter Type**     | Show only Include filters, only Exclude filters, or resources with no filter |

***

## Clicking on Groups

Group names in the results are clickable and open the **Group Details** dialog.

***

## Exporting the Data

Each view has its own **Export** button, with CSV, PDF and HTML.

* **Assignments view:** the **Export** button next to **Refresh** offers the standard export of the assignments and an export for bulk assignments. It holds the rows that match the dropdowns. The table's own search box does not narrow the export, so after a search the export can hold more rows than the table shows.
* **Filter overview:** the **Export** button on the overview writes the rows the overview shows after its search, with the same columns as the table. A count of 0 is written as `0`. A line break in a rule or description is written as a space, so every filter stays on one line.

**Filename:** `<tenant id>-<name>-<date>-<time>.<extension>`, for example `<tenant id>-assignment-filters-20261203-142501.csv` for the Filter overview. The tenant id is the id of the tenant you are working in.

The CSV export separates its columns with `;`. A `;` inside a rule or description is not escaped, so open the file with care when a rule holds one.

***

## Common Use Cases

**Which policies use the "Windows-CorporateDevices" filter?**\
Select that filter from the dropdown and review all assignments in the results.

**Are any policies using an Exclude filter on iOS?**\
Set Platform to `iOS`, Filter Type to `Exclude`.

**Which resources have no filter applied?**\
Set Filter Type to `No Filter` — these assignments apply to all devices in the targeted group without any device-level refinement.

**Audit all assignment filters in the tenant**\
Open the **Filter overview**: each filter shows its rule, platform and how many assignments use it. Export it to keep a record.

**Which filters are not used?**\
Open the **Filter overview** and sort on **Include assignments** and **Exclude assignments**: a filter with 0 and 0 is used by no assignment on this page.

***

## Related Pages

* [All Assignments](all-assignments.md)
* [Group Assignments](group-assignments.md)
* [App Assignments](app-assignments.md)
