import { useCallback, useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { useApolloClient } from '@apollo/client'

import {
    DELETE_CLASSIFICATION,
    INSERT_BULK_CLASSIFICATIONS,
    REORDER_CLASSIFICATIONS,
    SAVE_CLASSIFICATION,
} from '../schema/mutations'
import { generateUUID } from '../utils/misc'
import {
    classColumns,
    normalizeClassifications,
    readClassificationsLocal,
    remapClassifications,
    ruleColumns,
    writeClassificationsLocal,
} from '../utils/classification/classificationStore'
import type {
    Classification,
    ClassificationInput,
} from '../types/classification'

interface UseClassificationsArgs {
    baseId: string
    isPersistedRef: MutableRefObject<boolean>
    seed: readonly unknown[] | undefined
}

export interface UseClassificationsApi {
    classifications: Classification[]
    classificationsRef: MutableRefObject<Classification[]>
    // Saves over the rule with this id, or adds a new one when id is null.
    saveClassification: (
        id: string | null,
        input: ClassificationInput
    ) => Promise<Classification>
    deleteClassification: (id: string) => Promise<void>
    reorderClassifications: (ids: readonly string[]) => Promise<void>
    mergeIncoming: (
        incoming: readonly Classification[],
        propertyIdMap: ReadonlyMap<string, string>
    ) => Promise<void>
    persistToBase: (
        serverBaseId: string,
        propertyIdMap: ReadonlyMap<string, string>
    ) => Promise<void>
}

const insertColumns = (
    rule: Classification,
    baseId: string
): Record<string, unknown> => ({
    ...ruleColumns(rule, baseId),
    classes: {
        data: classColumns(rule, baseId).map(
            ({ classificationId: _set, ...cls }) => cls
        ),
    },
})

export function useClassifications({
    baseId,
    isPersistedRef,
    seed,
}: UseClassificationsArgs): UseClassificationsApi {
    const client = useApolloClient()
    const [classifications, setClassifications] = useState<Classification[]>([])
    const classificationsRef = useRef<Classification[]>([])

    const commit = useCallback(
        (next: Classification[]): void => {
            classificationsRef.current = next
            setClassifications(next)
            if (!isPersistedRef.current) writeClassificationsLocal(baseId, next)
        },
        [baseId, isPersistedRef]
    )

    useEffect(() => {
        const rows =
            seed !== undefined
                ? normalizeClassifications(seed)
                : readClassificationsLocal(baseId)
        classificationsRef.current = rows
        setClassifications(rows)
    }, [seed, baseId])

    // A new rule goes to the top of the list, so it wins over older ones and
    // its effect is visible straight away.
    const saveClassification = useCallback(
        async (
            id: string | null,
            input: ClassificationInput
        ): Promise<Classification> => {
            const previous = classificationsRef.current
            const existing = previous.find((r) => r.id === id)
            const rule: Classification = {
                ...input,
                id: existing?.id ?? generateUUID(),
                baseId,
                position:
                    existing?.position ??
                    Math.min(1, ...previous.map((r) => r.position)) - 1,
                createdBy: existing?.createdBy ?? null,
                classes: input.classes.map((c, position) => ({
                    ...c,
                    position,
                })),
            }
            commit(
                existing
                    ? previous.map((r) => (r.id === rule.id ? rule : r))
                    : [rule, ...previous]
            )
            if (isPersistedRef.current) {
                try {
                    await client.mutate({
                        mutation: SAVE_CLASSIFICATION,
                        variables: {
                            id: rule.id,
                            rule: {
                                ...ruleColumns(rule, baseId),
                                updatedAt: Math.floor(Date.now() / 1000),
                            },
                            classes: classColumns(rule, baseId),
                        },
                    })
                } catch (e) {
                    commit(previous)
                    throw e
                }
            }
            return rule
        },
        [baseId, client, commit, isPersistedRef]
    )

    const deleteClassification = useCallback(
        async (id: string): Promise<void> => {
            const previous = classificationsRef.current
            commit(previous.filter((r) => r.id !== id))
            if (!isPersistedRef.current) return
            try {
                await client.mutate({
                    mutation: DELETE_CLASSIFICATION,
                    variables: { id },
                })
            } catch (e) {
                commit(previous)
                throw e
            }
        },
        [client, commit, isPersistedRef]
    )

    // Rules missing from `ids` (their property is deleted) keep their relative
    // order at the end.
    const reorderClassifications = useCallback(
        async (ids: readonly string[]): Promise<void> => {
            const previous = classificationsRef.current
            const rank = new Map(ids.map((id, i) => [id, i]))
            const next = [...previous]
                .sort(
                    (a, b) =>
                        (rank.get(a.id) ?? ids.length) -
                        (rank.get(b.id) ?? ids.length)
                )
                .map((r, position) => ({ ...r, position }))
            commit(next)
            if (!isPersistedRef.current) return
            const before = new Map(previous.map((r) => [r.id, r.position]))
            const updates = next
                .filter((r) => before.get(r.id) !== r.position)
                .map((r) => ({
                    where: { id: { _eq: r.id } },
                    _set: { position: r.position },
                }))
            if (updates.length === 0) return
            try {
                await client.mutate({
                    mutation: REORDER_CLASSIFICATIONS,
                    variables: { updates },
                })
            } catch (e) {
                commit(previous)
                throw e
            }
        },
        [client, commit, isPersistedRef]
    )

    // Imported rules join the end of the list: they must not restyle objects
    // that a rule here already covers.
    const mergeIncoming = useCallback(
        async (
            incoming: readonly Classification[],
            propertyIdMap: ReadonlyMap<string, string>
        ): Promise<void> => {
            const previous = classificationsRef.current
            const first = Math.max(-1, ...previous.map((r) => r.position)) + 1
            const added = remapClassifications(incoming, {
                baseId,
                propertyIdMap,
                newId: generateUUID,
            }).map((rule, i) => ({ ...rule, position: first + i }))
            if (added.length === 0) return
            if (isPersistedRef.current) {
                await client.mutate({
                    mutation: INSERT_BULK_CLASSIFICATIONS,
                    variables: {
                        objects: added.map((r) => insertColumns(r, baseId)),
                    },
                })
            }
            commit([...classificationsRef.current, ...added])
        },
        [baseId, client, commit, isPersistedRef]
    )

    const persistToBase = useCallback(
        async (
            serverBaseId: string,
            propertyIdMap: ReadonlyMap<string, string>
        ): Promise<void> => {
            const rules = remapClassifications(classificationsRef.current, {
                baseId: serverBaseId,
                propertyIdMap,
                newId: generateUUID,
            })
            if (rules.length === 0) return
            await client.mutate({
                mutation: INSERT_BULK_CLASSIFICATIONS,
                variables: {
                    objects: rules.map((r) => insertColumns(r, serverBaseId)),
                },
            })
        },
        [client]
    )

    return {
        classifications,
        classificationsRef,
        saveClassification,
        deleteClassification,
        reorderClassifications,
        mergeIncoming,
        persistToBase,
    }
}
