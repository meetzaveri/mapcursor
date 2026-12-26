import type { ReactElement } from 'react'
import Button from '../common/button'
import type { GeoJsonSummary } from '../../utils/geojson/summarizeGeoJson'

interface GeoJsonImportBodyProps {
    summary: GeoJsonSummary
    onAdd?: () => void
    onCancel: () => void
}

const NOUNS: [keyof GeoJsonSummary['counts'], string, string][] = [
    ['area', 'area', 'areas'],
    ['route', 'route', 'routes'],
    ['point', 'point', 'points'],
]

function listPhrase(parts: string[]): string {
    if (parts.length <= 1) return parts.join('')
    return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

const MAX_NAMES_SHOWN = 4

export default function GeoJsonImportBody({
    summary,
    onAdd,
    onCancel,
}: GeoJsonImportBodyProps): ReactElement {
    const found = listPhrase(
        NOUNS.filter(([key]) => summary.counts[key] > 0).map(
            ([key, one, many]) =>
                `${summary.counts[key].toLocaleString()} ${summary.counts[key] === 1 ? one : many}`
        )
    )
    const names = summary.propertyNames
    const shown = names.slice(0, MAX_NAMES_SHOWN).join(', ')
    const more = names.length > MAX_NAMES_SHOWN ? ', …' : ''

    return (
        <>
            <h2 className="text-lg font-semibold mb-2">Add GeoJSON to map</h2>
            <p className="text-sm text-neutrals-n700 mb-1">Found {found}.</p>
            {names.length > 0 && (
                <p className="text-xs text-neutrals-n700 mb-1">
                    {names.length} {names.length === 1 ? 'property' : 'properties'} ({shown}
                    {more}) will be added as meta properties.
                </p>
            )}
            {summary.skipped > 0 && (
                <p className="text-xs text-neutrals-n700 mb-1">
                    {summary.skipped} feature{summary.skipped === 1 ? '' : 's'} without
                    a usable shape will be skipped.
                </p>
            )}
            <div className="flex gap-2 mt-4">
                <Button intent="primary" size="medium" label="Add to map" onClick={onAdd} />
                <Button intent="secondary" size="medium" label="Cancel" onClick={onCancel} />
            </div>
        </>
    )
}
