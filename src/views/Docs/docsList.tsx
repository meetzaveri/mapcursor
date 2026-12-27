import type { ReactElement } from 'react'
import { Link } from 'react-router-dom'
import { docPath } from '../../routes'
import PageNav from '../../components/common/pageNav'
import { useDocumentMeta } from '../../hooks/useDocumentMeta'
import { DOCS } from './docs'

const DocsList = (): ReactElement => {
    useDocumentMeta(
        'Docs | Mapcursor',
        'Guides to Mapcursor: add data to your map, style objects by their data, save legend presets, and look up every style.'
    )

    return (
        <div className="min-h-screen bg-canvas text-left">
            <PageNav />

            <main className="w-full max-w-2xl mx-auto px-4 tablet-landscape:px-6 py-8 tablet-landscape:py-12">
                <h1 className="text-xl tablet-landscape:text-2xl font-bold text-ink tracking-tight mb-2 font-display">
                    Docs
                </h1>
                <p className="text-sm text-ink-muted leading-relaxed mb-6">
                    How to put data on a map and let it do the styling.
                </p>

                <ul className="border-t border-border-panel">
                    {DOCS.map((doc) => (
                        <li
                            key={doc.slug}
                            className="border-b border-border-panel"
                        >
                            <Link
                                to={docPath(doc.slug)}
                                className="block py-4 no-underline group"
                            >
                                <h2 className="text-base font-bold text-ink group-hover:text-accent-dark tracking-tight mb-1 font-display">
                                    {doc.title}
                                </h2>
                                <p className="text-sm text-ink-mid leading-relaxed">
                                    {doc.summary}
                                </p>
                            </Link>
                        </li>
                    ))}
                </ul>
            </main>
        </div>
    )
}

export default DocsList
