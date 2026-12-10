## What it does

Shows a boundary's floor plans and the physical objects on them (rooms, zones, doors and windows, assets, objects and
security devices) in 2D and 3D, read from the boundary's AuditGraph. It is an example app to fork: a cleaned-up copy
of Physical Viewer.

## Who it's for

Developers building an app on a boundary's AuditGraph, and anyone who wants to look at a boundary's floor plans.

## Features

- Boundaries, then a boundary's floor plans, then a plan in the viewer.
- 2D and 3D, with the plan's drawing underneath.
- An outline of everything on the plan, and a details panel with an object's full data and raw JSON.
- Layers, a colour legend, and colour themes by kind, room, height or alerts.

## Data it uses

The boundary's AuditGraph, read through the boundary GraphQL: its floor plans and the objects on them. It reads only;
it changes nothing.

## What an org needs

A boundary with floor plans in its AuditGraph, loaded by a pipeline.
