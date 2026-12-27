import { test, expect } from './helpers/test.js'
import { GQL_MOCK_RESPONSES, triggerUndoKeyboard } from './helpers/index.js'

const LOCAL_BASE = '66666666-6666-6666-6666-666666666666'
const AHMEDABAD = [72.5714, 23.0225]

const SEED = {
    type: 'FeatureCollection',
    features: [
        {
            type: 'Feature',
            properties: { name: 'Lake', density: 500 },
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
            properties: { name: 'Gate' },
            geometry: { type: 'Point', coordinates: [72.58, 23.025] },
        },
    ],
}

async function openWithSeed(page) {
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

    await page.click('[title="Menu"]')
    await page.getByText('Import canvas').click()
    const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByText('Import GeoJSON').click(),
    ])
    await chooser.setFiles({
        name: 'seed.geojson',
        mimeType: 'application/geo+json',
        buffer: Buffer.from(JSON.stringify(SEED)),
    })
    await page.getByText('Add to map').click()
    await expect
        .poll(async () => Object.keys(await readComponents(page)).length)
        .toBe(2)
}

const readComponents = (page) =>
    page.evaluate(
        () =>
            JSON.parse(localStorage.getItem('mapcursor_local_draft') || '{}')
                .components ?? {}
    )

async function openEditor(page) {
    await page.click('[title="Menu"]')
    await page.getByText('Edit as GeoJSON').click()
    const editor = page.getByTestId('geojson-editor')
    await expect(editor).toBeVisible()
    const area = editor.getByLabel('GeoJSON', { exact: true })
    await expect
        .poll(async () => (await area.inputValue()).includes('"Lake"'))
        .toBe(true)
    return { editor, area }
}

const readText = async (area) => JSON.parse(await area.inputValue())

// The overlay lasts a few hundred ms, so it is recorded as it appears
// rather than polled for.
const watchOverlay = (page) =>
    page.evaluate(() => {
        window.__overlaySeen = []
        window.__overlayObserver?.disconnect()
        const obs = new MutationObserver((records) => {
            for (const r of records) {
                r.addedNodes.forEach((n) => {
                    if (n.dataset?.testid !== 'geojson-history-busy') return
                    window.__overlaySeen.push({
                        label: n.getAttribute('aria-label'),
                        readOnly: document.querySelector(
                            'textarea[aria-label="GeoJSON"]'
                        ).readOnly,
                    })
                })
            }
        })
        obs.observe(document.body, { childList: true, subtree: true })
        window.__overlayObserver = obs
    })

const overlaySeen = (page) => page.evaluate(() => window.__overlaySeen)

async function edit(area, mutate) {
    const fc = await readText(area)
    mutate(fc)
    await area.fill(JSON.stringify(fc, null, 2))
}

const byName = (fc, name) => fc.features.find((f) => f.properties.name === name)

