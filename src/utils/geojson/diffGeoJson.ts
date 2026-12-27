import {
    makeLngLatToSurface,
    surfaceUnitsPerMeter,
} from '../../baseTypes/mercator'
import { readGeometry, setGeometry } from '../geometry'
import { META_NAME_MAX_LENGTH, validateMetaValue } from '../metaValue'
import { buildRecord, projectGeometry } from './buildGeoJsonImport'
import { GeoJsonImportError, parseGeoJson } from './parseGeoJson'
import {
    groupValuesByObject,
    isEditorObject,
    roundCoord,
    serializeRecord,
    stableStringify,
} from './serializeGeoJson'
import { RADIUS_KEY, splitStyle, stylePatch } from './simplestyle'
import type { EditorObjectType } from './simplestyle'
import type { ImportFeature } from './parseGeoJson'
import type { MapAnchor } from '../../baseTypes/types'
import type { HistoryEntry } from '../../hooks/useComponentHistory'
import type { MetaHistoryOp } from '../../hooks/useMetaProperties'
import type {
    ComponentRecord,
    ComponentStore,
    SurfaceGeometry,
} from '../../types/base'
import type {
    MetaProperty,
    MetaPropertyType,
    MetaValue,
} from '../../types/metaProperty'

export interface DiffInput {
    raw: unknown
    components: ComponentStore
    anchor: MapAnchor
    metaProperties: readonly MetaProperty[]
    metaValues: readonly MetaValue[]
    baseId: string
    userId: string | null
    newId: () => string
}

export interface EditorChange {
    entries: HistoryEntry[]
    added: number
    updated: number
    removed: number
    // New ids the text does not have yet: the editor must rewrite it.
    assignedIds: boolean
}

export type DiffResult =
    { ok: true; change: EditorChange } | { ok: false; error: string }

const STYLE_FIELDS = [
    'fill',
    'stroke',
    'linewidth',
    'opacity',
    'width',
    'height',
] as const

const fail = (error: string): DiffResult => ({ ok: false, error })
const featureName = (f: ImportFeature): string =>
    `Feature ${f.featureIndex + 1}`

function targetType(feature: ImportFeature): EditorObjectType {
    const radius = feature.properties[RADIUS_KEY]
    if (
        feature.componentType === 'point' &&
        typeof radius === 'number' &&
        radius > 0
    ) {
        return 'circle'
    }
    return feature.componentType
}

function roundedGeometry(g: SurfaceGeometry): unknown {
    const round = (v: unknown): unknown =>
        typeof v === 'number'
            ? roundCoord(v)
            : Array.isArray(v)
              ? v.map(round)
              : v
    return { type: g.type, coordinates: round(g.coordinates) }
}

function shapeOf(coords: unknown): unknown {
    if (!Array.isArray(coords)) return null
    if (typeof coords[0] === 'number') return 'p'
    return coords.map(shapeOf)
}

// Same type and the same vertex count in every ring: the mounted shape can
// be moved in place. Anything else is remounted under a new id.
function sameStructure(a: SurfaceGeometry, b: SurfaceGeometry): boolean {
    return (
        a.type === b.type &&
        stableStringify(shapeOf(a.coordinates)) ===
            stableStringify(shapeOf(b.coordinates))
    )
}

function cleanName(key: string): string {
    return key.trim().slice(0, META_NAME_MAX_LENGTH)
}

function asMetaInput(value: unknown, type: MetaPropertyType): unknown {
    if (type === 'number' || type === 'integer') return value
    if (value !== null && typeof value === 'object')
        return JSON.stringify(value)
    if (typeof value === 'boolean' || typeof value === 'number')
        return String(value)
    return value
}

function inferType(values: readonly unknown[]): MetaPropertyType {
    return values.length > 0 &&
        values.every((v) => typeof v === 'number' && Number.isFinite(v))
        ? 'number'
        : 'text'
}

interface PendingCell {
    objectId: string
    objectType: EditorObjectType
    name: string
    value: unknown
    feature: ImportFeature
}

