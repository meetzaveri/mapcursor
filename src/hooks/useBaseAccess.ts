import { useState } from 'react'
import { useMutation } from '@apollo/client'
import {
    SET_PUBLIC_ACCESS,
    SHARE_PERSISTED_BASE,
    STOP_SHARING_BASE,
} from '../schema/mutations'
import { resolveBaseAccess } from '../utils/baseAccess'
import type {
    AccessRole,
    BaseAccess,
    BaseAccessRow,
} from '../utils/baseAccess'
import type { MapAnchor } from '../baseTypes/types'

export type BaseStatus = 'ready' | 'unavailable' | 'failed'

interface UseBaseAccessArgs {
    baseId: string
    isPersisted: boolean
    // Null: no such base, or no access to it. Undefined: not loaded.
    row: BaseAccessRow | null | undefined
    failed: boolean
}

export interface BaseAccessApi extends BaseAccess {
    status: BaseStatus
    grantPublic: (baseId: string, role: AccessRole) => Promise<void>
    sharePersisted: (
        role: AccessRole,
        landing: MapAnchor | null
    ) => Promise<void>
    stopSharing: () => Promise<void>
}

const LOCAL_ACCESS: BaseAccess = {
    isOwner: true,
    canEdit: true,
    publicRole: null,
}

export function useBaseAccess({
    baseId,
    isPersisted,
    row,
    failed,
}: UseBaseAccessArgs): BaseAccessApi {
    // Caveat: these must stay out of the Apollo cache. A cache write to the
    // base re-emits the load query, whose stale objects would overwrite edits
    // made since the page opened.
    const options = { fetchPolicy: 'no-cache' } as const
    const [setPublicAccess] = useMutation(SET_PUBLIC_ACCESS, options)
    const [sharePersistedBase] = useMutation(SHARE_PERSISTED_BASE, options)
    const [stopSharingBase] = useMutation(STOP_SHARING_BASE, options)

    const [changed, setChanged] = useState<{
        baseId: string
        publicRole: AccessRole | null
    } | null>(null)

    const loaded = isPersisted
        ? resolveBaseAccess(row, localStorage.getItem('userId'))
        : LOCAL_ACCESS
    const publicRole =
        changed?.baseId === baseId ? changed.publicRole : loaded.publicRole

    const grantPublic = async (
        targetId: string,
        role: AccessRole
    ): Promise<void> => {
        const { data } = await setPublicAccess({
            variables: { baseId: targetId, role },
        })
        if (!data?.access) throw new Error('Sharing was not saved')
    }

    const sharePersisted = async (
        role: AccessRole,
        landing: MapAnchor | null
    ): Promise<void> => {
        const { data } = await sharePersistedBase({
            variables: {
                id: baseId,
                role,
                landingLng: landing?.lngLat[0] ?? null,
                landingLat: landing?.lngLat[1] ?? null,
                landingZoom: landing?.zoom ?? null,
            },
        })
        if (!data?.access) throw new Error('Sharing was not saved')
        setChanged({ baseId, publicRole: role })
    }

    const stopSharing = async (): Promise<void> => {
        const { data } = await stopSharingBase({ variables: { baseId } })
        if (!data?.access) throw new Error('Sharing was not stopped')
        setChanged({ baseId, publicRole: null })
    }

    return {
        ...loaded,
        publicRole,
        status:
            !isPersisted || row ? 'ready' : failed ? 'failed' : 'unavailable',
        grantPublic,
        sharePersisted,
        stopSharing,
    }
}
