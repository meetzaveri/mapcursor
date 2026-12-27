import type { ReactElement, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { docPath } from '../../../routes'
import RulePreview from '../../../components/legend/rulePreview'
import type {
    RuleStyleKey,
    StyleValue,
} from '../../../utils/classification/ruleStyles'
import type { LegendPresetType } from '../../../types/legend'

interface Children {
    children: ReactNode
}

export const H2 = ({ children }: Children): ReactElement => (
    <h2 className="pt-4 text-base tablet-landscape:text-lg font-bold text-ink tracking-tight font-display">
        {children}
    </h2>
)

export const Steps = ({ children }: Children): ReactElement => (
    <ol className="list-decimal pl-5 space-y-2 marker:text-ink-muted">
        {children}
    </ol>
)

export const Bullets = ({ children }: Children): ReactElement => (
    <ul className="list-disc pl-5 space-y-2 marker:text-ink-muted">
        {children}
    </ul>
)

// The name of something on screen, written as the app writes it.
export const Ui = ({ children }: Children): ReactElement => (
    <strong className="font-semibold text-ink">{children}</strong>
)

export const Code = ({ children }: Children): ReactElement => (
    <code className="px-1 py-0.5 rounded bg-sidebar text-ink font-mono text-[0.85em] whitespace-nowrap">
        {children}
    </code>
)

export const DocLink = ({
    slug,
    children,
}: Children & { slug: string }): ReactElement => (
    <Link
        to={docPath(slug)}
        className="text-accent-dark no-underline border-b border-accent-dark"
    >
        {children}
    </Link>
)

// A rule as the panel lists it, drawn by the same code.
export function ExampleRule({
    property,
    elementType,
    styleKey,
    styleLabel,
    classes,
}: {
    property: string
    elementType: LegendPresetType
    styleKey: RuleStyleKey
    styleLabel: string
    classes: readonly (readonly [label: string, value: StyleValue])[]
}): ReactElement {
    const siblings = classes.map(([, value]) => value)
    return (
        <figure className="w-full max-w-64 bg-card-bg border border-border-panel rounded-card shadow-card px-3 py-2 leading-normal">
            <figcaption>
                <div className="text-xs text-ink">{property}</div>
                <div className="text-[11px] text-ink-muted">{styleLabel}</div>
            </figcaption>
            <ul className="mt-1">
                {classes.map(([label, value]) => (
                    <li
                        key={label}
                        className="flex items-center gap-3 py-1 text-xs text-ink"
                    >
                        <RulePreview
                            elementType={elementType}
                            styleKey={styleKey}
                            value={value}
                            siblings={siblings}
                        />
                        {label}
                    </li>
                ))}
            </ul>
        </figure>
    )
}

export const Table = ({
    head,
    children,
}: Children & { head: readonly string[] }): ReactElement => (
    <div className="overflow-x-auto">
        <table className="w-full text-sm text-left border-collapse">
            <thead>
                <tr>
                    {head.map((h) => (
                        <th
                            key={h}
                            className="py-2 pr-4 text-xs font-semibold text-ink-muted border-b border-border-panel"
                        >
                            {h}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>{children}</tbody>
        </table>
    </div>
)

export const Cell = ({ children }: Children): ReactElement => (
    <td className="py-2 pr-4 align-middle border-b border-border-panel">
        {children}
    </td>
)
