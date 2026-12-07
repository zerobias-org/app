## What it does

Shows, live, whether each of your AuditGraphs is getting its data, and if not, why. Every boundary, hub node,
connection and pipeline is laid out the way evidence flows: a boundary has nodes, a node runs connections, a pipeline
collects through one (or needs none) and writes into its boundary's AuditGraph. Health flows along the map, so when a node goes down every connection
and pipeline it takes with it turns red, and the panel names the root causes, ranked by how many pipelines each one
breaks. Hover or select anything to light up its whole chain.

## Who it's for

Platform admins and compliance engineers who need to answer "why is this evidence missing?" in one look, and anyone
demoing how ZeroBias collects evidence end to end.

## Features

- Five linked columns: boundaries → nodes → connections → pipelines → AuditGraphs, with animated links for working chains
- Health that propagates: down, blocked by something upstream, warning, working, idle
- Root causes ranked by blast radius (pipelines and AuditGraphs each one breaks), and the broken items nothing depends on
- Hover or select to highlight an item's full chain; details, upstream and downstream counts
- Run now on any pipeline
- Search, Problems only, and Live mode (refreshes every minute)

## Data it uses

Reads the org's hub nodes and connections (`hubClient`) and pipelines (`platformClient`). Run now starts a pipeline run;
nothing else changes.

## What an org needs

At least one pipeline or hub connection. Nodes, connections and pipelines all show on their own; the links appear as
pipelines target connections.
