import type { ComponentStore } from '../types/base'
import { downloadText } from './downloadFile'
import type { LegendPreset } from '../types/legend'
import type { MapBackdropConfig } from '../baseTypes/types'
import type { Classification } from '../types/classification'
import type { MetaPropertySet } from '../types/metaProperty'
import { dropOrphanValues } from './metaPropertyStore'
import { GROUP_COMPONENT } from '../constants/misc'
import { exportImageAssets } from './assetStore'
import {
    collectAssetUses,
    imageComponentSource,
    metaSetSource,
    usedAssetIds,
} from './assetUses'
import { version as appVersion } from '../../package.json'

interface BaseViewport {
    scale: number
    tx: number
    ty: number
}

export async function exportBaseAsJson(
    componentStore: ComponentStore,
    viewport: BaseViewport,
    base?: MapBackdropConfig,
    legendPresets: LegendPreset[] = [],
    metaProperties?: MetaPropertySet,
    classifications: readonly Classification[] = []
): Promise<void> {
    const components = Object.fromEntries(
        Object.entries(componentStore).filter(
            ([, v]) => v?.componentType !== GROUP_COMPONENT
        )
    ) as ComponentStore

    const meta = metaProperties
        ? dropOrphanValues(metaProperties, new Set(Object.keys(components)))
        : null
    const exported = new Set(meta?.properties.map((p) => p.id))
    const rules = classifications.filter((r) => exported.has(r.propertyId))
    const uses =
        collectAssetUses([
            imageComponentSource(components),
            ...(meta ? [metaSetSource(meta)] : []),
        ]) ?? []
    const assets = await exportImageAssets(usedAssetIds(uses))

    const payload = {
        formatVersion: '2.1',
        app: 'mapcursor',
        appVersion,
        exportedAt: Date.now(),
        viewport,
        mapAnchor: base?.mapAnchor ?? null,
        legendPresets,
        components,
        ...(meta &&
            meta.properties.length > 0 && { metaProperties: meta }),
        ...(meta && rules.length > 0 && { classifications: rules }),
        ...(Object.keys(assets).length > 0 && { assets }),
    }
    downloadJson(JSON.stringify(payload, null, 2))
}

function downloadJson(json: string): void {
    downloadText(json, `mapcursor-canvas-${Date.now()}.json`, 'application/json')
}
