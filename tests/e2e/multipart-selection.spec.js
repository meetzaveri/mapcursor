import { test, expect } from './helpers/test.js'
import {
    GQL_MOCK_RESPONSES,
    triggerUndoKeyboard,
    vertexCentres,
} from './helpers/index.js'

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

const handles = (page, id) =>
    page.locator(`.is-vertex-handle[data-component-id="${id}"]`)

const VERTEX_COUNTS = { Islands: 8, Enclave: 8, River: 4, Road: 2 }

async function importShapes(page) {
    await openEmptyLocal(page)
    await dropFile(page, 'shapes.geojson', JSON.stringify(SHAPES))
    await page.getByText('Add to map').click()
    await expect
        .poll(async () => Object.keys(await readComponents(page)).length)
        .toBe(4)
    const meta = await page.evaluate(
        (base) => JSON.parse(localStorage.getItem(`mapcursor_meta_${base}`)),
        LOCAL_BASE
    )
    const nameProp = meta.properties.find((p) => p.name === 'name')
    return Object.fromEntries(
        meta.values
            .filter((v) => v.propertyId === nameProp.id)
            .map((v) => [v.value, v.objectId])
    )
}

async function select(page, id) {
    const p = await pointOnEdge(page, id)
    await page.mouse.click(p.x, p.y)
}

test('every shape shows the same outline and handles while selected', async ({
    page,
}) => {
    const ids = await importShapes(page)
    await expect(page.locator('.is-vertex-handle')).toHaveCount(0)

    for (const [name, count] of Object.entries(VERTEX_COUNTS)) {
        await select(page, ids[name])
        await expect(handles(page, ids[name])).toHaveCount(count)
        await expect(page.locator('.is-vertex-handle')).toHaveCount(count)
        const outline = page.locator('.mc-selection-outline')
        await expect(outline).toHaveCount(1)
        const { d, shapeD, stroke, widthPx } = await outline.evaluate(
            (el, id) => ({
                d: el.getAttribute('d'),
                shapeD: document
                    .querySelector(`g[data-component-id="${id}"] path`)
                    .getAttribute('d'),
                stroke: el.getAttribute('stroke'),
                widthPx:
                    Number(el.getAttribute('stroke-width')) *
                    el.getScreenCTM().a,
            }),
            ids[name]
        )
        expect(d).toBe(shapeD)
        expect(stroke).toBe('#6965db')
        expect(widthPx).toBeCloseTo(2, 1)
    }
})

for (const [name, index, partOf] of [
    ['Islands', 4, (c) => c[1][0]],
    ['Enclave', 4, (c) => c[1]],
    ['River', 2, (c) => c[1]],
]) {
    test(`dragging a vertex of ${name} edits only that part, and undoes`, async ({
        page,
    }) => {
        const ids = await importShapes(page)
        const id = ids[name]
        const geometry = async () =>
            (await readComponents(page))[id].metadata.geometry
        const before = await geometry()

        await select(page, id)
        await expect(handles(page, id)).toHaveCount(VERTEX_COUNTS[name])
        const grab = (await vertexCentres(page, id))[index]
        await page.mouse.move(grab.x, grab.y)
        await page.mouse.down()
        await page.mouse.move(grab.x + 12, grab.y - 9, { steps: 6 })
        await page.mouse.up()

        await expect.poll(geometry).not.toEqual(before)
        const after = await geometry()
        expect(after.type).toBe(before.type)
        const part = partOf(after.coordinates)
        expect(part[0]).not.toEqual(partOf(before.coordinates)[0])
        if (name !== 'River') expect(part.at(-1)).toEqual(part[0])
        part[0] = partOf(before.coordinates)[0]
        if (name !== 'River') part[part.length - 1] = part[0]
        expect(after).toEqual(before)

        await triggerUndoKeyboard(page)
        await expect.poll(geometry).toEqual(before)
        const undone = (await vertexCentres(page, id))[index]
        expect(Math.abs(undone.x - grab.x)).toBeLessThan(1)
        expect(Math.abs(undone.y - grab.y)).toBeLessThan(1)
    })
}
