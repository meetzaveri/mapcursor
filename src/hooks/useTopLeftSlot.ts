import { useLayoutEffect, useState } from 'react'

import {
    MENU_BUTTON_ID,
    SHAPES_TOOLBAR_ID,
} from '../components/sidebar/shapesToolbarId'

const GAP = 8
const FALLBACK_LEFT = 60
const FALLBACK_MENU_LEFT = 10
const FALLBACK_MENU_BOTTOM = 50
const MIN_WIDTH = 180
const MEASURE_RETRIES = 10

interface TopLeftSlot {
    left: number
    width: number
    compact: boolean
    menuLeft: number
    menuBottom: number
}

export function useTopLeftSlot(
    isActive: boolean,
    maxWidth: number
): TopLeftSlot {
    const [slot, setSlot] = useState<TopLeftSlot>({
        left: FALLBACK_LEFT,
        width: maxWidth,
        compact: false,
        menuLeft: FALLBACK_MENU_LEFT,
        menuBottom: FALLBACK_MENU_BOTTOM,
    })

    useLayoutEffect(() => {
        if (!isActive) return
        let frame = 0
        let cancelled = false
        const measure = (): void => {
            if (cancelled) return
            const menu = document
                .getElementById(MENU_BUTTON_ID)
                ?.getBoundingClientRect()
            const toolbar = document
                .getElementById(SHAPES_TOOLBAR_ID)
                ?.getBoundingClientRect()
            const hasMenu = !!menu && menu.width > 0
            const left = hasMenu ? menu.right + GAP : FALLBACK_LEFT
            const menuLeft = hasMenu ? menu.left : FALLBACK_MENU_LEFT
            const menuBottom = hasMenu ? menu.bottom : FALLBACK_MENU_BOTTOM
            const room =
                toolbar && toolbar.width > 0
                    ? toolbar.left - GAP - left
                    : maxWidth
            const compact = room < MIN_WIDTH
            const width = compact ? maxWidth : Math.min(maxWidth, room)
            setSlot((prev) =>
                prev.left === left &&
                prev.width === width &&
                prev.compact === compact &&
                prev.menuLeft === menuLeft &&
                prev.menuBottom === menuBottom
                    ? prev
                    : { left, width, compact, menuLeft, menuBottom }
            )
            if (frame++ < MEASURE_RETRIES) requestAnimationFrame(measure)
        }
        measure()
        window.addEventListener('resize', measure)
        return (): void => {
            cancelled = true
            window.removeEventListener('resize', measure)
        }
    }, [isActive, maxWidth])

    return slot
}
