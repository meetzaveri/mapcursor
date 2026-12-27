// Safari only allows a copy that starts inside the click, so hand the clipboard
// a promise right away rather than writing once the text is known.
export async function copyWhenReady(text: Promise<string>): Promise<boolean> {
    try {
        const blob = text.then((t) => new Blob([t], { type: 'text/plain' }))
        blob.catch(() => {})
        await navigator.clipboard.write([
            new ClipboardItem({ 'text/plain': blob }),
        ])
        return true
    } catch {
        try {
            await navigator.clipboard.writeText(await text)
            return true
        } catch {
            return false
        }
    }
}
