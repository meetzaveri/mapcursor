import { useId } from 'react'
import type { ReactElement } from 'react'

import { strokeToAreaFill, strokeTypeToDashes } from '../../utils/misc'
import { presetStylePatch } from '../../types/legend'
import {
    areaHatchColor,
    areaOpacityOf,
    normalizeAreaFillType,
} from '../../utils/areaFill'
import { AreaFillPattern, svgSafeId } from '../utils/areaFillSwatch'
import {
    borderColorOf,
    borderWidthOf,
    contrastColour,
    iconOf,
    pointRadiusOf,
    strokePaint,
} from '../../utils/elementStyle'
import { ICON_VIEWBOX } from '../../utils/mapIcons/iconLibrary'
import { useIconPaths } from '../utils/useIconPaths'
import {
    POINT_SHADOW_LAYERS,
    POINT_SHADOW_OFFSET_Y,
} from '../../constants/misc'
import type { LegendPreset, LegendPresetType } from '../../types/legend'

interface PresetPreviewProps {
    elementType: LegendPresetType
    preset: Pick<LegendPreset, 'elementType' | 'style'>
    size?: number
    // Drawn sizes, out of the 40-unit box, when they are what matters.
    radius?: number
    iconSize?: number
}

const VIEW = 40

function dashArray(strokeType: string | null | undefined): string | undefined {
    const dashes = strokeTypeToDashes(strokeType ?? null)
    if (!dashes || !Array.isArray(dashes) || dashes.length === 0) return
    return dashes.join(' ')
}

export default function PresetPreview({
    elementType,
    preset,
    size = 40,
    radius: drawnRadius,
    iconSize: drawnIconSize,
}: PresetPreviewProps): ReactElement {
    const patch = presetStylePatch(preset) as {
        fill?: string
        stroke?: string
        linewidth?: number
        strokeType?: string | null
        fillType?: string | null
        opacity?: number | null
        fillColor?: string | null
    }
    const record = { ...patch, componentType: elementType }
    const icon = iconOf(record)
    const { paths } = useIconPaths(icon !== null)
    const iconPath = icon ? paths?.[icon] : undefined
    const patternId = `preset-fill-${svgSafeId(useId())}`
    const stroke = patch.stroke ?? 'rgb(var(--color-ink-muted))'
    const fill = patch.fill
    const width = Math.min(Math.max(patch.linewidth ?? 2, 0), 8)
    const dash = dashArray(patch.strokeType)

    const common = {
        stroke: strokePaint(record, stroke),
        strokeWidth: width,
        strokeDasharray: dash,
        strokeLinecap: 'round' as const,
        strokeLinejoin: 'round' as const,
    }

    const iconMark = (colour: string, iconSize: number): ReactElement | null =>
        iconPath ? (
            <path
                d={iconPath}
                fill={colour}
                transform={`translate(20 20) scale(${iconSize / ICON_VIEWBOX}) translate(${-ICON_VIEWBOX / 2} ${-ICON_VIEWBOX / 2})`}
            />
        ) : null

    let mark: ReactElement
    switch (elementType) {
        case 'point': {
            const borderWidth = Math.min(borderWidthOf(record), 5)
            const radius = drawnRadius ?? Math.min(pointRadiusOf(record), 14)
            mark = (
                <g opacity={patch.opacity ?? 1}>
                    {POINT_SHADOW_LAYERS.map(({ spread, alpha }) => (
                        <circle
                            key={spread}
                            cx={20}
                            cy={20 + POINT_SHADOW_OFFSET_Y}
                            r={radius + borderWidth / 2 + spread}
                            fill={`rgba(0,0,0,${alpha})`}
                        />
                    ))}
                    <circle
                        cx={20}
                        cy={20}
                        r={radius}
                        fill={fill ?? stroke}
                        stroke={borderColorOf(record)}
                        strokeWidth={borderWidth}
                    />
                    {iconMark(
                        contrastColour(fill ?? stroke),
                        drawnIconSize ?? radius * 1.4
                    )}
                </g>
            )
            break
        }
        case 'area': {
            const fillType = normalizeAreaFillType(patch.fillType)
            const alpha = areaOpacityOf(patch)
            const fillColour = patch.fillColor || stroke
            mark = (
                <g>
                    {fillType !== 'solid' && (
                        <defs>
                            <AreaFillPattern
                                id={patternId}
                                fillType={fillType}
                                color={areaHatchColor(fillColour, alpha)}
                                scale={0.75}
                            />
                        </defs>
                    )}
                    <polygon
                        points="13,8 28,12 33,31 7,27"
                        fill={
                            fillType === 'solid'
                                ? strokeToAreaFill(fillColour, alpha)
                                : `url(#${patternId})`
                        }
                        {...common}
                    />
                </g>
            )
            break
        }
        case 'route':
            mark = (
                <polyline
                    points="5,29 15,14 25,24 35,9"
                    fill="none"
                    {...common}
                />
            )
            break
        case 'circle':
            mark = (
                <g>
                    <circle
                        cx={20}
                        cy={20}
                        r={drawnRadius ?? 13}
                        fill={fill ?? 'none'}
                        opacity={patch.opacity ?? 0.5}
                        stroke={borderColorOf(record)}
                        strokeWidth={Math.min(borderWidthOf(record), 5)}
                    />
                    {iconMark(borderColorOf(record), drawnIconSize ?? 14)}
                </g>
            )
            break
    }

    return (
        <svg
            width={size}
            height={size}
            viewBox={`0 0 ${VIEW} ${VIEW}`}
            aria-hidden="true"
            className="shrink-0"
        >
            {mark}
        </svg>
    )
}
