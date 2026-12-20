const REGIONAL_INDICATOR_A = 0x1f1e6

export function countryFlag(countryCode: string | undefined): string {
    const code = countryCode?.trim().toUpperCase() ?? ''
    if (!/^[A-Z]{2}$/.test(code)) return ''
    return String.fromCodePoint(
        ...Array.from(code, (c) => REGIONAL_INDICATOR_A + c.charCodeAt(0) - 65)
    )
}
