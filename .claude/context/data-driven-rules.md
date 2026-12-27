# Data-driven rules

A rule (`Classification`) reads one meta property and drives one style
(`styleKey`) of one element type. Each class holds its own `styleValue`;
`fallbackValue` is for objects that match no class. Rules do not use legend
presets.

## Rules paint, they never write

The record keeps the object's own style. What the rules say lives in a module
registry, `utils/classification/styleOverlay.ts`, and removing a rule restores
the original look with nothing to undo.

- **Painting** goes through `paintElement` / `repaintElement`
  (`utils/elementPaint.ts`), which apply `withOverlay(record)`. Code that
  derives something visual from a record outside them (zoom handlers, counter
  scaling, group opacity, a circle label's width) must call `withOverlay` or
  `overlayOf` itself.
- **Everything else** (saving, copying, history, export, the toolbar) reads the
  plain record. Never store the result of `withOverlay`.
- After setting a style on a shape directly, finish with `repaintElement`, or
  the edit shows through the rule.

## Flow

`useClassifications` stores the rules → `useStyleOverlay` loads the property
values, runs `evaluateRules`, calls `setOverlays` and repaints only the ids that
changed, including their copies inside a selected group.

- A rule waits until its property's values have loaded.
- Lowest `position` first; the first match wins each style. A fallback only
  applies when no rule matched that style. New rules go to the top, imported
  ones to the bottom.
- Editing a style that a rule controls saves the edit and shows a notice.

## UI

- `legendPanel.tsx` is the "Data-driven styling" panel (desktop; the mobile
  sheet is `legendPanelModal.tsx`). Code and table names stay `legend`.
- `ruleList.tsx` lists the rules in priority order. `rulePreview.tsx` draws each
  class through `PresetPreview`, so rules and presets look alike. Sizes are
  drawn relative to the largest value in the same rule.
- `ruleWizard.tsx` + `useRuleDraft.ts` add and edit rules. It is one dialog,
  mounted in `base.tsx` and opened through `ruleWizard.show(id | null)` on
  `BaseContext`. Starting values come from `autoStyles.ts`.
- `sidebar/ruleNote.tsx` shows "Set by …" in the properties toolbar.

## Adding or changing a style

A new style also needs starting values in `autoStyles.ts` and an input in
`ruleValueInput.tsx`.
`ruleStyles.ts` is the registry: which types have the style, which values are
valid, and how it maps to record columns. The keys must match the CHECK on
`legends.classification.styleKey`. Rules arrive from shared maps and imported
files, so `parseStyleValue` must keep refusing anything unexpected; colours in
particular must never allow `url()`.

`radius` is screen px for a point and metres for a radius map. While a rule sets
it, the radius map has no resize handles.
