import { useEffect, useState } from 'react'

import {
    loadIconPaths,
    loadedIconPaths,
} from '../../utils/mapIcons/iconLibrary'
import type { IconPaths } from '../../utils/mapIcons/iconLibrary'

export function useIconPaths(needed: boolean): {
    paths: IconPaths | null
    failed: boolean
} {
    const [paths, setPaths] = useState<IconPaths | null>(loadedIconPaths)
    const [failed, setFailed] = useState(false)
    const shouldLoad = needed && !paths

    useEffect(() => {
        if (!shouldLoad) return
        let cancelled = false
        setFailed(false)
        loadIconPaths()
            .then((loaded) => !cancelled && setPaths(loaded))
            .catch(() => !cancelled && setFailed(true))
        return (): void => {
            cancelled = true
        }
    }, [shouldLoad])

    return { paths, failed }
}
