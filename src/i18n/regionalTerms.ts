type TermTable = Readonly<Record<string, string>>

const REGIONAL_TERMS: Readonly<Record<string, TermTable>> = {
    in: {
        County: 'District',
    },
    cn: {
        County: 'Province',
        District: 'Province',
    },
}

export function localizeTerm(
    term: string,
    countryCode: string | undefined
): string {
    if (!countryCode) return term
    return REGIONAL_TERMS[countryCode.toLowerCase()]?.[term] ?? term
}
