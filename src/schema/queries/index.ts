import { gql } from '@apollo/client'
import type { TypedDocumentNode } from '@apollo/client'
import type {
    GetComponentTypesQuery,
    GetComponentTypesQueryVariables,
    GetComponentsForBaseQuery,
    GetComponentsForBaseQueryVariables,
    GetBaseComponentCountQuery,
    GetBaseComponentCountQueryVariables,
    GetMetaValuesForObjectQuery,
    GetMetaValuesForObjectQueryVariables,
    GetMetaValuesForObjectsQuery,
    GetMetaValuesForObjectsQueryVariables,
    GetMetaValuesForBaseQuery,
    GetMetaValuesForBaseQueryVariables,
    GetMetaValuesForPropertiesQuery,
    GetMetaValuesForPropertiesQueryVariables,
} from '../generated'

export const GET_COMPONENT_TYPES: TypedDocumentNode<
    GetComponentTypesQuery,
    GetComponentTypesQueryVariables
> = gql`
    query getComponentTypes {
        componentTypes: components_componentType {
            label
            metadata
            logo
            width
            height
            fill
            textColor
        }
    }
`

export const GET_COMPONENTS_FOR_BASE_QUERY: TypedDocumentNode<
    GetComponentsForBaseQuery,
    GetComponentsForBaseQueryVariables
> = gql`
    query getComponentsForBase($baseId: uuid = "") {
        # The base ROW, not just its elements. Rides this query rather than
        # getting one of its own because views/Base/index.tsx already gates
        # rendering on this query's loading flag — and the georeference has to
        # be known BEFORE the canvas mounts, or the camera restores under the
        # wrong zoom limits. A second query would need a second gate; this
        # needs none.
        base: bases_base_by_pk(id: $baseId) {
            id
            createdBy
            access {
                id
                subjectType
                subjectId
                role
            }
            mapAnchorLng
            mapAnchorLat
            mapAnchorZoom
            landingLng
            landingLat
            landingZoom
        }
        # The base's legend presets. Rides this query for exactly the reason
        # the base row does: one gate, already in place. A query of its own
        # would need its own loading state, and a legend that pops in after
        # the canvas has painted reads as a glitch.
        legendPresets: legends_preset(
            where: { baseId: { _eq: $baseId } }
            order_by: { position: asc }
        ) {
            id
            baseId
            name
            elementType
            style
            position
            createdBy
        }
        # The base's meta property DEFINITIONS (the "columns"). Small, and
        # needed by the panel the instant an object is selected, so they ride
        # this query like the legend. The per-object VALUES do not: they are
        # fetched on selection by GET_META_VALUES_FOR_OBJECT.
        metaProperties: meta_property(
            where: { baseId: { _eq: $baseId } }
            order_by: { position: asc }
        ) {
            id
            baseId
            name
            type
            position
            createdBy
        }
        # Classification rules ride along for the legend's reason: the
        # legend shows them, and they must be known before objects paint.
        classifications: legends_classification(
            where: { baseId: { _eq: $baseId } }
            order_by: { position: asc }
        ) {
            id
            baseId
            propertyId
            elementType
            kind
            styleKey
            fallbackValue
            datasetId
            position
            createdBy
            classes(order_by: { position: asc }) {
                id
                styleValue
                position
                min
                max
                value
                label
            }
        }
        components: components_component(
            where: { baseId: { _eq: $baseId } }
            order_by: { position: asc }
        ) {
            id
            componentType
            origin
            datasetId
            legendPresetId
            zoomResistant
            children
            metadata
            x
            x1
            x2
            y
            y1
            y2
            fill
            width
            height
            stroke
            linewidth
            strokeType
            fillType
            textColor
            opacity
            fillColor
            strokeOpacity
            borderColor
            borderWidth
            pointRadius
            icon
            iconSize
            position
        }
    }
`

export const GET_BASE_COMPONENT_COUNT_QUERY: TypedDocumentNode<
    GetBaseComponentCountQuery,
    GetBaseComponentCountQueryVariables
> = gql`
    query getBaseComponentCount($baseId: uuid! = "") {
        components: components_component_aggregate(
            where: { baseId: { _eq: $baseId } }
        ) {
            aggregate {
                count
            }
        }
    }
`

export const GET_META_VALUES_FOR_OBJECT: TypedDocumentNode<
    GetMetaValuesForObjectQuery,
    GetMetaValuesForObjectQueryVariables
> = gql`
    query getMetaValuesForObject($baseId: uuid!, $objectId: uuid!) {
        metaValues: meta_propertyValue(
            where: {
                baseId: { _eq: $baseId }
                objectId: { _eq: $objectId }
            }
        ) {
            id
            baseId
            propertyId
            objectId
            objectType
            value
            createdBy
        }
    }
`

export const GET_META_VALUES_FOR_OBJECTS: TypedDocumentNode<
    GetMetaValuesForObjectsQuery,
    GetMetaValuesForObjectsQueryVariables
> = gql`
    query getMetaValuesForObjects($baseId: uuid!, $objectIds: [uuid!]!) {
        metaValues: meta_propertyValue(
            where: {
                baseId: { _eq: $baseId }
                objectId: { _in: $objectIds }
            }
        ) {
            id
            baseId
            propertyId
            objectId
            objectType
            value
            createdBy
        }
    }
`

export const GET_META_VALUES_FOR_BASE: TypedDocumentNode<
    GetMetaValuesForBaseQuery,
    GetMetaValuesForBaseQueryVariables
> = gql`
    query getMetaValuesForBase($baseId: uuid!) {
        metaValues: meta_propertyValue(where: { baseId: { _eq: $baseId } }) {
            id
            baseId
            propertyId
            objectId
            objectType
            value
            createdBy
        }
    }
`

export const GET_META_VALUES_FOR_PROPERTIES: TypedDocumentNode<
    GetMetaValuesForPropertiesQuery,
    GetMetaValuesForPropertiesQueryVariables
> = gql`
    query getMetaValuesForProperties($baseId: uuid!, $propertyIds: [uuid!]!) {
        metaValues: meta_propertyValue(
            where: {
                baseId: { _eq: $baseId }
                propertyId: { _in: $propertyIds }
            }
        ) {
            propertyId
            objectId
            value
        }
    }
`
