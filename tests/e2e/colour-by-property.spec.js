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
    await page.getByText('Import data').click()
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

// An area's opacity is part of its painted fill.
const atHalf = (hex) => {
    const n = parseInt(hex.slice(1), 16)
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0.5)`
}

// The fill painted on each district, by its GeoJSON id.
async function paintedFills(page) {
    const { components } = await readState(page)
    const ids = Object.values(components).map((r) => [
        r.metadata.properties.sourceFeatureId,
        r.id,
    ])
    return page.evaluate(
        (pairs) =>
            Object.fromEntries(
                pairs.map(([name, id]) => {
                    const g = document.querySelector(
                        `g[data-component-id="${id}"]`
                    )
                    const fills = Array.from(g?.querySelectorAll('path') ?? [])
                        .map((n) => n.getAttribute('fill'))
                        .filter((f) => f && !/none|transparent/.test(f))
                    return [name, fills[0] ?? null]
                })
            ),
        ids
    )
}

const ownStyles = async (page) =>
    Object.values((await readState(page)).components).map(
        ({ id, stroke, fill, fillColor, opacity, linewidth }) => ({
            id,
            stroke,
            fill,
            fillColor,
            opacity,
            linewidth,
        })
    )

async function setBreak(page, index, value) {
    const input = page.getByLabel(`Upper bound of class ${index}`)
    await input.fill(String(value))
    await input.blur()
}

async function openWizard(page) {
    await page
        .getByRole('button', { name: '+ Add rule' })
        .first()
        .click()
    const wizard = page.getByTestId('rule-wizard')
    await expect(wizard.getByLabel('Upper bound of class 1')).toBeVisible()
    return wizard
}

test.describe('Colour by property', () => {
    test('a range rule paints every area, and removing it restores them', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await importDistricts(page)
        const own = await ownStyles(page)
        const fillsBefore = await paintedFills(page)

        const wizard = await openWizard(page)
        await setBreak(page, 1, 400)
        await setBreak(page, 2, 800)
        await wizard.getByLabel(/Style objects with no value/).check()
        await wizard.getByRole('button', { name: 'Add rule', exact: true }).click()
        await expect(wizard).toBeHidden()

        await expect
            .poll(async () => (await readState(page)).rules.length)
            .toBe(1)
        const { rules, presets } = await readState(page)
        const [rule] = rules
        expect(presets).toEqual([])
        expect(rule).toMatchObject({
            elementType: 'area',
            kind: 'range',
            styleKey: 'fillColor',
        })
        expect(rule.classes.map((c) => [c.min, c.max])).toEqual([
            [null, 400],
            [400, 800],
            [800, null],
        ])
        const [low, middle, high] = rule.classes.map((c) => c.styleValue)
        await expect
            .poll(() => paintedFills(page))
            .toEqual({
                sparse: atHalf(low),
                mid: atHalf(middle),
                dense: atHalf(high),
                unknown: atHalf(rule.fallbackValue),
            })
        expect(new Set([low, middle, high, rule.fallbackValue]).size).toBe(4)
        expect(await ownStyles(page)).toEqual(own)

        const legend = page.locator(`[data-classification-id="${rule.id}"]`)
        await expect(legend.getByText('400 – 800')).toBeVisible()
        await expect(legend.getByText('No value')).toBeVisible()

        // Move the top break above "dense": it drops a class.
        await legend.hover()
        await legend.getByRole('button', { name: /Edit rule/ }).click()
        await expect(wizard.getByLabel('Upper bound of class 2')).toHaveValue(
            '800'
        )
        await setBreak(page, 2, 1000)
        await wizard.getByRole('button', { name: 'Save rule' }).click()
        await expect
            .poll(async () => (await paintedFills(page)).dense)
            .toBe(atHalf(middle))
        expect((await readState(page)).rules.map((r) => r.id)).toEqual([
            rule.id,
        ])

        await legend.hover()
        await legend.getByRole('button', { name: /Remove rule/ }).click()
        await expect.poll(() => paintedFills(page)).toEqual(fillsBefore)
        expect((await readState(page)).rules).toEqual([])
    })

    test('a changed value moves its object to the matching class', async ({
        page,
    }) => {
        await openEmptyLocal(page)
        await importDistricts(page)
        const unknownBefore = (await paintedFills(page)).unknown
        const wizard = await openWizard(page)
        await setBreak(page, 1, 400)
        await setBreak(page, 2, 800)
        await wizard.getByRole('button', { name: 'Add rule', exact: true }).click()
        await expect(wizard).toBeHidden()
        await expect
            .poll(async () => (await readState(page)).rules.length)
            .toBe(1)
        const [low, , high] = (await readState(page)).rules[0].classes.map(
            (c) => c.styleValue
        )
        await expect
            .poll(async () => (await paintedFills(page)).sparse)
            .toBe(atHalf(low))
        // No value and no fallback: the rule leaves it exactly as imported.
        expect((await paintedFills(page)).unknown).toBe(unknownBefore)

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
            .poll(async () => (await paintedFills(page)).sparse)
            .toBe(atHalf(high))

        // Undoing the value edit puts it back in its old class.
        await triggerUndoKeyboard(page)
        await expect
            .poll(async () => (await paintedFills(page)).sparse)
            .toBe(atHalf(low))
    })
})
