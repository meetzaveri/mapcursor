import { Suspense, useEffect } from 'react'
import type { ReactElement } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import routes, { docPath } from '../../routes'
import Spinner from '../../components/common/spinner'
import PageNav from '../../components/common/pageNav'
import { useDocumentMeta } from '../../hooks/useDocumentMeta'
import { DOCS } from './docs'
import type { Doc } from './docs'

const DocArticle = ({ doc }: { doc: Doc }): ReactElement => {
    useDocumentMeta(`${doc.title} | Mapcursor docs`, doc.summary)
    // Braces matter: scrollTo returns a promise in newer browsers, and React
    // would call whatever an effect returns.
    useEffect(() => {
        window.scrollTo(0, 0)
    }, [doc.slug])
    const { Content } = doc
    const next = DOCS[DOCS.indexOf(doc) + 1]

    return (
        <div className="min-h-screen bg-canvas text-left">
            <PageNav
                backTo={routes.docs}
                backLabel="All docs"
                mobileBackLabel="Docs"
            />

            <main className="w-full max-w-2xl laptop:max-w-4xl mx-auto px-4 tablet-landscape:px-6 py-8 tablet-landscape:py-12 laptop:grid laptop:grid-cols-[180px_minmax(0,1fr)] laptop:gap-10">
                <nav aria-label="Docs" className="hidden laptop:block">
                    <ul className="sticky top-20 flex flex-col gap-1">
                        {DOCS.map(({ slug, title }) => (
                            <li key={slug}>
                                <Link
                                    to={docPath(slug)}
                                    aria-current={
                                        slug === doc.slug ? 'page' : undefined
                                    }
                                    className={`block px-2 py-1.5 rounded text-sm no-underline ${
                                        slug === doc.slug
                                            ? 'bg-accent/10 text-accent-dark font-semibold'
                                            : 'text-ink-mid hover:bg-sidebar'
                                    }`}
                                >
                                    {title}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>

                <article className="min-w-0">
                    <h1 className="text-xl tablet-landscape:text-2xl font-bold text-ink tracking-tight mb-4 font-display">
                        {doc.title}
                    </h1>
                    <div className="text-sm tablet-landscape:text-base text-ink-mid leading-relaxed space-y-4">
                        <Suspense fallback={<Spinner />}>
                            <Content />
                        </Suspense>
                    </div>

                    <div className="mt-10 pt-6 border-t border-border-panel text-sm">
                        {next ? (
                            <Link
                                to={docPath(next.slug)}
                                className="text-accent-dark font-semibold no-underline border-b border-accent-dark"
                            >
                                Next: {next.title}
                            </Link>
                        ) : (
                            <Link
                                to={routes.index}
                                className="text-accent-dark font-semibold no-underline border-b border-accent-dark"
                            >
                                Open Mapcursor
                            </Link>
                        )}
                    </div>
                </article>
            </main>
        </div>
    )
}

const DocDetail = (): ReactElement => {
    const { slug } = useParams()
    const doc = DOCS.find((d) => d.slug === slug)
    if (!doc) return <Navigate to={routes.docs} replace />
    return <DocArticle doc={doc} />
}

export default DocDetail
