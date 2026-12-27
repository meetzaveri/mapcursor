import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'

import {
    ICON_VIEWBOX,
    iconLabel,
    searchIcons,
} from '../../utils/mapIcons/iconLibrary'
import { useIconPaths } from './useIconPaths'
import { MIXED } from '../../utils/groupInspect'

interface IconPickerProps {
    value: unknown
    onChange: (icon: string | null) => void
    // Names the button for one of several pickers. The value is then required,
    // so there is no row title and no way to clear it.
    label?: string
}

function IconGlyph({ d, size }: { d: string; size: number }): ReactElement {
    return (
        <svg
            width={size}
            height={size}
            viewBox={`0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}`}
            fill="currentColor"
            aria-hidden="true"
        >
            <path d={d} />
        </svg>
    )
}

export default function IconPicker({
    value,
    onChange,
    label,
}: IconPickerProps): ReactElement {
    const selected = typeof value === 'string' && value !== MIXED ? value : null
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')
    const { paths, failed } = useIconPaths(open || selected !== null)

    const names = useMemo(
        () => searchIcons(Object.keys(paths ?? {}).sort(), query),
        [paths, query]
    )
    const selectedPath = selected ? paths?.[selected] : undefined
    const summary =
        value === MIXED ? 'Mixed' : selected ? iconLabel(selected) : 'None'

    return (
        <div
            data-section="icon"
            className={label ? 'w-44 ml-auto text-xs' : 'pt-3 px-2 text-xs'}
        >
            <div className="flex items-center justify-between gap-2">
                {!label && <span className="text-ink-muted">Icon</span>}
                <button
                    type="button"
                    aria-expanded={open}
                    aria-label={`${label ?? 'Choose icon'}, current: ${summary}`}
                    onClick={(): void => setOpen((o) => !o)}
                    className={`${label ? 'ml-auto ' : ''}flex items-center gap-1.5 max-w-36 h-7 px-2 rounded-md border text-ink ${
                        open
                            ? 'border-accent-dark bg-accent/10'
                            : 'border-border-card hover:bg-sidebar'
                    }`}
                >
                    {selectedPath && <IconGlyph d={selectedPath} size={14} />}
                    <span className="truncate">{summary}</span>
                </button>
            </div>
            {open && (
                <div className="mt-2">
                    <input
                        type="search"
                        value={query}
                        onChange={(e): void => setQuery(e.target.value)}
                        onKeyDown={(e): void => e.stopPropagation()}
                        placeholder="Search icons"
                        aria-label="Search icons"
                        className="w-full h-8 px-2 bg-card-bg text-ink border border-border-card
                            rounded-md focus:outline-none focus:border-accent"
                    />
                    {selected && !label && (
                        <button
                            type="button"
                            onClick={(): void => onChange(null)}
                            className="w-full h-7 mt-1 rounded text-ink-mid hover:bg-sidebar"
                        >
                            Remove icon
                        </button>
                    )}
                    <div
                        role="group"
                        aria-label="Icons"
                        className="grid p-px grid-cols-6 gap-1 mt-1 max-h-40 overflow-y-auto"
                    >
                        {names.map((name) => (
                            <button
                                key={name}
                                type="button"
                                title={iconLabel(name)}
                                aria-label={iconLabel(name)}
                                aria-pressed={name === selected}
                                onClick={(): void => {
                                    onChange(name)
                                    if (label) setOpen(false)
                                }}
                                className={`h-7 flex items-center justify-center rounded text-ink ${
                                    name === selected
                                        ? 'bg-accent/10 ring-1 ring-accent-dark'
                                        : 'hover:bg-sidebar'
                                }`}
                            >
                                <IconGlyph d={paths?.[name] ?? ''} size={16} />
                            </button>
                        ))}
                    </div>
                    {(failed || !paths || names.length === 0) && (
                        <p className="py-2 text-center text-ink-muted">
                            {failed
                                ? 'Could not load icons. Close and try again.'
                                : !paths
                                  ? 'Loading icons…'
                                  : `No icons match “${query}”`}
                        </p>
                    )}
                    <p className="mt-1.5 text-[11px] text-ink-muted">
                        Icons:{' '}
                        <a
                            href="https://labs.mapbox.com/maki-icons/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-ink"
                        >
                            Maki
                        </a>{' '}
                        by Mapbox
                    </p>
                </div>
            )}
        </div>
    )
}
