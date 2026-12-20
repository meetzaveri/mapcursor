import { localizeTerm } from './regionalTerms'

const KIND_LABELS: Record<string, string> = {
    state_district: 'District',
    county: 'County',
    municipality: 'Municipality',
    city_district: 'City district',
    neighbourhood: 'Neighbourhood',
    administrative: 'Region',
    road: 'Road',
}

export function formatPlaceKind(
    raw: string | undefined,
    countryCode?: string
): string | undefined {
    if (!raw) return undefined
    const words = raw.replace(/_/g, ' ')
    const label =
        KIND_LABELS[raw] ?? words.charAt(0).toUpperCase() + words.slice(1)
    return localizeTerm(label, countryCode)
}
