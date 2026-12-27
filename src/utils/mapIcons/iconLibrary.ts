export type IconPaths = Readonly<Record<string, string>>

export const ICON_VIEWBOX = 15

let loaded: IconPaths | null = null
let loading: Promise<IconPaths> | null = null

export function loadIconPaths(): Promise<IconPaths> {
    loading ??= import('./iconData')
        .then((mod) => (loaded = mod.default))
        .catch((e) => {
            loading = null
            throw e
        })
    return loading
}

export function loadedIconPaths(): IconPaths | null {
    return loaded
}

const COUNTRY_VARIANT_RE = /^(.+)-([A-Z]{2})$/

export function iconLabel(name: string): string {
    const variant = COUNTRY_VARIANT_RE.exec(name)
    const words = (variant?.[1] ?? name).replace(/[-_]+/g, ' ')
    const label = words.charAt(0).toUpperCase() + words.slice(1)
    return variant ? `${label} (${variant[2]})` : label
}

// Every word typed must start a word of the name; names that start with the
// query come first.
export function searchIcons(names: readonly string[], query: string): string[] {
    const terms = query
        .toLowerCase()
        .split(/[\s_-]+/)
        .filter(Boolean)
    if (terms.length === 0) return [...names]
    return names
        .filter((name) => {
            const words = name.toLowerCase().split(/[-_]/)
            return terms.every((t) => words.some((w) => w.startsWith(t)))
        })
        .sort((a, b) => {
            const rank = (n: string): number =>
                n.toLowerCase().startsWith(terms[0]!) ? 0 : 1
            return rank(a) - rank(b) || a.localeCompare(b)
        })
}
