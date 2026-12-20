const WEIGHTS: ReadonlyArray<[RegExp, number]> = [
    [/^(motorway|trunk|primary)(_link)?$/, 1],
    [/^secondary(_link)?$/, 1.1],
    [/^tertiary(_link)?$/, 1.25],
    [/^(residential|unclassified|road|minor|living_street)$/, 1.6],
    [/^(service|track)$/, 2.5],
    [/^(footway|path|steps|pedestrian|cycleway|bridleway|pier)$/, 4],
]

const UNKNOWN_WEIGHT = 1.6

export function roadClassWeight(roadClass: string): number {
    for (const [pattern, weight] of WEIGHTS) {
        if (pattern.test(roadClass)) return weight
    }
    return UNKNOWN_WEIGHT
}
