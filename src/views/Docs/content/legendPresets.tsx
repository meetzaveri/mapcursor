import type { ReactElement } from 'react'
import { Bullets, DocLink, H2, Steps, Ui } from './parts'

const LegendPresetsContent = (): ReactElement => (
    <>
        <p>
            A legend preset is a look with a name, such as “School drop-off” or
            “High traffic corridor”. Save it once, apply it to any object of the
            same kind, and the panel becomes the key to your map.
        </p>

        <H2>Create and apply one</H2>
        <Steps>
            <li>
                In the <Ui>Data-driven styling</Ui> panel, click{' '}
                <Ui>+ New preset</Ui>.
            </li>
            <li>
                Name it, choose what it applies to, then set its look and click{' '}
                <Ui>Save preset</Ui>.
            </li>
            <li>
                Select an object on the map, hover over the preset and click{' '}
                <Ui>Apply</Ui>.
            </li>
        </Steps>
        <p>
            Edit a preset later and every object using it updates too. Delete it
            and those objects keep their look.
        </p>

        <H2>Preset or rule?</H2>
        <Bullets>
            <li>
                Use a <Ui>preset</Ui> when you decide which objects get the
                look.
            </li>
            <li>
                Use a <DocLink slug="categorize-by-data">rule</DocLink> when the
                data should decide.
            </li>
        </Bullets>
        <p>
            You can use both. A rule paints over a preset, but only for the one
            style it sets.
        </p>
    </>
)

export default LegendPresetsContent
