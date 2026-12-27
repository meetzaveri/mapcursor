import { useState } from 'react'
import type { ReactElement } from 'react'
import Button from '../common/button'
import { useCountdown } from '../../hooks/useCountdown'
import { copyWhenReady } from '../../utils/copyWhenReady'

// Caveat: Chrome blocks a tab opened more than about 5s after the click, and
// saving the share uses part of that.
const OPEN_AFTER_SECONDS = 3

interface ShareSuccessStepProps {
    url: string
    copied: boolean
    // False when the owner is already on the shared map.
    opensMap: boolean
    // False while the modal fades out, so a closed modal never opens a tab.
    isOpen: boolean
    onClose: () => void
}

function OpenMapCountdown({
    url,
    isOpen,
    onClose,
}: Pick<ShareSuccessStepProps, 'url' | 'isOpen' | 'onClose'>): ReactElement {
    const [blocked, setBlocked] = useState(false)

    const left = useCountdown(OPEN_AFTER_SECONDS, isOpen, () => {
        // Caveat: 'noopener' would make window.open return null even when it
        // works, hiding whether the browser blocked the tab.
        const tab = window.open(url, '_blank')
        if (!tab) {
            setBlocked(true)
            return
        }
        tab.opener = null
        onClose()
    })

    return (
        <>
            <p role="status" className="text-sm text-ink-mid mb-4">
                {blocked
                    ? 'Your browser blocked the new tab. Use the button to open your map.'
                    : `Opening your shared map in a new tab in ${left}s…`}
            </p>
            <div className="flex gap-2 justify-end">
                <Button
                    intent="secondary"
                    size="medium"
                    label="Stay here"
                    onClick={onClose}
                />
                <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="flex items-center px-4 py-2 text-sm rounded-md bg-accent text-white
                        no-underline hover:shadow-lg"
                >
                    Open now
                </a>
            </div>
        </>
    )
}

const ShareSuccessStep = ({
    url,
    copied: copiedAtFirst,
    opensMap,
    isOpen,
    onClose,
}: ShareSuccessStepProps): ReactElement => {
    const [copied, setCopied] = useState(copiedAtFirst)

    return (
        <>
            <h2 className="text-lg font-semibold mb-3 font-display">
                Your canvas is shared
            </h2>
            <div className="flex items-center gap-2 mb-2">
                <div className="flex-1 text-sm text-left rounded-md bg-sidebar border border-border-card text-ink px-3 py-2 select-text cursor-text break-all">
                    {url}
                </div>
                <button
                    type="button"
                    onClick={(): void =>
                        void copyWhenReady(Promise.resolve(url)).then(setCopied)
                    }
                    className="shrink-0 px-3 py-2 text-sm rounded-md border border-border-card
                        text-ink hover:bg-sidebar"
                >
                    Copy
                </button>
            </div>
            <p className="text-xs text-ink-muted mb-4" aria-live="polite">
                {copied
                    ? 'Link copied to your clipboard.'
                    : "The link wasn't copied automatically. Use Copy instead."}
            </p>
            {opensMap ? (
                <OpenMapCountdown
                    url={url}
                    isOpen={isOpen}
                    onClose={onClose}
                />
            ) : (
                <div className="flex justify-end">
                    <Button
                        intent="primary"
                        size="medium"
                        label="Done"
                        onClick={onClose}
                    />
                </div>
            )}
        </>
    )
}

export default ShareSuccessStep
