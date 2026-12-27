# Sharing and access

Who can open or change a base is stored as grants in `bases.access`: one row per
base and subject, with a `viewer` or `editor` role. Hasura enforces it; the UI
only mirrors it.

- The subject `public` / `*` is everyone. A `user` row is one person: the
  permissions already honour it, but nothing creates one yet.
- No row means private. The owner is `bases.base.createdBy` and needs no row.
- `bases.base.isPublic` is no longer read or written. Don't use it.

## Rules

- **Every table that belongs to a base repeats the same check** in its Hasura
  permissions: any grant to select, an `editor` grant to write. An update needs
  it as both `filter` and `check`, or a row can be moved into someone else's base
  by changing `baseId`.
- **A table with a second parent checks that parent too**
  (`classificationClass` → `classification`, `propertyValue` → `property`).
- **A denied update, delete or upsert is not an error.** Hasura returns `null` or
  0 rows, so a viewer's edit would look saved. The UI must not offer it.
- **`canEdit` has to be settled before the canvas mounts**, because `addZUI`
  captures its write functions once. `Base/index.tsx` passes the loaded row down
  for that reason.
- **Sharing mutations use `no-cache`.** Writing the base to the Apollo cache
  re-emits the load query, and its stale objects overwrite newer edits.

## In the app

- `utils/baseAccess.ts` works out `isOwner`, `canEdit` and `publicRole`;
  `hooks/useBaseAccess.ts` adds the mutations.
- `views/Base/readOnlyContext.ts` replaces the write functions on `BaseContext`
  for viewers. Add new ones there.
- `canvas/viewerInspect.ts`: for viewers, CSS turns off pointer events on every
  shape, so no element's own editor can start. Dragging pans; a click selects an
  object to read its properties.

Covered by `tests/e2e/share-access.spec.js` and `src/utils/baseAccess.test.ts`.