test.describe('GeoJSON editor', () => {
    test('shows the map as GeoJSON and applies a style edit as one undo step', async ({
        page,
    }) => {
        await openWithSeed(page)
        const { editor, area } = await openEditor(page)
        const fc = await readText(area)
        expect(fc.features).toHaveLength(2)
        const gate = byName(fc, 'Gate')
        expect(gate.id).toBeTruthy()
        expect(gate.properties['marker-color']).toBe('#FF5630')
        expect(byName(fc, 'Lake').properties).toMatchObject({
            density: 500,
            stroke: '#A32D2D',
        })
        await expect(
            editor.getByText('2 features.', { exact: false })
        ).toBeVisible()

        await edit(area, (f) => {
            byName(f, 'Gate').properties['marker-color'] = '#123456'
        })
        await expect
            .poll(async () => (await readComponents(page))[gate.id]?.fill)
            .toBe('#123456')
        await expect(editor.getByText('In sync with the map')).toBeVisible()

        await area.blur()
        await page.mouse.click(300, 600)
        await triggerUndoKeyboard(page)
        await expect
            .poll(async () => (await readComponents(page))[gate.id]?.fill)
            .toBe('#FF5630')
        await expect
            .poll(
                async () =>
                    byName(await readText(area), 'Gate').properties[
                        'marker-color'
                    ]
            )
            .toBe('#FF5630')
    })

    test('a feature typed without an id is drawn, and gets its id written back', async ({
        page,
    }) => {
        await openWithSeed(page)
        const { area } = await openEditor(page)
        await edit(area, (f) => {
            f.features.push({
                type: 'Feature',
                properties: { name: 'Road', lanes: 4, stroke: '#00AA00' },
                geometry: {
                    type: 'LineString',
                    coordinates: [
                        [72.55, 23.01],
                        [72.57, 23.015],
                    ],
                },
            })
        })
        await expect
            .poll(async () => Object.keys(await readComponents(page)).length)
            .toBe(3)
        const road = Object.values(await readComponents(page)).find(
            (r) => r.componentType === 'route'
        )
        expect(road.stroke).toBe('#00AA00')
        await expect
            .poll(async () => byName(await readText(area), 'Road')?.id)
            .toBe(road.id)
        await expect(
            page.locator(`g[data-component-id="${road.id}"]`)
        ).toHaveCount(1)
    })

    test('moving a vertex in the text moves it on the map, keeping the id', async ({
        page,
    }) => {
        await openWithSeed(page)
        const { area } = await openEditor(page)
        const lake = byName(await readText(area), 'Lake')
        const pathOf = () =>
            page
                .locator(`g[data-component-id="${lake.id}"] path`)
                .first()
                .getAttribute('d')
        const before = await pathOf()
        const geometryOf = async () =>
            JSON.stringify(
                (await readComponents(page))[lake.id]?.metadata.geometry
            )
        const geometryBefore = await geometryOf()
        await edit(area, (f) => {
            byName(f, 'Lake').geometry.coordinates[0][2] = [72.565, 23.035]
        })
        await expect.poll(geometryOf).not.toBe(geometryBefore)
        await expect.poll(pathOf).not.toBe(before)
        expect(Object.keys(await readComponents(page))).toContain(lake.id)
        await expect
            .poll(
                async () =>
                    byName(await readText(area), 'Lake').geometry
                        .coordinates[0][2]
            )
            .toEqual([72.565, 23.035])
    })

    test('invalid text leaves the map alone until fixed or discarded', async ({
        page,
    }) => {
        await openWithSeed(page)
        const { editor, area } = await openEditor(page)
        const good = await area.inputValue()
        await area.fill(
            good.replace('"FeatureCollection",', '"FeatureCollection"')
        )
        await expect(editor.getByRole('alert')).toContainText(
            /Line \d+: this isn't valid JSON/
        )
        await expect(editor.getByText('Not applied')).toBeVisible()

        const bad = JSON.parse(good)
        bad.features[0].properties.density = 'lots'
        await area.fill(JSON.stringify(bad, null, 2))
        await expect(editor.getByRole('alert')).toContainText(
            'Feature 1: "density": Enter a number.'
        )
        expect(Object.keys(await readComponents(page))).toHaveLength(2)

        await editor.getByRole('button', { name: 'Discard my edits' }).click()
        await expect(editor.getByRole('alert')).toHaveCount(0)
        expect(byName(await readText(area), 'Lake').properties.density).toBe(
            500
        )
    })

    test('removing a feature deletes its object, and undo brings both back', async ({
        page,
    }) => {
        await openWithSeed(page)
        const { area } = await openEditor(page)
        await edit(area, (f) => {
            f.features = f.features.filter((x) => x.properties.name !== 'Gate')
        })
        await expect
            .poll(async () => Object.keys(await readComponents(page)).length)
            .toBe(1)
        await area.blur()
        await page.mouse.click(300, 600)
        await triggerUndoKeyboard(page)
        await expect
            .poll(async () => Object.keys(await readComponents(page)).length)
            .toBe(2)
        await expect
            .poll(async () => (await readText(area)).features.length)
            .toBe(2)
    })

    test('undo and redo work with the cursor in the editor', async ({
        page,
    }) => {
        await openWithSeed(page)
        const { editor, area } = await openEditor(page)
        const gate = byName(await readText(area), 'Gate')
        const fillOf = async () => (await readComponents(page))[gate.id]?.fill
        const textColour = async () =>
            byName(await readText(area), 'Gate').properties['marker-color']

        await edit(area, (f) => {
            byName(f, 'Gate').properties['marker-color'] = '#123456'
        })
        await expect.poll(fillOf).toBe('#123456')
        await expect(editor.getByText('In sync with the map')).toBeVisible()

        const busy = editor.getByTestId('geojson-history-busy')
        await watchOverlay(page)
        await area.press('ControlOrMeta+z')
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
        await expect.poll(fillOf).toBe('#FF5630')
        await expect(busy).toBeHidden()
        await expect(area).not.toHaveAttribute('readonly', '')
        await expect.poll(textColour).toBe('#FF5630')
        expect(await overlaySeen(page)).toEqual([
            { label: 'Undoing…', readOnly: true },
        ])
        await expect(area).toBeFocused()

        await watchOverlay(page)
        await area.press('ControlOrMeta+Shift+z')
        await expect.poll(fillOf).toBe('#123456')
        await expect.poll(textColour).toBe('#123456')
        await expect(busy).toBeHidden()
        expect(await overlaySeen(page)).toEqual([
            { label: 'Redoing…', readOnly: true },
        ])

        await edit(area, (f) => {
            byName(f, 'Gate').properties['marker-color'] = '#ABCDEF'
        })
        await watchOverlay(page)
        await area.press('ControlOrMeta+z')
        await expect.poll(textColour).toBe('#123456')
        await expect(editor.getByText('In sync with the map')).toBeVisible()
        await page.waitForTimeout(1000)
        expect(await fillOf()).toBe('#123456')
        expect(await overlaySeen(page)).toEqual([])
    })
})

