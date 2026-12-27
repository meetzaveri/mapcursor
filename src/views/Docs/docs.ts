import { lazy } from 'react'
import type { ComponentType, LazyExoticComponent } from 'react'

export interface Doc {
    slug: string
    title: string
    summary: string
    Content: LazyExoticComponent<ComponentType>
}

// In reading order: each guide links to the next one.
export const DOCS: readonly Doc[] = [
    {
        slug: 'properties',
        title: 'Add data to your map',
        summary:
            'Give objects properties such as a road type or a population, by hand or from a GeoJSON file.',
        Content: lazy(() => import('./content/properties')),
    },
    {
        slug: 'categorize-by-data',
        title: 'Categorize by data',
        summary:
            'Style objects by their properties: green for one highway, dashed lines for another, bigger dots for bigger towns.',
        Content: lazy(() => import('./content/categorizeByData')),
    },
    {
        slug: 'legend-presets',
        title: 'Legend presets',
        summary: 'Save a look under a name and apply it to any object.',
        Content: lazy(() => import('./content/legendPresets')),
    },
    {
        slug: 'style-reference',
        title: 'Style reference',
        summary:
            'Every style a rule can set, what values it takes, and the matching GeoJSON keys.',
        Content: lazy(() => import('./content/styleReference')),
    },
]
