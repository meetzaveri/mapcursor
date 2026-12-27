import { useEffect, useRef, useState } from 'react'

// Counts whole seconds down to 0, then calls onDone once. Stops for good when
// running turns false or the component unmounts.
export function useCountdown(
    seconds: number,
    running: boolean,
    onDone: () => void
): number {
    const [left, setLeft] = useState(seconds)
    const onDoneRef = useRef(onDone)
    useEffect(() => {
        onDoneRef.current = onDone
    }, [onDone])

    useEffect(() => {
        if (!running) return
        if (left <= 0) {
            onDoneRef.current()
            return
        }
        const timer = window.setTimeout(() => setLeft((n) => n - 1), 1000)
        return (): void => window.clearTimeout(timer)
    }, [left, running])

    return left
}
