import React, { Suspense } from 'react'
import ErrorBoundary from '../UseCases/errorBoundary'
import Spinner from '../../components/common/spinner'

const DocsList = React.lazy(() => import('./docsList'))
const DocDetail = React.lazy(() => import('./docDetail'))

export const DocsViewContainer: React.FC = () => (
    <Suspense fallback={<Spinner />}>
        <ErrorBoundary>
            <DocsList />
        </ErrorBoundary>
    </Suspense>
)

export const DocDetailViewContainer: React.FC = () => (
    <Suspense fallback={<Spinner />}>
        <ErrorBoundary>
            <DocDetail />
        </ErrorBoundary>
    </Suspense>
)
