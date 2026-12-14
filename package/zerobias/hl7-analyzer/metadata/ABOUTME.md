## What it does

Looks at live HL7 v2 traffic captured by a ZeroBias Hub MLLP receiver. **Messages** finds a message, checks it
against its HL7 schema and shows exactly where and why it doesn't conform, in the parsed message and in the raw ER7
text side by side, or validates a whole result set and groups the findings by defect. **Channels** compares two
receiving ports over a date range: what both carry, what only one carries, and where two copies of the same message
disagree field by field.

## Who it's for

Integration and interface analysts who run HL7 feeds: checking that an interface sends conformant messages, and
finding out whether two channels carry the same events before retiring or re-pointing one.

## Features

- Search the feed by structure, receiving port, sending app, HL7 version, control id and received time; the filters
  run on the receiver, so counts are real totals.
- Validate one message, or a whole result set, against its HL7 schema, with each finding located in the message.
- The parsed message and its ER7 wire text side by side.
- Compare two channels by business key (patient account, event type, recorded time; editable) or by full content,
  with overlap, messages on both or only one, and field-level conflicts.
- Your feed choice is remembered per org.

## Data it uses

A Hub connection deployed from the HL7 v2 receiver module (`@zerobias-org/module-hl7-v2`), through the platform's
DataProducer interface: it searches the message collections and calls the module's `er7` and `validate` functions.
It only reads; it never writes anything back.

## What an org needs

A ZeroBias Hub node running the HL7 v2 MLLP receiver module, with a connection receiving the HL7 feed to analyze.
