import { useCallback, useEffect, useRef } from 'react'

import { trackEvent } from '../../utils/analytics'
import type { AnalyticsEvent, AnalyticsPayload } from '../../utils/analytics'

export type EditSource = 'paste' | 'type'

type TrackOncePerOpen = (name: AnalyticsEvent, data?: AnalyticsPayload) => void

export const editSourceOf = (event: Event): EditSource =>
    (event as InputEvent).inputType === 'insertFromPaste' ? 'paste' : 'type'

export function useEditorAnalytics(open: boolean): TrackOncePerOpen {
    const sentRef = useRef(new Set<AnalyticsEvent>())

    useEffect(() => {
        if (open) sentRef.current.clear()
    }, [open])

    return useCallback((name, data) => {
        if (sentRef.current.has(name)) return
        sentRef.current.add(name)
        trackEvent(name, data)
    }, [])
}
