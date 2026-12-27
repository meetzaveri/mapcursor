import type { ReactElement } from 'react'

import PresetPreview from './presetPreview'
import { stylesToRecordPatch } from '../../utils/classification/ruleStyles'
import type {
    RuleStyleKey,
    StyleValue,
} from '../../utils/classification/ruleStyles'
import type { LegendPresetType } from '../../types/legend'

interface RulePreviewProps {
    elementType: LegendPresetType
    styleKey: RuleStyleKey
    value: StyleValue
    // Every value in the rule, so that sizes are drawn relative to each other.
    siblings: readonly StyleValue[]
    size?: number
}

// Neutral look for the styles the rule leaves alone, so only its own shows.
const BASE = {
    fill: '#8A8F98',
    stroke: '#8A8F98',
    linewidth: 1.5,
    fillColor: '#8A8F98',
}
const LARGEST_RADIUS = 15
const SMALLEST_RADIUS = 3
const LARGEST_ICON = 20

// Sizes that show off the style: relative ones for a rule about size, and a
// disc large enough to read the icon for a rule about icons.
function drawnSizes(
    styleKey: RuleStyleKey,
    share: number
): { radius?: number; iconSize?: number } {
    switch (styleKey) {
        case 'radius':
            return { radius: Math.max(SMALLEST_RADIUS, LARGEST_RADIUS * share) }
        case 'icon':
            return { radius: LARGEST_RADIUS, iconSize: LARGEST_ICON }
        case 'iconSize':
            return { radius: LARGEST_RADIUS, iconSize: LARGEST_ICON * share }
        default:
            return {}
    }
}

export default function RulePreview({
    elementType,
    styleKey,
    value,
    siblings,
    size = 28,
}: RulePreviewProps): ReactElement {
    const base = { ...BASE, componentType: elementType }
    const style = {
        ...BASE,
        ...(elementType === 'route' ? { linewidth: 3 } : {}),
        // Radius maps have no border until given one, so a border rule would
        // have nothing to show.
        ...(elementType === 'circle' && styleKey.startsWith('border')
            ? { borderWidth: 4, borderColor: '#4B5058' }
            : {}),
        ...stylesToRecordPatch(base, { [styleKey]: value }, null),
        // Without an icon there would be no size to show.
        ...(styleKey === 'iconSize' ? { icon: 'marker' } : {}),
    }
    const largest = Math.max(...siblings.map(Number), Number(value))
    const share = largest > 0 ? Number(value) / largest : 1

    return (
        <PresetPreview
            elementType={elementType}
            preset={{ elementType, style }}
            size={size}
            {...drawnSizes(styleKey, share)}
        />
    )
}
