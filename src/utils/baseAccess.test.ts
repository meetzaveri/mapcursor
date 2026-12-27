import { describe, expect, it } from 'vitest'
import { resolveBaseAccess } from './baseAccess'

const everyone = (role: string) => ({
    subjectType: 'public',
    subjectId: '*',
    role,
})
const person = (subjectId: string, role: string) => ({
    subjectType: 'user',
    subjectId,
    role,
})

describe('resolveBaseAccess', () => {
    it('lets the owner edit a private or view-only base', () => {
        expect(resolveBaseAccess({ createdBy: 'me', access: [] }, 'me')).toEqual(
            { isOwner: true, canEdit: true, publicRole: null }
        )
        expect(
            resolveBaseAccess(
                { createdBy: 'me', access: [everyone('viewer')] },
                'me'
            )
        ).toEqual({ isOwner: true, canEdit: true, publicRole: 'viewer' })
    })

    it('follows the public role for everyone else', () => {
        const row = (role: string) => ({
            createdBy: 'me',
            access: [everyone(role)],
        })
        expect(resolveBaseAccess(row('viewer'), 'other').canEdit).toBe(false)
        expect(resolveBaseAccess(row('editor'), 'other').canEdit).toBe(true)
    })

    it('uses a personal grant, but only for that person', () => {
        const row = {
            createdBy: 'me',
            access: [everyone('viewer'), person('friend', 'editor')],
        }
        expect(resolveBaseAccess(row, 'friend').canEdit).toBe(true)
        expect(resolveBaseAccess(row, 'other').canEdit).toBe(false)
    })

    it('never treats a missing user as the owner of an ownerless base', () => {
        const row = { createdBy: null, access: [everyone('viewer')] }
        expect(resolveBaseAccess(row, null)).toEqual({
            isOwner: false,
            canEdit: false,
            publicRole: 'viewer',
        })
    })

    it('denies editing when the base could not be read', () => {
        expect(resolveBaseAccess(null, 'me').canEdit).toBe(false)
        expect(resolveBaseAccess(undefined, 'me').canEdit).toBe(false)
    })
})
