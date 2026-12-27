export type AccessRole = 'viewer' | 'editor'

export interface AccessRow {
    subjectType: string
    subjectId: string
    role: string
}

export interface BaseAccessRow {
    createdBy?: string | null
    access?: readonly AccessRow[] | null
}

export interface BaseAccess {
    isOwner: boolean
    canEdit: boolean
    publicRole: AccessRole | null
}

const toRole = (role: string | undefined): AccessRole | null =>
    role === 'viewer' || role === 'editor' ? role : null

// Hasura enforces access. This only decides what the UI offers.
export function resolveBaseAccess(
    row: BaseAccessRow | null | undefined,
    userId: string | null
): BaseAccess {
    if (!row) return { isOwner: false, canEdit: false, publicRole: null }
    const grants = row.access ?? []
    const isOwner = !!userId && row.createdBy === userId
    const publicRole = toRole(
        grants.find((g) => g.subjectType === 'public')?.role
    )
    const ownRole = toRole(
        grants.find((g) => g.subjectType === 'user' && g.subjectId === userId)
            ?.role
    )
    return {
        isOwner,
        canEdit: isOwner || publicRole === 'editor' || ownRole === 'editor',
        publicRole,
    }
}
