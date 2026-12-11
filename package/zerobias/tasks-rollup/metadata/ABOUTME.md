## What it does

A rollup of the tasks done in a date range, this week by default: how many, by whom, on which boards and on which
days. In progress and Awaiting approval can be added alongside Done to see the whole picture.

## Who it's for

Team leads and managers who want a quick weekly (or monthly) view of what their org got done, for standups, status
reports and reviews, without building a report.

## Features

- Date range: This week (the default), Last week, This month, Last 30 days, or any From/To dates.
- Status toggles: Done (the default), Awaiting approval and In progress; adding one animates its tasks in.
- Totals: tasks per status, people, boards and done per working day.
- Breakdowns by person, board and day, as bars split by status.
- A "Done by" (or "Assigned to") filter with each person's avatar.
- A table of the tasks: code, name, status, board, assignee and last update.

## Data it uses

Tasks in the user's current org, through the portal task search (`TaskApi.search`, filtered by status and sorted by
last update). Read only: it changes nothing. The platform keeps no "done at" date, so a task's last update stands in
for when it was done.

## What an org needs

Boards with tasks that move through the standard workflow (In progress, Awaiting approval, Done).