export function diffGeoJson(input: DiffInput): DiffResult {
    let parsed
    try {
        parsed = parseGeoJson(input.raw, { allowEmpty: true })
    } catch (e) {
        if (e instanceof GeoJsonImportError) return fail(e.message)
        throw e
    }
    const skipped = Object.values(parsed.skipped).reduce((a, b) => a + b, 0)
    if (skipped > 0) {
        return fail(
            `${skipped} feature${skipped === 1 ? ' has' : 's have'} a missing or invalid geometry. Fix ${skipped === 1 ? 'it' : 'them'} to apply your changes.`
        )
    }

    const { anchor } = input
    const unitsPerMeter = surfaceUnitsPerMeter(anchor)
    const toSurface = makeLngLatToSurface(anchor)
    const current = new Map(
        Object.values(input.components)
            .filter(isEditorObject)
            .map((r) => [r.id, r])
    )
    const propertiesById = new Map(input.metaProperties.map((p) => [p.id, p]))
    const valuesByObject = groupValuesByObject(input.metaValues)
    const lookups = { propertiesById, valuesByObject }

    const entries: HistoryEntry[] = []
    const cells: PendingCell[] = []
    const valuedObjects = new Set<string>()
    const claimed = new Set<string>()
    let added = 0
    let updated = 0
    let assignedIds = false
    let nextPosition =
        Math.max(
            0,
            ...Object.values(input.components).map((r) => r.position ?? 0)
        ) + 1

    const queueCells = (
        objectId: string,
        objectType: EditorObjectType,
        rest: Record<string, unknown>,
        feature: ImportFeature
    ): void => {
        valuedObjects.add(objectId)
        Object.entries(rest).forEach(([key, value]) => {
            if (value === null || value === undefined) return
            cells.push({
                objectId,
                objectType,
                name: cleanName(key),
                value,
                feature,
            })
        })
    }

    const create = (
        feature: ImportFeature,
        type: EditorObjectType,
        geometry: SurfaceGeometry,
        style: Partial<ComponentRecord>,
        rest: Record<string, unknown>,
        base?: ComponentRecord
    ): void => {
        const id = input.newId()
        const fresh = buildRecord(
            { componentType: type, sourceFeatureId: null },
            id,
            geometry,
            {
                baseId: input.baseId,
                datasetId: base?.datasetId ?? null,
                userId: input.userId,
            },
            {}
        )
        // A shape that keeps its type keeps its look and preset; one that
        // changes type starts from that type's defaults.
        const sameType = base?.componentType === type
        const kept: Partial<ComponentRecord> = {}
        if (base && sameType) {
            STYLE_FIELDS.forEach((k) => {
                if (base[k] !== undefined) {
                    ;(kept as Record<string, unknown>)[k] = base[k]
                }
            })
        }
        const record: ComponentRecord = {
            ...fresh,
            ...kept,
            ...style,
            origin: base?.origin ?? 'geojson',
            legendPresetId: sameType ? (base?.legendPresetId ?? null) : null,
            position: base?.position ?? nextPosition++,
        }
        entries.push({ action: 'ADD', id, componentInfo: record })
        queueCells(id, type, rest, feature)
        if (base) copyImageValues(base.id, id, type)
        assignedIds = true
    }

    const imageOps: MetaHistoryOp[] = []
    const copyImageValues = (
        fromId: string,
        toId: string,
        type: EditorObjectType
    ): void => {
        ;(valuesByObject.get(fromId) ?? []).forEach((v) => {
            if (propertiesById.get(v.propertyId)?.type !== 'image') return
            imageOps.push({
                kind: 'setValue',
                prev: null,
                next: {
                    ...v,
                    id: input.newId(),
                    objectId: toId,
                    objectType: type,
                },
            })
        })
    }

    for (const feature of parsed.features) {
        const type = targetType(feature)
        const { style, rest } = splitStyle(type, feature.properties)
        const styled = stylePatch(type, style, unitsPerMeter)
        if (!styled.ok) return fail(`${featureName(feature)}: ${styled.error}`)
        const geometry = projectGeometry(feature.geometry, toSurface)

        const existingId =
            feature.explicitId &&
            current.has(feature.explicitId) &&
            !claimed.has(feature.explicitId)
                ? feature.explicitId
                : null
        if (!existingId) {
            create(feature, type, geometry, styled.patch, rest)
            added++
            continue
        }
        claimed.add(existingId)
        const existing = current.get(existingId)!
        const canonical = serializeRecord(
            existing,
            {
                anchor,
                metaProperties: input.metaProperties,
                metaValues: input.metaValues,
            },
            lookups
        )
        const mine = {
            geometry: roundedGeometry(feature.geometry),
            properties: feature.properties,
        }
        if (
            canonical &&
            stableStringify(mine) ===
                stableStringify({
                    geometry: canonical.geometry,
                    properties: canonical.properties,
                })
        ) {
            continue
        }

        const oldGeometry = readGeometry(existing)!
        const geometryChanged =
            stableStringify(roundedGeometry(feature.geometry)) !==
            stableStringify(canonical?.geometry)
        if (
            type !== existing.componentType ||
            (geometryChanged && !sameStructure(oldGeometry, geometry))
        ) {
            entries.push({
                action: 'DELETE',
                id: existing.id,
                prevState: existing,
            })
            create(feature, type, geometry, styled.patch, rest, existing)
            updated++
            continue
        }

        const changedStyle = Object.fromEntries(
            Object.entries(style).filter(
                ([k, v]) =>
                    stableStringify(v) !==
                    stableStringify(canonical?.properties[k])
            )
        )
        const restyled = stylePatch(type, changedStyle, unitsPerMeter, style)
        const next: Partial<ComponentRecord> = restyled.ok
            ? { ...restyled.patch }
            : {}
        if (geometryChanged)
            Object.assign(next, setGeometry(existing, geometry))
        const prevProps: Record<string, unknown> = {}
        const bulkObj: Record<string, unknown> = {}
        Object.entries(next).forEach(([k, v]) => {
            const before = (existing as unknown as Record<string, unknown>)[k]
            if (stableStringify(before) === stableStringify(v)) return
            prevProps[k] = before ?? null
            bulkObj[k] = v
        })
        if (Object.keys(bulkObj).length > 0) {
            entries.push({
                action: 'UPDATE_BULK',
                id: existing.id,
                prevProps,
                bulkObj,
            })
        }
        queueCells(existing.id, type, rest, feature)
        updated++
    }

    let removed = 0
    current.forEach((record, id) => {
        if (claimed.has(id)) return
        entries.push({ action: 'DELETE', id, prevState: record })
        removed++
    })

    const meta = metaOps(
        cells,
        valuedObjects,
        input,
        propertiesById,
        valuesByObject
    )
    if (!meta.ok) return fail(meta.error)
    const ops = [...meta.ops, ...imageOps]
    if (ops.length > 0) entries.push({ action: 'META', ops })

    return {
        ok: true,
        change: { entries, added, updated, removed, assignedIds },
    }
}

