import { test, expect } from './helpers/test.js'
import { GQL_MOCK_RESPONSES, triggerUndoKeyboard } from './helpers/index.js'

const LOCAL_BASE = '77777777-7777-7777-7777-777777777777'
const AHMEDABAD = [72.5714, 23.0225]

const square = (lng, lat) => ({
    type: 'Polygon',
    coordinates: [
        [
            [lng, lat],
            [lng + 0.1, lat],
            [lng + 0.1, lat + 0.1],
            [lng, lat + 0.1],
            [lng, lat],
        ],
    ],
})

const district = (id, lng, density) => ({
    type: 'Feature',
    id,
    properties: density === undefined ? { name: id } : { name: id, density },
    geometry: square(lng, 23.0),
})

const DISTRICTS = {
    type: 'FeatureCollection',
    features: [
        district('sparse', 72.0, 100),
        district('mid', 72.2, 500),
        district('dense', 72.4, 900),
        district('unknown', 72.6),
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

async function importDistricts(page) {
    await page.click('[title="Menu"]')
    await page.getByText('Import canvas').click()
    const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByText('Import GeoJSON').click(),
    ])
    await chooser.setFiles({
        name: 'districts.geojson',
        mimeType: 'application/geo+json',
        buffer: Buffer.from(JSON.stringify(DISTRICTS)),
    })
    await page.getByText('Add to map').click()
    await expect
        .poll(
            async () => Object.keys((await readState(page)).components).length
        )
        .toBe(4)
}

const readState = (page) =>
    page.evaluate((base) => {
        const json = (key) => JSON.parse(localStorage.getItem(key) || 'null')
        const meta = json(`mapcursor_meta_${base}`) ?? {
            properties: [],
            values: [],
        }
        return {
            components: json('mapcursor_local_draft')?.components ?? {},
            presets: json(`mapcursor_legend_presets_${base}`) ?? [],
            rules: json(`mapcursor_classifications_${base}`) ?? [],
            meta,
        }
    }, LOCAL_BASE)

// Which preset each district ended up bound to, by its GeoJSON id.
async function boundByDistrict(page) {
    const { components, presets } = await readState(page)
    const byId = new Map(presets.map((p) => [p.id, p]))
    const out = {}
    Object.values(components).forEach((r) => {
        const preset = byId.get(r.legendPresetId)
        out[r.metadata.properties.sourceFeatureId] = {
            preset: preset?.name ?? null,
            stroke: r.stroke,
            presetStroke: preset?.style.stroke ?? null,
        }
    })
    return out
}

async function setBreak(page, index, value) {
    const input = page.getByLabel(`Upper bound of class ${index}`)
    await input.fill(String(value))
    await input.blur()
}

