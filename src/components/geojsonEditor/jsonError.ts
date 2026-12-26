// Browsers word JSON.parse errors differently; V8 gives a character
// position, Firefox and newer V8 give line and column. Normalise to a line.
export function describeJsonError(error: unknown, source: string): string {
    const message = error instanceof Error ? error.message : String(error)
    const lineCol = /line (\d+) column (\d+)/i.exec(message)
    if (lineCol) return `Line ${lineCol[1]}: this isn't valid JSON.`
    const position = /position (\d+)/i.exec(message)
    if (position) {
        const upTo = source.slice(0, Number(position[1]))
        const line = upTo.split('\n').length
        return `Line ${line}: this isn't valid JSON.`
    }
    if (/unexpected end/i.test(message))
        return 'The JSON ends too early: a bracket or quote is missing.'
    return "This isn't valid JSON."
}
