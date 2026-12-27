import { test, expect } from './helpers/test.js'
import {
    GQL_MOCK_RESPONSES,
    triggerUndoKeyboard,
    vertexCentres,
} from './helpers/index.js'

const LOCAL_BASE = '88888888-8888-8888-8888-888888888888'
const AHMEDABAD = [72.5714, 23.0225]

const ring = (lng, lat, s) => [
    [lng, lat],
    [lng + s, lat],
    [lng + s, lat + s],
    [lng, lat + s],
    [lng, lat],
]

const DISTRICTS = {
    type: 'FeatureCollection',
    features: [
        {
            type: 'Feature',
            id: 'GJ-DW',
            properties: { district: 'Devbhumi Dwarka', density: 162.5 },
            geometry: {
                type: 'MultiPolygon',
                coordinates: [
                    [ring(69.2, 22.0, 0.4), ring(69.3, 22.1, 0.1)],
                    [ring(69.0, 22.5, 0.05)],
                ],
            },
        },
        {
            type: 'Feature',
            properties: { name: 'NH-47' },
            geometry: {
                type: 'LineString',
                coordinates: [
                    [69.25, 22.05],
                    [69.6, 22.4],
                ],
            },
        },
        {
            type: 'Feature',
            properties: { name: 'Dwarka' },
            geometry: { type: 'Point', coordinates: [68.97, 22.24] },
        },
    ],
}

async function openEmptyLocal(page) {
    await page.route(/\/auth\/(session|register)$/, (route) =>
        route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers: { 'access-control-allow-origin': '*' },
            body: JSON.stringify({ token: 'e2e-token', userId: 'test-user-id' }),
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
                JSON.stringify({ mapAnchor: { lngLat, zoom: 16 }, savedAt: Date.now() })
            )
        },
        { base: LOCAL_BASE, lngLat: AHMEDABAD }
    )
    await page.goto('/')
    await page.waitForSelector('#main-two-root svg', { timeout: 15_000 })
    await page.waitForTimeout(1000)
}

async function importFile(page, name, content) {
    await page.click('[title="Menu"]')
    await page.getByText('Import canvas').click()
    const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByText('Import GeoJSON').click(),
    ])
    await chooser.setFiles({
        name,
        mimeType: 'application/geo+json',
        buffer: Buffer.from(JSON.stringify(content)),
    })
}

const readDraft = (page) =>
    page.evaluate(() => {
        const raw = localStorage.getItem('mapcursor_local_draft')
        return raw ? JSON.parse(raw) : null
    })

test.describe('GeoJSON import', () => {
    test('adds features as objects, with properties as meta, in one undo step', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await importFile(page, 'districts.geojson', DISTRICTS)

        await expect(page.getByText('Add GeoJSON to map')).toBeVisible()
        await expect(page.getByText('Found 1 area, 1 route and 1 point.')).toBeVisible()
        await page.getByText('Add to map').click()

        await expect
            .poll(async () => Object.keys((await readDraft(page))?.components ?? {}).length)
            .toBe(3)
        const records = Object.values((await readDraft(page)).components)
        expect(records.map((r) => r.componentType).sort()).toEqual(['area', 'point', 'route'])
        records.forEach((r) => expect(r.origin).toBe('geojson'))
        expect(new Set(records.map((r) => r.datasetId)).size).toBe(1)

        const area = records.find((r) => r.componentType === 'area')
        expect(area.metadata.geometry.type).toBe('MultiPolygon')
        expect(area.metadata.properties.sourceFeatureId).toBe('GJ-DW')
        expect(area.metadata.properties.density).toBeUndefined()

        const anchor = await page.evaluate(
            (base) =>
                JSON.parse(localStorage.getItem(`mapcursor_map_anchor_${base}`)).mapAnchor,
            LOCAL_BASE
        )
        expect(anchor.zoom).toBe(16)
        expect(anchor.lngLat[0]).toBeGreaterThan(68.9)
        expect(anchor.lngLat[0]).toBeLessThan(69.7)

        const path = page
            .locator(
                `[data-component-id="${area.id}"] path:not([pointer-events="stroke"])`
            )
            .first()
        await expect(path).toHaveAttribute('fill-rule', 'evenodd')
        const d = await path.getAttribute('d')
        expect(d.match(/M/g)).toHaveLength(3)
        expect(d.match(/Z/g)).toHaveLength(3)

        const meta = await page.evaluate(
            (base) => JSON.parse(localStorage.getItem(`mapcursor_meta_${base}`) || 'null'),
            LOCAL_BASE
        )
        const byName = Object.fromEntries(meta.properties.map((p) => [p.name, p]))
        expect(byName.density.type).toBe('number')
        expect(byName.district.type).toBe('text')
        const density = meta.values.find(
            (v) => v.propertyId === byName.density.id && v.objectId === area.id
        )
        expect(density.value).toBe(162.5)

        await triggerUndoKeyboard(page)
        await expect(page.locator(`[data-component-id="${area.id}"]`)).toHaveCount(0)
        await expect.poll(() => readDraft(page)).toBeNull()
    })

    test('an imported route gets vertex handles, and a drag keeps the other points exact', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await importFile(page, 'road.geojson', {
            type: 'Feature',
            properties: {},
            geometry: {
                type: 'LineString',
                coordinates: [
                    [69.1234567, 22.1234567],
                    [69.2345678, 22.1876543],
                    [69.3456789, 22.1345678],
                ],
            },
        })
        await page.getByText('Add to map').click()
        await expect
            .poll(async () => Object.keys((await readDraft(page))?.components ?? {}).length)
            .toBe(1)
        const [before] = Object.values((await readDraft(page)).components)
        const coords = before.metadata.geometry.coordinates
        expect(coords.flat().some((n) => !Number.isInteger(n))).toBe(true)

        const handles = page.locator(`.is-vertex-handle[data-component-id="${before.id}"]`)
        await expect(handles).toHaveCount(0)
        const centreOf = async (i) => {
            const r = await handles.nth(i).boundingBox()
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
        }

        const [first] = await vertexCentres(page)
        await page.mouse.click(first.x, first.y)
        await expect(handles).toHaveCount(3)
        await page.waitForTimeout(300)
        const grab = await centreOf(0)
        await page.mouse.move(grab.x, grab.y)
        await page.mouse.down()
        await page.mouse.move(grab.x + 40, grab.y + 60, { steps: 8 })
        await page.mouse.up()

        await expect
            .poll(async () => {
                const draft = await readDraft(page)
                return draft.components[before.id].metadata.geometry.coordinates[0]
            })
            .not.toEqual(coords[0])
        const after = (await readDraft(page)).components[before.id].metadata.geometry
        expect(after.type).toBe('LineString')
        expect(after.coordinates[1]).toEqual(coords[1])
        expect(after.coordinates[2]).toEqual(coords[2])
    })

    test('explains a projected file instead of importing it', async ({ page }) => {
        await openEmptyLocal(page)
        await importFile(page, 'utm.geojson', {
            type: 'FeatureCollection',
            features: [
                {
                    type: 'Feature',
                    properties: {},
                    geometry: { type: 'Point', coordinates: [500000, 2500000] },
                },
            ],
        })
        await expect(page.getByText(/WGS 84/)).toBeVisible()
        await expect(page.getByText('Add to map')).toHaveCount(0)
    })
})
