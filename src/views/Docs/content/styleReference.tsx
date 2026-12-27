import type { ReactElement } from 'react'
import RulePreview from '../../../components/legend/rulePreview'
import { LEGEND_PRESET_TYPES, LEGEND_TYPE_LABELS } from '../../../types/legend'
import type { LegendPresetType } from '../../../types/legend'
import { defaultStyleValues } from '../../../utils/classification/autoStyles'
import {
    RULE_STYLES,
    ruleStyleKeysFor,
} from '../../../utils/classification/ruleStyles'
import type { RuleStyleKey } from '../../../utils/classification/ruleStyles'
import { Cell, Code, DocLink, H2, Table, Ui } from './parts'

const TAKES: Record<RuleStyleKey, string> = {
    fillColor: 'A colour',
    fillType: 'Solid, hatched or cross-hatched',
    fillOpacity: '0 to 100%',
    strokeColor: 'A colour',
    strokeWidth: '0 to 100 px',
    strokeOpacity: '0 to 100%',
    strokeType: 'Solid, dashed or dotted',
    radius: 'Up to 100 px',
    borderColor: 'A colour',
    borderWidth: '0 to 100 px',
    opacity: '0 to 100%',
    icon: 'One of the built-in icons',
    iconSize: 'Up to 100 px',
}

const takes = (type: LegendPresetType, key: RuleStyleKey): string =>
    type === 'circle' && key === 'radius' ? 'Metres on the ground' : TAKES[key]

const capitalize = (text: string): string =>
    text.charAt(0).toUpperCase() + text.slice(1)

const GEOJSON_KEYS: readonly (readonly [string, string, string])[] = [
    ['marker-color', 'Points', 'Fill colour'],
    ['marker-symbol', 'Points, radius maps', 'Icon name, such as cafe'],
    [
        'stroke',
        'All',
        'Outline or line colour. On points and radius maps, the border',
    ],
    ['stroke-width', 'All', 'Outline, line or border width in pixels'],
    ['stroke-opacity', 'Areas, routes', '0 to 1'],
    [
        'fill',
        'Areas, radius maps',
        'Fill colour. An area without a stroke uses it for the outline too',
    ],
    ['fill-opacity', 'Areas, radius maps', '0 to 1'],
]

const StyleTable = ({ type }: { type: LegendPresetType }): ReactElement => (
    <Table head={['Style', 'Takes', 'Example']}>
        {ruleStyleKeysFor(type).map((styleKey) => {
            const samples = defaultStyleValues(
                { elementType: type, styleKey },
                'range',
                3
            )
            return (
                <tr key={styleKey}>
                    <Cell>{capitalize(RULE_STYLES[styleKey].label)}</Cell>
                    <Cell>{takes(type, styleKey)}</Cell>
                    <Cell>
                        <span className="flex gap-1">
                            {samples.map((value) => (
                                <RulePreview
                                    key={value}
                                    elementType={type}
                                    styleKey={styleKey}
                                    value={value}
                                    siblings={samples}
                                />
                            ))}
                        </span>
                    </Cell>
                </tr>
            )
        })}
    </Table>
)

const StyleReferenceContent = (): ReactElement => (
    <>
        <p>
            These are the styles a{' '}
            <DocLink slug="categorize-by-data">rule</DocLink> can set. You can
            also set each of them by hand: select an object and use the
            properties toolbar.
        </p>
        {LEGEND_PRESET_TYPES.map((type) => (
            <section key={type} className="space-y-2">
                <H2>{LEGEND_TYPE_LABELS[type]}</H2>
                <StyleTable type={type} />
            </section>
        ))}
        <p>
            Icon size only shows on objects that have an icon, and border colour
            only on objects that have a border. Radius maps start without one,
            so set a border width too. A point’s radius stays the same size on
            screen as you zoom, while a radius map covers real ground.
        </p>

        <H2>GeoJSON style keys</H2>
        <p>
            In an imported file or in <Ui>Edit as GeoJSON</Ui>, these keys in a
            feature’s <Code>properties</Code> set its look. Any other key
            becomes a <DocLink slug="properties">property</DocLink>.
        </p>
        <Table head={['Key', 'Applies to', 'Sets']}>
            {GEOJSON_KEYS.map(([key, on, sets]) => (
                <tr key={key}>
                    <Cell>
                        <Code>{key}</Code>
                    </Cell>
                    <Cell>{on}</Cell>
                    <Cell>{sets}</Cell>
                </tr>
            ))}
        </Table>
        <p>
            In the editor, a point with a <Code>radius</Code> above 0 becomes a
            radius map with that radius, in metres.
        </p>
    </>
)

export default StyleReferenceContent
