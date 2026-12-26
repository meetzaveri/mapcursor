import { useCallback } from 'react'
import type { MutableRefObject } from 'react'
import { useApolloClient } from '@apollo/client'

import { GET_META_VALUES_FOR_PROPERTIES } from '../schema/queries'
import type { MetaValue } from '../types/metaProperty'

export interface PropertyValue {
    objectId: string
    value: unknown
}

export function usePropertyValuesLoader({
    baseId,
    isPersistedRef,
    readLocalValues,
}: {
    baseId: string
    isPersistedRef: MutableRefObject<boolean>
    readLocalValues: () => readonly MetaValue[]
}): (propertyId: string) => Promise<PropertyValue[]> {
    const client = useApolloClient()
    return useCallback(
        async (propertyId: string): Promise<PropertyValue[]> => {
            if (!isPersistedRef.current) {
                return readLocalValues()
                    .filter((v) => v.propertyId === propertyId)
                    .map(({ objectId, value }) => ({ objectId, value }))
            }
            const { data } = await client.query({
                query: GET_META_VALUES_FOR_PROPERTIES,
                variables: { baseId, propertyIds: [propertyId] },
                fetchPolicy: 'network-only',
            })
            return (data?.metaValues ?? []).map(({ objectId, value }) => ({
                objectId,
                value,
            }))
        },
        // readLocalValues reads storage each call; its identity is irrelevant
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [baseId, client, isPersistedRef]
    )
}