test.describe('Colour by property', () => {
    test('a range rule colours every area from its value, and edits restyle them', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await importDistricts(page)

        await page
            .getByRole('button', { name: /Colour by property/ })
            .first()
            .click()
        const wizard = page.getByTestId('colour-rule-wizard')
        await expect(wizard).toBeVisible()
        await expect(wizard.getByLabel('Property')).toHaveValue(/.+/)
        await expect(wizard.getByLabel('Upper bound of class 1')).toBeVisible()

        await setBreak(page, 1, 400)
        await setBreak(page, 2, 800)
        await wizard.getByLabel(/Colour objects with no value/).check()
        await wizard.getByRole('button', { name: 'Colour objects' }).click()
        await expect(wizard).toBeHidden()

        await expect
            .poll(async () => (await boundByDistrict(page)).dense?.preset)
            .toBe('density: ≥ 800')
        const bound = await boundByDistrict(page)
        expect(bound.sparse.preset).toBe('density: < 400')
        expect(bound.mid.preset).toBe('density: 400 – 800')
        expect(bound.unknown.preset).toBe('density: no value')
        Object.values(bound).forEach((b) =>
            expect(b.stroke).toBe(b.presetStroke)
        )
        expect(new Set(Object.values(bound).map((b) => b.stroke)).size).toBe(4)

        const { rules } = await readState(page)
        expect(rules).toHaveLength(1)
        expect(rules[0]).toMatchObject({ elementType: 'area', kind: 'range' })
        expect(rules[0].classes.map((c) => [c.min, c.max])).toEqual([
            [null, 400],
            [400, 800],
            [800, null],
        ])

        const legend = page.locator(`[data-classification-id="${rules[0].id}"]`)
        await expect(legend.getByText('400 – 800')).toBeVisible()
        await expect(legend.getByText('No value')).toBeVisible()

        // Move the top break above "dense": it drops a class, keeping preset ids.
        const presetOfDense = rules[0].classes[2].presetId
        await legend.hover()
        await legend.getByRole('button', { name: /Edit colour rule/ }).click()
        await expect(wizard.getByLabel('Upper bound of class 2')).toHaveValue(
            '800'
        )
        await setBreak(page, 2, 1000)
        await wizard.getByRole('button', { name: 'Save rule' }).click()
        await expect
            .poll(async () => (await boundByDistrict(page)).dense?.preset)
            .toBe('density: 400 – 1,000')
        const after = await readState(page)
        expect(after.rules[0].classes[2].presetId).toBe(presetOfDense)
        expect(after.presets.find((p) => p.id === presetOfDense).name).toBe(
            'density: ≥ 1,000'
        )
    })

    test('a changed value moves its object to the matching class', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await importDistricts(page)
        const strokeBefore = Object.values(
            (await readState(page)).components
        ).find(
            (r) => r.metadata.properties.sourceFeatureId === 'unknown'
        ).stroke
        await page
            .getByRole('button', { name: /Colour by property/ })
            .first()
            .click()
        const wizard = page.getByTestId('colour-rule-wizard')
        await setBreak(page, 1, 400)
        await setBreak(page, 2, 800)
        await wizard.getByRole('button', { name: 'Colour objects' }).click()
        await expect(wizard).toBeHidden()
        await expect
            .poll(async () => (await boundByDistrict(page)).sparse?.preset)
            .toBe('density: < 400')

        // No value and no fallback: the rule leaves it exactly as imported.
        const unknown = (await boundByDistrict(page)).unknown
        expect(unknown.preset).toBeNull()
        expect(unknown.stroke).toBe(strokeBefore)

        const sparseId = await page.evaluate(() => {
            const draft = JSON.parse(
                localStorage.getItem('mapcursor_local_draft')
            )
            return Object.values(draft.components).find(
                (r) => r.metadata.properties.sourceFeatureId === 'sparse'
            ).id
        })
        const edge = await page.evaluate((id) => {
            const g = document.querySelector(`g[data-component-id="${id}"]`)
            const path = Array.from(g.querySelectorAll('path')).find(
                (n) =>
                    n.getAttribute('stroke') &&
                    n.getAttribute('stroke') !== 'transparent'
            )
            const pt = path.getPointAtLength(path.getTotalLength() * 0.1)
            const sp = path.ownerSVGElement.createSVGPoint()
            sp.x = pt.x
            sp.y = pt.y
            const scr = sp.matrixTransform(path.getScreenCTM())
            return { x: scr.x, y: scr.y }
        }, sparseId)
        await page.mouse.click(edge.x, edge.y)
        await page.getByRole('button', { name: 'Edit density' }).click()
        const field = page.locator('input[inputmode=decimal]').last()
        await field.fill('950')
        await page.getByRole('button', { name: 'Save', exact: true }).click()

        await expect
            .poll(async () => (await boundByDistrict(page)).sparse?.preset)
            .toBe('density: ≥ 800')
        const bound = await boundByDistrict(page)
        expect(bound.sparse.stroke).toBe(bound.dense.stroke)

        // Undoing the value edit puts it back in its old class.
        await triggerUndoKeyboard(page)
        await expect
            .poll(async () => (await boundByDistrict(page)).sparse?.preset)
            .toBe('density: < 400')
    })
})
