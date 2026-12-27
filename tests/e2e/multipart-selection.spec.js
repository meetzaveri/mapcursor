import { test, expect } from './helpers/test.js'
import { GQL_MOCK_RESPONSES } from './helpers/index.js'

const LOCAL_BASE = '55555555-5555-5555-5555-555555555555'
const AHMEDABAD = [72.5714, 23.0225]

const ring = (lng, lat, s) => [
    [lng, lat],
    [lng + s, lat],
    [lng + s, lat + s],
    [lng, lat + s],
    [lng, lat],
]

const SHAPES = {
    type: 'FeatureCollection',
    features: [
        {
            type: 'Feature',
            properties: { name: 'Islands' },
            geometry: {
                type: 'MultiPolygon',
                coordinates: [
                    [ring(72.55, 23.02, 0.01)],
                    [ring(72.53, 23.0, 0.005)],
                ],
            },
        },
        {
            type: 'Feature',
            properties: { name: 'Enclave' },
            geometry: {
                type: 'Polygon',
                coordinates: [
                    ring(72.58, 23.02, 0.01),
                    ring(72.583, 23.023, 0.003),
                ],
            },
        },
        {
            type: 'Feature',
            properties: { name: 'River' },
            geometry: {
                type: 'MultiLineString',
                coordinates: [
                    [
                        [72.55, 23.04],
                        [72.57, 23.045],
                    ],
                    [
                        [72.58, 23.04],
                        [72.6, 23.05],
                    ],
                ],
            },
        },
        {
            type: 'Feature',
            properties: { name: 'Road' },
            geometry: {
                type: 'LineString',
                coordinates: [
                    [72.55, 23.01],
                    [72.6, 23.012],
                ],
            },
        },
    ],
}

async function openEmptyLocal(page) {
    await page.route(/\/auth\/(session|register)$/, (route) =>
        route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers: { 'access-control-allow-origin': '*' },
            body: JSON.stringify({
                token: 'e2e-token',
                userId: 'test-user-id',
            }),
        })
    )
    await page.route('**/v1/graphql', async (route) => {
        let data = {}
        try {
            const body = JSON.parse(route.request().postData() || '{}')
            data = GQL_MOCK_RESPONSES[body.operationName] ?? {}
        } catch (_) {}
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data }),
        })
    })
    await page.addInitScript(
        ({ base, lngLat }) => {
            if (sessionStorage.getItem('seeded')) return
            sessionStorage.setItem('seeded', '1')
            localStorage.setItem('userId', 'test-user-id')
            localStorage.setItem('mapcursor_local_base_id', base)
            localStorage.setItem(
                `mapcursor_map_anchor_${base}`,
                JSON.stringify({
                    mapAnchor: { lngLat, zoom: 16 },
                    savedAt: Date.now(),
                })
            )
        },
        { base: LOCAL_BASE, lngLat: AHMEDABAD }
    )
    await page.goto('/')
    await page.waitForSelector('#main-two-root svg', { timeout: 15_000 })
    await page.waitForTimeout(1000)
}

async function dropFile(page, name, content, type = 'application/geo+json') {
    const dataTransfer = await page.evaluateHandle(
        ({ name, content, type }) => {
            const dt = new DataTransfer()
            dt.items.add(new File([content], name, { type }))
            return dt
        },
        { name, content, type }
    )
    await page
        .locator('#main-two-root')
        .dispatchEvent('dragover', { dataTransfer })
    await page.locator('#main-two-root').dispatchEvent('drop', { dataTransfer })
}

const readComponents = (page) =>
    page.evaluate(
        () =>
            JSON.parse(localStorage.getItem('mapcursor_local_draft') || '{}')
                .components ?? {}
    )

const pointOnEdge = (page, id) =>
    page.evaluate((id) => {
        const path = document.querySelector(`g[data-component-id="${id}"] path`)
        const pt = path.getPointAtLength(path.getTotalLength() * 0.05)
        const sp = path.ownerSVGElement.createSVGPoint()
        sp.x = pt.x
        sp.y = pt.y
        const s = sp.matrixTransform(path.getScreenCTM())
        return { x: s.x, y: s.y }
    }, id)

const outline = (page, id) =>
    page.locator(`.mc-selection-outline[data-component-id="${id}"]`)

test('shapes without vertex handles show a selection outline while selected', async ({
    page,
}) => {
    await openEmptyLocal(page)
    await dropFile(page, 'shapes.geojson', JSON.stringify(SHAPES))
    await page.getByText('Add to map').click()
    await expect
        .poll(async () => Object.keys(await readComponents(page)).length)
        .toBe(4)
    const byName = {}
    const meta = await page.evaluate(
        (base) => JSON.parse(localStorage.getItem(`mapcursor_meta_${base}`)),
        LOCAL_BASE
    )
    const nameProp = meta.properties.find((p) => p.name === 'name')
    meta.values
        .filter((v) => v.propertyId === nameProp.id)
        .forEach((v) => {
            byName[v.value] = v.objectId
        })
    const outlined = ['Islands', 'Enclave', 'River']

    for (const name of outlined) {
        await expect(outline(page, byName[name])).toHaveAttribute(
            'visibility',
            'hidden'
        )
    }
    await expect(outline(page, byName.Road)).toHaveCount(0)

    for (const name of outlined) {
        const p = await pointOnEdge(page, byName[name])
        await page.mouse.click(p.x, p.y)
        await expect(outline(page, byName[name])).toHaveAttribute(
            'visibility',
            'visible'
        )
        for (const other of outlined.filter((n) => n !== name)) {
            await expect(outline(page, byName[other])).toHaveAttribute(
                'visibility',
                'hidden'
            )
        }
        const d = await page
            .locator(`g[data-component-id="${byName[name]}"] path`)
            .first()
            .getAttribute('d')
        await expect(outline(page, byName[name])).toHaveAttribute('d', d)
    }
    const islandsD = await outline(page, byName.Islands).getAttribute('d')
    expect(islandsD.match(/M/g)).toHaveLength(2)

    const road = await pointOnEdge(page, byName.Road)
    await page.mouse.click(road.x, road.y)
    await expect(
        page.locator(`.is-vertex-handle[data-component-id="${byName.Road}"]`)
    ).toHaveCount(2)
    for (const name of outlined) {
        await expect(outline(page, byName[name])).toHaveAttribute(
            'visibility',
            'hidden'
        )
    }
})
