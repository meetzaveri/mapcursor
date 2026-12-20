import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { useBaseContext } from '../../views/Base/baseContext'
import { useMediaQueryUtils } from '../../constants/exportHooks'
import { useTopLeftSlot } from '../../hooks/useTopLeftSlot'
import { usePlaceSearch } from '../../hooks/usePlaceSearch'
import type { PlaceResult } from '../../utils/placeSearch'
import PlaceResultRow from './placeResultRow'
import SearchIcon from '../../icons/searchIcon'

const DESKTOP_WIDTH = 260
const RESULTS_WIDTH = 340
const ROOT_TOP = 8
const RESULTS_GAP = 6

const PlaceSearch = (): ReactElement | null => {
    const { goToPlace } = useBaseContext()
    const { isMobile } = useMediaQueryUtils()
    const isActive = !isMobile
    const { query, setQuery, results, searching, reset } =
        usePlaceSearch(isActive)
    const [open, setOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement | null>(null)
    const inputRef = useRef<HTMLInputElement | null>(null)

    const { left, width, compact, menuLeft, menuBottom } = useTopLeftSlot(
        isActive,
        DESKTOP_WIDTH
    )
    const collapsed = compact && !open

    useEffect(() => {
        if (compact && open) inputRef.current?.focus()
    }, [compact, open])

    useEffect(() => {
        if (!open) return
        const handleClickOutside = (e: MouseEvent): void => {
            if (rootRef.current?.contains(e.target as Node)) return
            setOpen(false)
        }
        document.addEventListener('mousedown', handleClickOutside)
        return (): void =>
            document.removeEventListener('mousedown', handleClickOutside)
    }, [open])

    useEffect(() => {
        if (!isActive) {
            setOpen(false)
            reset()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isActive])

    if (!isActive) return null

    const handlePick = (place: PlaceResult): void => {
        goToPlace(place.anchor, {
            name: place.name,
            countryCode: place.countryCode,
        })
        reset()
        inputRef.current?.blur()
        setOpen(false)
    }

    return (
        <div
            ref={rootRef}
            className="fixed"
            style={{
                top: `${ROOT_TOP}px`,
                left: `${left}px`,
                zIndex: 21,
                width: collapsed ? 'auto' : `${width}px`,
            }}
        >
            {collapsed ? (
                <button
                    type="button"
                    title="Search a place"
                    aria-label="Open place search"
                    onClick={(): void => setOpen(true)}
                    className="w-[42px] h-[42px] flex items-center justify-center bg-card-bg
                        border border-border-panel shadow-panel rounded-card text-ink-mid
                        hover:bg-sidebar cursor-pointer"
                >
                    <SearchIcon size={16} />
                </button>
            ) : (
                <div className="bg-card-bg border border-border-panel shadow-panel rounded-card px-2 py-px">
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        placeholder="Search a place…"
                        aria-label="Search a place"
                        onChange={(e): void => {
                            setQuery(e.target.value)
                            setOpen(true)
                        }}
                        onFocus={(): void => setOpen(true)}
                        onKeyDown={(e): void => {
                            if (e.key === 'Escape') {
                                setOpen(false)
                                e.currentTarget.blur()
                            }
                            if (e.key !== 'Enter') return
                            const first = results[0]
                            if (first) handlePick(first)
                        }}
                        className="w-full h-9 px-1 text-sm bg-transparent text-ink
                        border-0 outline-none placeholder:text-ink-muted"
                    />
                </div>
            )}

            {open && query.trim() !== '' && (
                <div
                    className="absolute py-1 bg-card-bg border border-border-panel
                        rounded-card shadow-card overflow-hidden"
                    style={{
                        top: `${menuBottom + RESULTS_GAP - ROOT_TOP}px`,
                        left: `${menuLeft - left}px`,
                        width: `min(${RESULTS_WIDTH}px, calc(100vw - ${menuLeft * 2}px))`,
                    }}
                >
                    {searching && (
                        <div className="px-3 py-2 text-xs text-ink-muted">
                            Searching…
                        </div>
                    )}
                    {!searching && results.length === 0 && (
                        <div className="px-3 py-2 text-xs text-ink-muted">
                            No places found
                        </div>
                    )}
                    {!searching &&
                        results.map((place) => (
                            <PlaceResultRow
                                key={place.id}
                                place={place}
                                onPick={handlePick}
                                className="px-3 py-2 text-xs"
                            />
                        ))}
                </div>
            )}
        </div>
    )
}

export default PlaceSearch
