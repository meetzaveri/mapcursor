import { stylesToRecordPatch } from './ruleStyles'
import type { RuleStyleKey, RuleStyles } from './ruleStyles'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RecordLike = any

export interface ObjectOverlay {
    styles: RuleStyles
    // Which rule set each style, for telling the user what drives it.
    ruleIds: Partial<Record<RuleStyleKey, string>>
}

export type Overlays = ReadonlyMap<string, ObjectOverlay>

// Element props are frozen at mount and painting happens outside React, so
// what the rules say lives here, where every painter can read it.
let overlays: Overlays = new Map()
let unitsPerMeter: number | null = null

export function overlayOf(id: string | undefined): ObjectOverlay | undefined {
    return id ? overlays.get(id) : undefined
}

// The record as it should look: its own style with the rules on top. For
// painting only. Saving, copying and the toolbar read the record itself.
export function withOverlay(record: RecordLike): RecordLike {
    const overlay = overlayOf(record?.id)
    if (!overlay) return record
    return {
        ...record,
        ...stylesToRecordPatch(record, overlay.styles, unitsPerMeter),
    }
}

const sameStyles = (a?: RuleStyles, b?: RuleStyles): boolean => {
    const left = Object.entries(a ?? {})
    return (
        left.length === Object.keys(b ?? {}).length &&
        left.every(([key, value]) => b?.[key as RuleStyleKey] === value)
    )
}

// Returns the ids whose look changed.
export function setOverlays(next: Overlays, scale: number | null): Set<string> {
    const previous = overlays
    const rescaled = scale !== unitsPerMeter
    overlays = next
    unitsPerMeter = scale
    const changed = new Set<string>()
    new Set([...previous.keys(), ...next.keys()]).forEach((id) => {
        const styles = next.get(id)?.styles
        if (
            !sameStyles(previous.get(id)?.styles, styles) ||
            (rescaled && styles?.radius !== undefined)
        ) {
            changed.add(id)
        }
    })
    return changed
}