function metaOps(
    cells: readonly PendingCell[],
    valuedObjects: ReadonlySet<string>,
    input: DiffInput,
    propertiesById: ReadonlyMap<string, MetaProperty>,
    valuesByObject: ReadonlyMap<string, readonly MetaValue[]>
): { ok: true; ops: MetaHistoryOp[] } | { ok: false; error: string } {
    const byExact = new Map(input.metaProperties.map((p) => [p.name, p]))
    const byLower = new Map(
        input.metaProperties.map((p) => [p.name.toLowerCase(), p])
    )
    const resolve = (name: string): MetaProperty | undefined =>
        byExact.get(name) ?? byLower.get(name.toLowerCase())

    const created = new Map<string, MetaProperty>()
    const newNames = new Map<string, unknown[]>()
    for (const cell of cells) {
        if (cell.name === '')
            return {
                ok: false,
                error: `${featureName(cell.feature)}: a property has an empty name.`,
            }
        const existing = resolve(cell.name)
        if (existing?.type === 'image') {
            return {
                ok: false,
                error: `${featureName(cell.feature)}: "${existing.name}" holds images, which can't be set here.`,
            }
        }
        if (!existing) {
            const key = cell.name.toLowerCase()
            newNames.set(key, [...(newNames.get(key) ?? []), cell.value])
        }
    }
    let position =
        Math.max(-1, ...input.metaProperties.map((p) => p.position)) + 1
    const ops: MetaHistoryOp[] = []
    cells.forEach((cell) => {
        const key = cell.name.toLowerCase()
        if (resolve(cell.name) || created.has(key)) return
        const property: MetaProperty = {
            id: input.newId(),
            baseId: input.baseId,
            name: cell.name,
            type: inferType(newNames.get(key) ?? []),
            position: position++,
            createdBy: input.userId,
        }
        created.set(key, property)
        ops.push({ kind: 'createProperty', property })
    })

    const wanted = new Map<
        string,
        { property: MetaProperty; cell: PendingCell; value: unknown }
    >()
    for (const cell of cells) {
        const property =
            resolve(cell.name) ?? created.get(cell.name.toLowerCase())!
        const checked = validateMetaValue(
            property.type,
            asMetaInput(cell.value, property.type)
        )
        if (!checked.ok) {
            return {
                ok: false,
                error: `${featureName(cell.feature)}: "${property.name}": ${checked.error}`,
            }
        }
        wanted.set(`${property.id}|${cell.objectId}`, {
            property,
            cell,
            value: checked.value,
        })
    }

    valuedObjects.forEach((objectId) => {
        ;(valuesByObject.get(objectId) ?? []).forEach((v) => {
            const property = propertiesById.get(v.propertyId)
            if (!property || property.type === 'image') return
            if (!wanted.has(`${v.propertyId}|${objectId}`))
                ops.push({ kind: 'removeValue', value: v })
        })
    })

    wanted.forEach(({ property, cell, value }) => {
        const prev =
            (valuesByObject.get(cell.objectId) ?? []).find(
                (v) => v.propertyId === property.id
            ) ?? null
        if (prev && stableStringify(prev.value) === stableStringify(value))
            return
        ops.push({
            kind: 'setValue',
            prev,
            next: {
                id: prev?.id ?? input.newId(),
                baseId: input.baseId,
                propertyId: property.id,
                objectId: cell.objectId,
                objectType: cell.objectType,
                value,
                createdBy: prev?.createdBy ?? input.userId,
            },
        })
    })
    return { ok: true, ops }
}
