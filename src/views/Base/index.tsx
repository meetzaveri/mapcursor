import React, { Suspense, useEffect } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { useQuery } from '@apollo/client'

import ErrorBoundary from './errorBoundary'
import MapcursorLoader from '../../components/common/mapcursorLoader'
import { GET_COMPONENTS_FOR_BASE_QUERY } from '../../schema/queries'
import { normalizeServerBaseConfig } from '../../baseTypes/serverConfig'
import { rememberMapPath } from '../../utils/mapReturnPath'
import { preloadMapBackdrop } from '../../baseTypes/preloadMapBackdrop'
import './index.css'
import type { BaseProps } from '../../types/base'

const BaseViewPage = React.lazy(() => import('./base'))

preloadMapBackdrop()

const BaseViewContainer: React.FC<BaseProps> = (props) => {
    const { id: baseIdFromUrl } = useParams()
    const isPersisted = !!baseIdFromUrl
    const { pathname } = useLocation()

    useEffect(() => {
        rememberMapPath(pathname)
    }, [pathname])

    const { loading, data, error } = useQuery(GET_COMPONENTS_FOR_BASE_QUERY, {
        variables: { baseId: baseIdFromUrl ?? '' },
        fetchPolicy: 'cache-first',
        skip: !isPersisted,
    })

    const serverBaseConfig = normalizeServerBaseConfig(data?.base)

    if (isPersisted && loading) {
        return (
            <Suspense fallback={<MapcursorLoader />}>
                <ErrorBoundary>
                    <MapcursorLoader caption="loading your map" />
                </ErrorBoundary>
            </Suspense>
        )
    }

    return (
        <Suspense fallback={<MapcursorLoader />}>
            <ErrorBoundary>
                {/* Caveat: the canvas captures its write functions once, on
                    mount, so what the user may do has to be settled by then. */}
                <BaseViewPage
                    key={data?.base ? 'loaded' : 'empty'}
                    {...props}
                    serverBaseConfig={serverBaseConfig}
                    serverBase={data?.base}
                    loadFailed={!!error}
                />
            </ErrorBoundary>
        </Suspense>
    )
}

export default BaseViewContainer
