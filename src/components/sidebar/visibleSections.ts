import { discLabelOf } from '../../factory/discLabel'
import { isElementStyleKey, supportsStyleKey } from '../../utils/elementStyle'

const CIRCLE_LABEL_SECTIONS = new Set(['textColor', 'textSize', 'textFont'])

// The newer style sections edit an existing object; they have no default to
// set for the next one drawn, so they wait for a selection. A group shows
// only those at least one member supports.
export function selectionSections(
    sections: readonly string[],
    componentTypes: readonly string[]
): string[] {
    return sections.filter((section) => {
        if (section === 'circleRadius') return componentTypes[0] === 'circle'
        if (!isElementStyleKey(section)) return true
        return componentTypes.some((type) => supportsStyleKey(type, section))
    })
}

export function visibleSections(
    setKey: string,
    sections: readonly string[],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    record: any
): string[] {
    if (setKey !== 'CIRCLE' || !record) return [...sections]
    if (discLabelOf(record).trim() !== '') return [...sections]
    return sections.filter((s) => !CIRCLE_LABEL_SECTIONS.has(s))
}
