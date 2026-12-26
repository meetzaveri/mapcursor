import fs from 'node:fs'
import { test, expect } from './helpers/test.js'
import { GQL_MOCK_RESPONSES } from './helpers/index.js'

const LOCAL_BASE = '55555555-5555-5555-5555-555555555555'
const AHMEDABAD = [72.5714, 23.0225]

const DISTRICTS = {
    type: 'FeatureCollection',
    features: [
        {
            type: 'Feature',
            properties: {
                name: 'Lake',
                density: 500,
                stroke: '#00AA55',
                'fill-opacity': 0.3,
            },
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [72.55, 23.02],
                        [72.56, 23.02],
                        [72.56, 23.03],
                        [72.55, 23.03],
                        [72.55, 23.02],
                    ],
                ],
            },
        },
        {
            type: 'Feature',
            properties: { name: 'Gate', 'marker-color': '#112233' },
            geometry: { type: 'Point', coordinates: [72.58, 23.025] },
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

async function exportGeoJson(page) {
    await page.click('[title="Menu"]')
    await page.getByText('Export canvas').click()
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByText('Export as GeoJSON').click(),
    ])
    expect(download.suggestedFilename()).toMatch(/^mapcursor-map-\d+\.geojson$/)
    return JSON.parse(fs.readFileSync(await download.path(), 'utf8'))
}

test.describe('GeoJSON drop and export', () => {
    test('a .geojson file dropped on the map opens the import, simplestyle colours included', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await dropFile(page, 'districts.geojson', JSON.stringify(DISTRICTS))
        await expect(page.getByText('Add GeoJSON to map')).toBeVisible()
        await expect(page.getByText('Found 1 area and 1 point.')).toBeVisible()
        await page.getByText('Add to map').click()

        await expect
            .poll(async () => Object.keys(await readComponents(page)).length)
            .toBe(2)
        const records = Object.values(await readComponents(page))
        const area = records.find((r) => r.componentType === 'area')
        const point = records.find((r) => r.componentType === 'point')
        expect(area).toMatchObject({ stroke: '#00AA55', opacity: 0.3 })
        expect(point.fill).toBe('#112233')

        const meta = await page.evaluate(
            (base) =>
                JSON.parse(localStorage.getItem(`mapcursor_meta_${base}`)),
            LOCAL_BASE
        )
        expect(meta.properties.map((p) => p.name).sort()).toEqual([
            'density',
            'name',
        ])
    })

    test('a dropped file that is not JSON never opens the import', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await dropFile(page, 'notes.txt', 'hello', 'text/plain')
        await expect(page.getByText('Add GeoJSON to map')).toHaveCount(0)
    })

    test('export writes geo objects as GeoJSON, and dropping it back recreates them', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await dropFile(page, 'districts.geojson', JSON.stringify(DISTRICTS))
        await page.getByText('Add to map').click()
        await expect
            .poll(async () => Object.keys(await readComponents(page)).length)
            .toBe(2)

        const fc = await exportGeoJson(page)
        expect(fc.type).toBe('FeatureCollection')
        expect(fc.features).toHaveLength(2)
        const lake = fc.features.find((f) => f.properties.name === 'Lake')
        expect(lake.geometry.coordinates[0][0]).toEqual([72.55, 23.02])
        expect(lake.properties).toMatchObject({
            density: 500,
            stroke: '#00AA55',
            'fill-opacity': 0.3,
        })
        expect(
            fc.features.find((f) => f.properties.name === 'Gate').properties[
                'marker-color'
            ]
        ).toBe('#112233')

        await dropFile(page, 'roundtrip.geojson', JSON.stringify(fc))
        await page.getByText('Add to map').click()
        await expect
            .poll(async () => Object.keys(await readComponents(page)).length)
            .toBe(4)
        const lakes = Object.values(await readComponents(page)).filter(
            (r) => r.componentType === 'area'
        )
        expect(lakes.map((r) => r.stroke)).toEqual(['#00AA55', '#00AA55'])
    })

    test('exporting a map with no geo objects says so instead of downloading', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        let downloaded = false
        page.on('download', () => {
            downloaded = true
        })
        await page.click('[title="Menu"]')
        await page.getByText('Export canvas').click()
        await page.getByText('Export as GeoJSON').click()
        await expect(
            page.getByText(
                'There are no points, areas, routes or circles to export.'
            )
        ).toBeVisible()
        expect(downloaded).toBe(false)
    })
})
