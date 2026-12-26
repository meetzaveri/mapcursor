import { useCallback, useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { useApolloClient } from '@apollo/client'

import {
    DELETE_CLASSIFICATION,
    INSERT_BULK_CLASSIFICATIONS,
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
    saveClassification: (input: ClassificationInput) => Promise<Classification>
    deleteClassification: (id: string) => Promise<void>
    replaceClassifications: (next: Classification[]) => void
    persistToBase: (
        serverBaseId: string,
        presetIdMap: ReadonlyMap<string, string>,
        propertyIdMap: ReadonlyMap<string, string>
    ) => Promise<void>
}

const sameScope = (a: Classification, b: ClassificationInput): boolean =>
    a.elementType === b.elementType && a.datasetId === b.datasetId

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

    // One rule per element type and scope: saving into an occupied scope
    // replaces that rule in place (same id), which the unique index requires.
    const saveClassification = useCallback(
        async (input: ClassificationInput): Promise<Classification> => {
            const previous = classificationsRef.current
            const existing = previous.find((r) => sameScope(r, input))
            const rule: Classification = {
                ...input,
                id: existing?.id ?? generateUUID(),
                baseId,
                position: existing?.position ?? previous.length,
                createdBy: existing?.createdBy ?? null,
                classes: input.classes.map((c, position) => ({
                    ...c,
                    position,
                })),
            }
            commit(
                existing
                    ? previous.map((r) => (r.id === rule.id ? rule : r))
                    : [...previous, rule]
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

    const replaceClassifications = useCallback(
        (next: Classification[]): void => commit(next),
        [commit]
    )

    const persistToBase = useCallback(
        async (
            serverBaseId: string,
            presetIdMap: ReadonlyMap<string, string>,
            propertyIdMap: ReadonlyMap<string, string>
        ): Promise<void> => {
            const rules = remapClassifications(classificationsRef.current, {
                baseId: serverBaseId,
                presetIdMap,
                propertyIdMap,
                newId: generateUUID,
            })
            if (rules.length === 0) return
            await client.mutate({
                mutation: INSERT_BULK_CLASSIFICATIONS,
                variables: {
                    objects: rules.map((rule) => ({
                        ...ruleColumns(rule, serverBaseId),
                        classes: {
                            data: classColumns(rule, serverBaseId).map(
                                ({ classificationId: _set, ...cls }) => cls
                            ),
                        },
                    })),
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
        replaceClassifications,
        persistToBase,
    }
}
