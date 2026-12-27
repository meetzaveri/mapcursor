import type { ReactElement } from 'react'
import { useBaseContext } from '../views/Base/baseContext'
import { useMediaQueryUtils } from '../constants/exportHooks'
import type { BaseStatus } from '../hooks/useBaseAccess'

const LABELS: Record<BaseStatus, string> = {
    ready: 'View only',
    unavailable: "This map is private or doesn't exist",
    failed: "Couldn't load this map. Reload to try again",
}

const ViewOnlyBadge = (): ReactElement => {
    const { baseStatus } = useBaseContext()
    const { isMobile } = useMediaQueryUtils()
    return (
        <div
            id="mc-view-only"
            role="status"
            className={`fixed z-10 flex items-center h-10 px-3 text-xs font-medium text-ink-mid
                bg-card-bg border border-border-panel shadow-panel rounded-card ${
                    isMobile
                        ? 'bottom-4 left-[10px]'
                        : 'top-2 left-1/2 -translate-x-1/2'
                }`}
        >
            {LABELS[baseStatus]}
        </div>
    )
}

export default ViewOnlyBadge
