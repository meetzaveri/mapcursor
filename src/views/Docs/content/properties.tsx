import type { ReactElement } from 'react'
import { Bullets, Code, DocLink, H2, Steps, Ui } from './parts'

const PropertiesContent = (): ReactElement => (
    <>
        <p>
            A property is a named piece of data on an object, such as{' '}
            <Code>road_type</Code>, <Code>population</Code> or opening hours.
            Properties belong to the whole map: create one on a single point and
            you can fill it in for every other object too. Once objects have
            properties, you can{' '}
            <DocLink slug="categorize-by-data">style them by that data</DocLink>
            .
        </p>

        <H2>Add a property by hand</H2>
        <Steps>
            <li>
                Select a point, route, area, radius map or text. The{' '}
                <Ui>Properties</Ui> card opens.
            </li>
            <li>
                Click <Ui>+ Add property</Ui>. Pick one already on this map, or
                create a new one with a name and a type.
            </li>
            <li>
                Click <Ui>Next</Ui>, enter the value for this object and save.
            </li>
        </Steps>
        <p>The type decides what a value can be, and how rules treat it:</p>
        <Bullets>
            <li>
                <Ui>Number</Ui> and <Ui>Whole number</Ui> are grouped into
                ranges, such as 0 to 500.
            </li>
            <li>
                <Ui>Text</Ui>, <Ui>Date</Ui> and <Ui>Email</Ui> are matched by
                their exact value.
            </li>
            <li>
                <Ui>Image</Ui> holds a photo. Rules can’t use it, and it isn’t
                available on shared maps yet.
            </li>
        </Bullets>

        <H2>Import them from GeoJSON</H2>
        <Steps>
            <li>
                Open the menu and choose <Ui>Import data</Ui>, then{' '}
                <Ui>Import GeoJSON</Ui>. You can also drop the file on the map.
            </li>
            <li>
                Check the summary. It counts the areas, routes and points found
                and lists the properties that come with them.
            </li>
            <li>
                Click <Ui>Add to map</Ui>.
            </li>
        </Steps>
        <p>
            Each key in a feature’s <Code>properties</Code> becomes a property
            on the map. If every value of a key is a number it becomes a Number
            property, otherwise Text. Style keys such as{' '}
            <Code>marker-color</Code> set the object’s look instead. The{' '}
            <DocLink slug="style-reference">style reference</DocLink> lists
            them.
        </p>
        <p>
            Coordinates must be longitude and latitude (WGS 84), as the GeoJSON
            standard requires.
        </p>
    </>
)

export default PropertiesContent
