import { useEffect, useRef, useState } from 'react'
import type {
    KeyboardEvent,
    PointerEvent as ReactPointerEvent,
    RefObject,
} from 'react'

interface UseListReorderArgs {
    listRef: RefObject<HTMLElement | null>
    // The ids as saved. Each needs an element with data-reorder-id in the list.
    saved: string[]
    onSave: (ids: string[]) => Promise<void>
}

export interface GripHandlers {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void
    onPointerUp: () => void
    onPointerCancel: () => void
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
}

export interface ListReorder {
    order: string[]
    draggingId: string | null
    gripHandlers: (id: string) => GripHandlers
}

const moved = (order: string[], id: string, to: number): string[] => {
    const next = order.filter((o) => o !== id)
    next.splice(to, 0, id)
    return next
}

// Reorders a vertical list by its grips, or by arrow keys on a focused grip.
// The new order shows while dragging and is saved once, on drop.
export function useListReorder({
    listRef,
    saved,
    onSave,
}: UseListReorderArgs): ListReorder {
    const savedKey = saved.join()
    const [order, setOrder] = useState(saved)
    const [draggingId, setDraggingId] = useState<string | null>(null)
    const orderRef = useRef(order)

    const show = (next: string[]): void => {
        orderRef.current = next
        setOrder(next)
    }

    useEffect(() => {
        show(saved)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [savedKey])

    const rowOf = (id: string): HTMLElement | undefined =>
        Array.from(
            listRef.current?.querySelectorAll<HTMLElement>(
                '[data-reorder-id]'
            ) ?? []
        ).find((el) => el.dataset.reorderId === id)

    // A drag can run past the visible part of a scrolling list.
    useEffect(() => {
        if (draggingId) rowOf(draggingId)?.scrollIntoView({ block: 'nearest' })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [order, draggingId])

    const save = (): void => {
        if (orderRef.current.join() === savedKey) return
        onSave(orderRef.current).catch(() => show(saved))
    }

    const finish = (keep: boolean): void => {
        if (!draggingId) return
        setDraggingId(null)
        if (keep) save()
        else show(saved)
    }

    return {
        order,
        draggingId,
        gripHandlers: (id) => ({
            onPointerDown: (e): void => {
                if (e.button !== 0) return
                e.currentTarget.setPointerCapture(e.pointerId)
                setDraggingId(id)
            },
            onPointerMove: (e): void => {
                if (draggingId !== id) return
                const to = orderRef.current.filter((other) => {
                    const box =
                        other === id
                            ? null
                            : rowOf(other)?.getBoundingClientRect()
                    return box && box.top + box.height / 2 < e.clientY
                }).length
                if (orderRef.current.indexOf(id) !== to) {
                    show(moved(orderRef.current, id, to))
                }
            },
            onPointerUp: (): void => finish(true),
            onPointerCancel: (): void => finish(false),
            onKeyDown: (e): void => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                e.preventDefault()
                e.stopPropagation()
                const to =
                    orderRef.current.indexOf(id) +
                    (e.key === 'ArrowUp' ? -1 : 1)
                if (to < 0 || to >= orderRef.current.length) return
                show(moved(orderRef.current, id, to))
                save()
            },
        }),
    }
}