test('the editor funnel is tracked once per open, without content', async ({
    page,
}) => {
    await page.addInitScript(() => {
        window.__tracked = []
        window.umami = {
            track: (name, data) => window.__tracked.push({ name, data }),
        }
    })
    const tracked = () =>
        page.evaluate(() =>
            window.__tracked
                .filter((e) => e.name.startsWith('geojson_'))
                .map(({ name, data: { build, ...rest } }) => ({ name, ...rest }))
        )
    const replaceText = async (area, text) => {
        await area.selectText()
        await page.evaluate((value) => {
            document.execCommand('insertText', false, value)
        }, text)
    }

    await openWithSeed(page)
    const { editor, area } = await openEditor(page)
    expect(await tracked()).toEqual([{ name: 'geojson_editor_opened' }])

    await area.click()
    const original = await area.inputValue()
    await replaceText(area, original.replace('"Gate"', '"Pier"'))
    const applied = [
        { name: 'geojson_editor_opened' },
        { name: 'geojson_editor_focused' },
        { name: 'geojson_edited', via: 'type' },
        { name: 'geojson_applied' },
    ]
    await expect.poll(tracked).toEqual(applied)

    await replaceText(area, '{ broken')
    await expect(editor.getByRole('alert')).toBeVisible()
    await replaceText(area, '{ still broken')
    await page.waitForTimeout(1000)
    const all = [...applied, { name: 'geojson_apply_failed', reason: 'syntax' }]
    expect(await tracked()).toEqual(all)

    await editor.getByText('Discard my edits').click()
    await editor.getByLabel('Close GeoJSON editor').click()
    const reopened = await openEditor(page)
    await reopened.area.click()
    await reopened.area.selectText()
    await page.keyboard.press('ControlOrMeta+C')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ControlOrMeta+V')
    await expect
        .poll(async () => (await tracked()).slice(all.length))
        .toContainEqual({ name: 'geojson_edited', via: 'paste' })
})
