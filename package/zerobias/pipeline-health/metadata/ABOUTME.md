## What it does

Shows how every pipeline in your org is doing: which are healthy, warning, failing or have never run, the overall
share of runs that succeeded, and the active pipelines that haven't succeeded in a week. Open any pipeline to see its
last error and recent runs (with retries), and start a run on the spot.

## Who it's for

Whoever owns evidence collection: compliance engineers and platform admins who need to know a pipeline broke before an
auditor asks for the evidence it was meant to collect.

## Features

- An overview: counts by health, the success rate weighted by runs, and a donut of the org's pipelines by health
- Needs attention: failing and warning pipelines, newest first, with their last error
- Stale pipelines: active ones with no success in 7 days, or none ever
- Every pipeline, searchable and filtered by health, with success rate, last run and schedule
- A pipeline's recent runs (attempt groups, retries and failure category) and Run now

## Data it uses

Reads the org's pipelines and their run history (`platformClient` pipeline API). Run now starts a pipeline run
(`performActionOnPipeline` with `runOnce`); nothing else changes.

## What an org needs

At least one pipeline on a boundary's product. The app shows an empty state until there is one.
