// Imported dynamically only: every icon's source lives in this one chunk.
const sources = import.meta.glob<string>('../../assets/mapmakericons/*.svg', {
    eager: true,
    query: '?raw',
    import: 'default',
})

const PATH_RE = /<path\b[^>]*?\sd="([^"]+)"/

function nameOf(file: string): string {
    return file.slice(file.lastIndexOf('/') + 1).replace(/\.svg$/, '')
}

const iconPaths: Record<string, string> = {}
Object.entries(sources).forEach(([file, svg]) => {
    const d = PATH_RE.exec(svg)?.[1]
    if (d) iconPaths[nameOf(file)] = d.replace(/&#x[0-9a-f]+;/gi, ' ').trim()
})

export default iconPaths
