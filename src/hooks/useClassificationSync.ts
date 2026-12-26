import { useEffect, useMemo, useState } from 'react'
import type { MutableRefObject } from 'react'
import { useApolloClient } from '@apollo/client'

import { GET_META_VALUES_FOR_PROPERTIES } from '../schema/queries'
import { evaluateRules } from '../utils/classification/evaluate'
import { pruneClassifications } from '../utils/classification/classificationStore'
import { applyPresetToElement } from '../utils/applyLegendPreset'
import type { ApplyPresetDeps } from '../utils/applyLegendPreset'
import type { Classification } from '../types/classification'
import type { ComponentStore } from '../types/base'
import type { LegendPreset } from '../types/legend'
import type { MetaProperty, MetaValue } from '../types/metaProperty'

type ValuesByProperty = Map<string, Map<string, unknown>>

interface UseClassificationSyncArgs {
    baseId: string
    isPersistedRef: MutableRefObject<boolean>
    classifications: Classification[]
    componentStore: ComponentStore
    legendPresets: LegendPreset[]
    metaProperties: MetaProperty[]
    valuesVersion: number
    readLocalValues: () => readonly MetaValue[]
    applyDeps: ApplyPresetDeps
}

function groupValues(
    values: readonly Pick<MetaValue, 'propertyId' | 'objectId' | 'value'>[],
    propertyIds: ReadonlySet<string>
): ValuesByProperty {
    const out: ValuesByProperty = new Map()
    values.forEach((v) => {
        if (!propertyIds.has(v.propertyId)) return
        let byObject = out.get(v.propertyId)
        if (!byObject) out.set(v.propertyId, (byObject = new Map()))
        byObject.set(v.objectId, v.value)
    })
    return out
}

// Keeps every classified object's legendPresetId equal to what its rule
// computes. Writes skip history: undoing a value or rule change re-runs this.
export function useClassificationSync({
    baseId,
    isPersistedRef,
    classifications,
    componentStore,
    legendPresets,
    metaProperties,
    valuesVersion,
    readLocalValues,
    applyDeps,
}: UseClassificationSyncArgs): Classification[] {
    const client = useApolloClient()

    // Rules pointing at a deleted preset or property read as the database
    // leaves them (SET NULL / CASCADE). Pruned in memory only: writing it
    // back could wipe rules if meta properties have not loaded yet.
    const rules = useMemo(
        () =>
            pruneClassifications(
                classifications,
                new Set(legendPresets.map((p) => p.id)),
                new Set(metaProperties.map((p) => p.id))
            ),
        [classifications, legendPresets, metaProperties]
    )

    const propertyKey = [...new Set(rules.map((r) => r.propertyId))]
        .sort()
        .join(',')
    const [loaded, setLoaded] = useState<{
        key: string
        values: ValuesByProperty
    } | null>(null)

    useEffect(() => {
        const ids = new Set(propertyKey ? propertyKey.split(',') : [])
        if (ids.size === 0) {
            setLoaded({ key: propertyKey, values: new Map() })
            return
        }
        if (!isPersistedRef.current) {
            setLoaded({
                key: propertyKey,
                values: groupValues(readLocalValues(), ids),
            })
            return
        }
        let cancelled = false
        client
            .query({
                query: GET_META_VALUES_FOR_PROPERTIES,
                variables: { baseId, propertyIds: [...ids] },
                fetchPolicy: 'network-only',
            })
            .then(({ data }) => {
                if (cancelled) return
                setLoaded({
                    key: propertyKey,
                    values: groupValues(data?.metaValues ?? [], ids),
                })
            })
            .catch((e) =>
                console.error('[classification] values load failed', e)
            )
        return (): void => {
            cancelled = true
        }
        // readLocalValues is read fresh on each bump of valuesVersion
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [propertyKey, valuesVersion, baseId, client, isPersistedRef])

    useEffect(() => {
        if (!loaded || loaded.key !== propertyKey || rules.length === 0) return
        const { values } = loaded
        const referencesPresets = classifications.some(
            (r) => r.fallbackPresetId || r.classes.some((c) => c.presetId)
        )
        if (referencesPresets && legendPresets.length === 0) return
        const objects = Object.values(componentStore).map((r) => ({
            id: r.id,
            componentType: r.componentType,
            datasetId: r.datasetId ?? null,
            legendPresetId: r.legendPresetId ?? null,
        }))
        const desired = evaluateRules(rules, objects, values)
        const presets = new Map(legendPresets.map((p) => [p.id, p]))
        desired.forEach((presetId, id) => {
            const current = componentStore[id]?.legendPresetId ?? null
            if (current === presetId) return
            applyPresetToElement(
                applyDeps,
                id,
                presetId ? (presets.get(presetId) ?? null) : null,
                true
            )
        })
        // applyDeps is rebuilt each render; its members are what matter
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        rules,
        classifications,
        loaded,
        propertyKey,
        componentStore,
        legendPresets,
    ])

    return rules
}
