import type { ReactElement } from 'react'
import { MAX_CATEGORY_CLASSES } from '../../../utils/classification/autoClasses'
import { Bullets, Code, DocLink, ExampleRule, H2, Steps, Ui } from './parts'

const CategorizeByDataContent = (): ReactElement => (
    <>
        <p>
            A rule reads one property and sets one style. For example, fill
            areas by population, or draw every route whose{' '}
            <Code>road_type</Code> is highway as a dashed line. Rules keep
            working as the map grows: a new object, or a changed value, picks up
            the right style by itself.
        </p>
        <div className="flex flex-wrap gap-4">
            <ExampleRule
                property="population"
                elementType="area"
                styleKey="fillColor"
                styleLabel="Area · fill colour"
                classes={[
                    ['< 10,000', '#FCBBA1'],
                    ['10,000 – 50,000', '#DE2D26'],
                    ['≥ 50,000', '#67000D'],
                ]}
            />
            <ExampleRule
                property="road_type"
                elementType="route"
                styleKey="strokeType"
                styleLabel="Route · stroke style"
                classes={[
                    ['street', 'solid'],
                    ['highway', 'dashed'],
                    ['footpath', 'dotted'],
                ]}
            />
        </div>

        <H2>Add a rule</H2>
        <p>
            Your objects need a property first. See{' '}
            <DocLink slug="properties">Add data to your map</DocLink>.
        </p>
        <Steps>
            <li>
                In the <Ui>Data-driven styling</Ui> panel, click{' '}
                <Ui>+ Add rule</Ui>. On a phone, open the panel from the menu.
            </li>
            <li>
                Choose the <Ui>Objects</Ui>, the <Ui>Style</Ui> to set and the{' '}
                <Ui>Property</Ui> to read.
            </li>
            <li>
                Adjust the value for each class. The number beside a class is
                how many objects on the map match it.
            </li>
            <li>
                Optionally, tick <Ui>Style objects with no value</Ui> to give
                the rest a look of their own.
            </li>
            <li>
                Click <Ui>Add rule</Ui>.
            </li>
        </Steps>

        <H2>How values are matched</H2>
        <Bullets>
            <li>
                <Ui>Numbers</Ui> are split into equal steps. Change how many
                classes there are, or edit any break. A class includes its lower
                bound but not its upper one, so 500 falls in “500 to 1,000”.
            </li>
            <li>
                <Ui>Everything else</Ui> gets a class for each value, up to the{' '}
                {MAX_CATEGORY_CLASSES} most common. Matching is exact, so{' '}
                <Code>Highway</Code> and <Code>highway</Code> are different
                values.
            </li>
        </Bullets>

        <H2>Combine rules</H2>
        <p>
            Rules for different styles add up: one can set the colour of your
            routes while another sets the width. When two rules set the same
            style on the same object, the one higher in the list wins. Drag a
            rule by its grip to move it, or focus the grip and press the up and
            down arrow keys. New rules start at the top.
        </p>
        <p>
            The “no value” style is a last resort. It only shows on objects that
            no rule for that style matched.
        </p>

        <H2>Your own styling stays put</H2>
        <p>
            Rules paint over an object’s own style without changing it. Remove a
            rule and the original look returns. While a rule is in charge, the
            properties toolbar shows <Ui>Set by</Ui> and the property’s name.
            Click the name to edit the rule. You can still change the style
            there, but you’ll only see it once the rule no longer applies.
        </p>
        <Bullets>
            <li>
                Undo doesn’t cover adding, editing or removing rules. Edit the
                rule again, or remove it.
            </li>
            <li>
                Rules are included when you share a map and in JSON exports.
                GeoJSON exports keep each object’s own style, not the rules.
            </li>
        </Bullets>
    </>
)

export default CategorizeByDataContent
