## What it does

The Next.js reference app for building on ZeroBias with the v2 client. Each page is a working demo of one part of the
platform, and shows the calls it makes so a developer can copy them.

## Who it's for

Developers building their own ZeroBias app in React or Next.js, who want a working example of sign-in, org switching
and the platform's APIs to start from.

## Features

- Products: search the catalog's products.
- Key-Value: read and write the signed-in user's key-value pairs.
- Projects, Boards and Tasks: list, open, create and edit them, with comments on tasks.
- Module: pick a connection and call a module through it.
- Each call is shown with its code, next to its result.
- Identity and org switching in the header; creating an API key from the user menu.

## Data it uses

The signed-in user's org through the v2 client (`@zerobias-com/zerobias-client`) and its SDKs: products, the user's
key-value pairs, projects, boards, tasks and their comments, connections and modules. It writes only when you use a
create or edit form: key-value pairs, projects, boards, tasks and comments.

## What an org needs

Nothing to read the catalog's products. The project, board, task and module demos show the org's own; a module call
needs a connection in the org.
