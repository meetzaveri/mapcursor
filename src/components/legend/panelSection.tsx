import type { ReactElement, ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { docPath } from '../../routes'

export const GuideLink = ({ slug }: { slug: string }): ReactElement => (
    <Link
        to={docPath(slug)}
        className="whitespace-nowrap text-accent-dark hover:underline"
    >
        Learn more
    </Link>
)

export function SectionHeader({
    title,
    action,
    onAction,
    divided = false,
}: {
    title: string
    action: string
    // Left out for viewers, who get the title alone.
    onAction?: () => void
    divided?: boolean
}): ReactElement {
    return (
        <div
            className={`flex items-center justify-between gap-2 pl-2 pr-1 py-1 ${
                divided ? 'border-t border-border-panel' : ''
            }`}
        >
            <h3 className="text-[11px] font-semibold text-ink-mid">{title}</h3>
            {onAction && (
                <button
                    type="button"
                    onClick={onAction}
                    className="h-6 px-2 text-[11px] rounded text-accent-dark
                        hover:bg-sidebar transition-colors duration-150"
                >
                    {action}
                </button>
            )}
        </div>
    )
}

export const SectionHint = ({
    children,
}: {
    children: ReactNode
}): ReactElement => (
    <p className="px-2 pb-2 text-left text-[11px] text-ink-muted">{children}</p>
)
