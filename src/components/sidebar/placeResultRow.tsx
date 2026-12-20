import type { ReactElement } from 'react'
import { countryFlag } from '../../utils/countryFlag'
import type { PlaceResult } from '../../utils/placeSearch'

interface PlaceResultRowProps {
    place: PlaceResult
    onPick: (place: PlaceResult) => void
    className?: string
}

const PlaceResultRow = ({
    place,
    onPick,
    className = '',
}: PlaceResultRowProps): ReactElement => {
    const flag = countryFlag(place.countryCode)
    return (
        <button
            type="button"
            title={place.label}
            onClick={(): void => onPick(place)}
            className={`w-full flex items-center gap-2 text-left text-ink
                hover:bg-sidebar cursor-pointer ${className}`}
        >
            <span className="flex-1 min-w-0 truncate">{place.label}</span>
            {place.kind && (
                <span className="shrink-0 text-xs text-ink-muted">
                    {place.kind}
                </span>
            )}
            {flag && (
                <span
                    className="shrink-0 leading-none"
                    aria-label={place.countryCode?.toUpperCase()}
                >
                    {flag}
                </span>
            )}
        </button>
    )
}

export default PlaceResultRow
