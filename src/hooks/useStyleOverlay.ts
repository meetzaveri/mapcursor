import { useEffect, useMemo, useState } from 'react'
import type { MutableRefObject } from 'react'
import { useApolloClient } from '@apollo/client'

import { GET_META_VALUES_FOR_PROPERTIES } from '../schema/queries'
import { evaluateRules } from '../utils/classification/evaluate'
import { setOverlays } from '../utils/classification/styleOverlay'
import type { Overlays } from '../utils/classification/styleOverlay'
import { repaintByIds } from '../utils/elementPaint'
import { scheduleRender } from '../utils/renderScheduler'
import type { Classification } from '../types/classification'
import type { ComponentStore } from '../types/base'
import type { MetaProperty, MetaValue } from '../types/metaProperty'

type ValuesByProperty = Map<string, Map<string, unknown>>

interface UseStyleOverlayArgs {
    baseId: string
    isPersistedRef: MutableRefObject<boolean>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    twoJSInstance: any
    classifications: Classification[]
    componentStore: ComponentStore
    metaProperties: MetaProperty[]
    valuesVersion: number
    readLocalValues: () => readonly MetaValue[]
    unitsPerMeter: number | null
}

export interface StyleOverlayApi {
    rules: Classification[]
    ruleCounts: ReadonlyMap<string, number>
    ruleOverlays: Overlays
}

// Every requested property gets an entry, so "has no values" can be told
// apart from "not loaded yet".
function groupValues(
    values: readonly Pick<MetaValue, 'propertyId' | 'objectId' | 'value'>[],
    propertyIds: readonly string[]
): ValuesByProperty {
    const out: ValuesByProperty = new Map(
        propertyIds.map((id) => [id, new Map()])
    )
    values.forEach((v) => out.get(v.propertyId)?.set(v.objectId, v.value))
    return out
}

// Evaluates the data-driven rules and paints the result over the objects.
// Nothing is saved to them, so removing a rule brings their own look back.
export function useStyleOverlay({
    baseId,
    isPersistedRef,
    twoJSInstance,
    classifications,
    componentStore,
    metaProperties,
    valuesVersion,
    readLocalValues,
    unitsPerMeter,
}: UseStyleOverlayArgs): StyleOverlayApi {
    const client = useApolloClient()

    // Rules on a deleted property are hidden rather than deleted: properties
    // may not have loaded yet, and undoing the delete brings them back.
    const rules = useMemo(() => {
        const live = new Set(metaProperties.map((p) => p.id))
        return classifications.filter((r) => live.has(r.propertyId))
    }, [classifications, metaProperties])

    const propertyKey = [...new Set(rules.map((r) => r.propertyId))]
        .sort()
        .join(',')
    const [values, setValues] = useState<ValuesByProperty>(new Map())

    useEffect(() => {
        const ids = propertyKey ? propertyKey.split(',') : []
        if (ids.length === 0 || !isPersistedRef.current) {
            setValues(groupValues(ids.length ? readLocalValues() : [], ids))
            return
        }
        let cancelled = false
        client
            .query({
                query: GET_META_VALUES_FOR_PROPERTIES,
                variables: { baseId, propertyIds: ids },
                fetchPolicy: 'network-only',
            })
            .then(({ data }) => {
                if (cancelled) return
                setValues(groupValues(data?.metaValues ?? [], ids))
            })
            .catch((e) => console.error('[rules] values load failed', e))
        return (): void => {
            cancelled = true
        }
        // readLocalValues is read fresh on each bump of valuesVersion
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [propertyKey, valuesVersion, baseId, client, isPersistedRef])

    const { overlays, counts } = useMemo(
        () =>
            evaluateRules(
                rules.filter((r) => values.has(r.propertyId)),
                Object.values(componentStore),
                values
            ),
        [rules, values, componentStore]
    )

    useEffect(() => {
        const changed = setOverlays(overlays, unitsPerMeter)
        if (changed.size === 0) return
        repaintByIds(twoJSInstance, changed)
        scheduleRender(twoJSInstance)
    }, [overlays, unitsPerMeter, twoJSInstance])

    useEffect(
        () => (): void => {
            setOverlays(new Map(), null)
        },
        []
    )

    return { rules, ruleCounts: counts, ruleOverlays: overlays }
}
