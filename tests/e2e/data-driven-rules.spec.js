import { readFileSync } from 'node:fs'
import { test, expect } from './helpers/test.js'
import {
    setupLocalBase,
    baseRow,
    mockAuth,
    GQL_MOCK_RESPONSES,
    getCanvasBox,
    drawArea,
    drawShape,
    drawRoute,
    placePoint,
    clickPointerTool,
    dragSelectArea,
    getDraftComponents,
} from './helpers/index.js'

const COLOUR = '#12ab34'

const rule = (elementType, styleKey, styleValue, extra = {}) => ({
    id: `rule-${elementType}-${styleKey}`,
    propertyId: 'prop-kind',
    elementType,
    kind: 'category',
    styleKey,
    fallbackValue: null,
    datasetId: null,
    position: 0,
    createdBy: null,
    classes: [
        {
            id: `class-${elementType}-${styleKey}`,
            position: 0,
            min: null,
            max: null,
            value: 'yes',
            label: null,
            styleValue,
        },
    ],
    ...extra,
})

const recordsByType = async (page) =>
    Object.fromEntries(
        Object.values((await getDraftComponents(page)) ?? {}).map((c) => [
            c.componentType,
            c,
        ])
    )

// Gives every drawn object the value "yes" and reloads with these rules.
async function openWithRules(page, rules) {
    const objects = Object.values((await getDraftComponents(page)) ?? {}).map(
        (c) => ({ objectId: c.id, objectType: c.componentType })
    )
    await page.evaluate(
        ({ rules, objects }) => {
            const base = localStorage.getItem('mapcursor_local_base_id')
            const put = (key, value) =>
                localStorage.setItem(`${key}_${base}`, JSON.stringify(value))
            put('mapcursor_meta', {
                properties: [
                    {
                        id: 'prop-kind',
                        baseId: base,
                        name: 'Kind',
                        type: 'text',
                        position: 0,
                        createdBy: null,
                    },
                ],
                values: objects.map((object, i) => ({
                    ...object,
                    id: `value-${i}`,
                    baseId: base,
                    propertyId: 'prop-kind',
                    createdBy: null,
                    value: 'yes',
                })),
            })
            put(
                'mapcursor_classifications',
                rules.map((r) => ({ ...r, baseId: base }))
            )
        },
        { rules, objects }
    )
    await page.reload()
    await page.waitForSelector('#main-two-root svg')
    await expect(page.locator('[data-component-id]').first()).toBeAttached()
}

const painted = (page, type, inGroup = false) =>
    page.evaluate(
        ({ type, inGroup }) => {
            const scene = Array.from(window.__mcTwo.scene.children)
            const nodes = inGroup
                ? scene
                      .filter((c) => c?.elementData?.isGroupSelector)
                      .flatMap((c) => Array.from(c.children))
                : scene
            const g = nodes.find((c) => c?.elementData?.componentType === type)
            if (!g) return null
            const shape =
                type === 'point'
                    ? g.children.find((c) => c.radius && c.linewidth > 0)
                    : g.children[0]
            return {
                fill: String(shape.fill),
                stroke: String(shape.stroke),
                linewidth: shape.linewidth,
                dashed: shape.dashes.length > 0 && shape.dashes[0] > 0,
                radius: shape.radius,
                width: shape.width,
                groupOpacity: g.opacity,
                shapeOpacity: shape.opacity,
                icon:
                    g._renderer.elem
                        ?.querySelector('[data-mc-icon]')
                        ?.getAttribute('data-mc-icon') ?? null,
            }
        },
        { type, inGroup }
    )

test.describe('data-driven rules', () => {
    let at
    test.beforeEach(async ({ page }) => {
        await setupLocalBase(page)
        const box = await getCanvasBox(page)
        at = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 }
    })

    const settle = (page, type) =>
        expect.poll(async () => (await recordsByType(page))[type]).toBeTruthy()

    test('a point takes every style a rule can set, and keeps its own', async ({
        page,
    }) => {
        await placePoint(page, at)
        await settle(page, 'point')
        const own = (await recordsByType(page)).point
        await openWithRules(page, [
            rule('point', 'fillColor', COLOUR),
            rule('point', 'radius', 24),
            rule('point', 'borderColor', '#0000ff'),
            rule('point', 'borderWidth', 6),
            rule('point', 'opacity', 0.4),
            rule('point', 'icon', 'cafe'),
            rule('point', 'iconSize', 20),
        ])
        await expect
            .poll(() => painted(page, 'point'))
            .toMatchObject({
                fill: COLOUR,
                stroke: '#0000ff',
                linewidth: 6,
                radius: 24,
                groupOpacity: 0.4,
                icon: 'cafe',
            })
        const after = (await recordsByType(page)).point
        for (const key of ['fill', 'pointRadius', 'borderWidth', 'icon']) {
            expect(after[key] ?? null).toBe(own[key] ?? null)
        }
    })

    test('an area and a route', async ({ page }) => {
        await drawArea(page, [
            { x: at.x - 80, y: at.y - 60 },
            { x: at.x + 80, y: at.y - 60 },
            { x: at.x, y: at.y + 40 },
        ])
        await clickPointerTool(page)
        await drawRoute(page, [
            { x: at.x - 100, y: at.y + 100 },
            { x: at.x + 100, y: at.y + 120 },
        ])
        await settle(page, 'route')
        await openWithRules(page, [
            rule('area', 'fillColor', COLOUR),
            rule('area', 'fillOpacity', 0.8),
            rule('area', 'strokeColor', '#0000ff'),
            rule('area', 'strokeWidth', 7),
            rule('area', 'strokeType', 'dashed'),
            rule('route', 'strokeColor', COLOUR),
            rule('route', 'strokeType', 'dashed'),
        ])
        await expect
            .poll(() => painted(page, 'area'))
            .toMatchObject({
                fill: 'rgba(18,171,52,0.8)',
                stroke: '#0000ff',
                dashed: true,
            })
        await expect
            .poll(() => painted(page, 'route'))
            .toMatchObject({ stroke: COLOUR, dashed: true })
    })

    test('a radius map is sized in metres and cannot be resized by hand', async ({
        page,
    }) => {
        await drawShape(page, 'circle', {
            startX: at.x - 50,
            startY: at.y - 50,
            endX: at.x + 50,
            endY: at.y + 50,
        })
        await settle(page, 'circle')
        const own = (await recordsByType(page)).circle
        await openWithRules(page, [rule('circle', 'radius', 100)])
        const widthOf = async () => (await painted(page, 'circle')).width
        await expect.poll(widthOf).not.toBe(own.width)
        const hundred = await widthOf()
        await openWithRules(page, [rule('circle', 'radius', 200)])
        await expect
            .poll(async () => (await widthOf()) / hundred)
            .toBeCloseTo(2, 5)
        expect((await recordsByType(page)).circle.width).toBe(own.width)
    })

    test('the top rule wins, editing the style explains why, and removing rules restores it', async ({
        page,
    }) => {
        await placePoint(page, at)
        await settle(page, 'point')
        const before = (await painted(page, 'point')).fill
        await openWithRules(page, [
            rule('point', 'fillColor', '#111111', { id: 'low', position: 5 }),
            rule('point', 'fillColor', COLOUR, { id: 'top', position: 1 }),
            rule('point', 'borderWidth', 3),
        ])
        const fill = async () => (await painted(page, 'point')).fill
        await expect.poll(fill).toBe(COLOUR)

        const { id } = (await recordsByType(page)).point
        await page.evaluate((id) => {
            window.dispatchEvent(
                new CustomEvent('selectComponent', { detail: { id } })
            )
        }, id)
        await page.waitForSelector('#floating-toolbar')
        await page.locator('#border-width-section button[title="6px"]').click()
        await expect(
            page.getByText(/border width is set by “Kind”/)
        ).toBeVisible()
        await expect
            .poll(async () => (await recordsByType(page)).point.borderWidth)
            .toBe(6)
        expect((await painted(page, 'point')).linewidth).toBe(3)

        const remove = async (ruleId) => {
            const card = page.locator(`[data-classification-id="${ruleId}"]`)
            await card.hover()
            await card.getByRole('button', { name: /Remove rule/ }).click()
        }
        await remove('top')
        await expect.poll(fill).toBe('#111111')
        await remove('low')
        await expect.poll(fill).toBe(before)
    })

    test('rules show inside a group selection, and hidden members stay hidden', async ({
        page,
    }) => {
        await placePoint(page, at)
        await clickPointerTool(page)
        await placePoint(page, { x: at.x + 90, y: at.y + 10 })
        await settle(page, 'point')
        await openWithRules(page, [
            rule('point', 'fillColor', COLOUR, { fallbackValue: COLOUR }),
            rule('point', 'opacity', 0.5, { fallbackValue: 0.5 }),
        ])
        await expect
            .poll(async () => (await painted(page, 'point')).fill)
            .toBe(COLOUR)
        await page.keyboard.down('Shift')
        await dragSelectArea(page, {
            startX: at.x - 80,
            startY: at.y - 80,
            endX: at.x + 180,
            endY: at.y + 100,
        })
        await page.keyboard.up('Shift')
        await expect
            .poll(() => painted(page, 'point', true))
            .toMatchObject({ fill: COLOUR, groupOpacity: 0.5 })
        expect((await painted(page, 'point')).groupOpacity).toBe(0)
    })

    test('rules travel through export and import', async ({ page }) => {
        await placePoint(page, at)
        await settle(page, 'point')
        await openWithRules(page, [rule('point', 'fillColor', COLOUR)])
        await expect
            .poll(async () => (await painted(page, 'point')).fill)
            .toBe(COLOUR)

        await page.click('[title="Menu"]')
        await page.getByText('Export data').click()
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByText('Export as JSON').click(),
        ])
        const buffer = readFileSync(await download.path())
        expect(JSON.parse(buffer.toString()).classifications).toHaveLength(1)

        // Cleared as the page loads: the app saves its draft on the way out.
        await page.addInitScript(() => {
            if (sessionStorage.getItem('emptied')) return
            sessionStorage.setItem('emptied', '1')
            localStorage.removeItem('mapcursor_local_draft')
            const base = localStorage.getItem('mapcursor_local_base_id')
            localStorage.removeItem(`mapcursor_classifications_${base}`)
        })
        await page.reload()
        await page.waitForSelector('#main-two-root svg')
        await expect(page.locator('[data-component-id]')).toHaveCount(0)

        const importFile = async (choice) => {
            await page.click('[title="Menu"]')
            await page.getByText('Import data').click()
            const [chooser] = await Promise.all([
                page.waitForEvent('filechooser'),
                page.getByText('Import JSON').click(),
            ])
            await chooser.setFiles({
                name: 'canvas.json',
                mimeType: 'application/json',
                buffer,
            })
            await page.getByRole('button', { name: choice }).click()
        }
        const storedRules = () =>
            page.evaluate(() => {
                const base = localStorage.getItem('mapcursor_local_base_id')
                return JSON.parse(
                    localStorage.getItem(`mapcursor_classifications_${base}`) ??
                        '[]'
                )
            })

        await importFile('Open as new canvas')
        await expect.poll(async () => (await storedRules()).length).toBe(1)
        await expect
            .poll(async () => (await painted(page, 'point'))?.fill)
            .toBe(COLOUR)

        await importFile('Merge into current')
        await expect.poll(async () => (await storedRules()).length).toBe(2)
        const [first, second] = await storedRules()
        expect(second.id).not.toBe(first.id)
        expect(second.position).toBeGreaterThan(first.position)
        expect(second.classes[0].styleValue).toBe(COLOUR)
    })

    test('a file opened over the map it came from is drawn, rules included', async ({
        page,
    }) => {
        await placePoint(page, at)
        await settle(page, 'point')
        await openWithRules(page, [rule('point', 'fillColor', COLOUR)])
        await expect
            .poll(async () => (await painted(page, 'point')).fill)
            .toBe(COLOUR)
        const drawnIds = () =>
            page
                .locator('[data-component-id]')
                .evaluateAll((els) => els.map((el) => el.dataset.componentId))
        let previous = await drawnIds()
        expect(previous).toHaveLength(1)

        await page.click('[title="Menu"]')
        await page.getByText('Export data').click()
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByText('Export as JSON').click(),
        ])
        const buffer = readFileSync(await download.path())

        // Twice: the second time the file is opened over its own import.
        for (let i = 0; i < 2; i++) {
            await page.click('[title="Menu"]')
            await page.getByText('Import data').click()
            const [chooser] = await Promise.all([
                page.waitForEvent('filechooser'),
                page.getByText('Import JSON').click(),
            ])
            await chooser.setFiles({
                name: 'canvas.json',
                mimeType: 'application/json',
                buffer,
            })
            await page
                .getByRole('button', { name: 'Open as new canvas' })
                .click()
            await expect
                .poll(async () => {
                    const ids = await drawnIds()
                    return ids.length === 1 && ids[0] !== previous[0]
                })
                .toBe(true)
            await expect
                .poll(async () => (await painted(page, 'point'))?.fill)
                .toBe(COLOUR)
            previous = await drawnIds()
        }

        await page.reload()
        await expect.poll(drawnIds).toEqual(previous)
        await expect
            .poll(async () => (await painted(page, 'point'))?.fill)
            .toBe(COLOUR)
    })

    test('the wizard makes a rule for any style, and the list previews and reorders them', async ({
        page,
    }) => {
        await placePoint(page, at)
        await settle(page, 'point')
        await openWithRules(page, [rule('point', 'fillColor', COLOUR)])
        const wizard = page.getByTestId('rule-wizard')

        await page.getByRole('button', { name: '+ Add rule' }).click()
        await wizard.getByLabel('Style', { exact: true }).selectOption('radius')
        const input = wizard.getByLabel('Style for yes')
        await expect(input).toBeVisible()
        await input.fill('999')
        await expect(input).toHaveAttribute('aria-invalid', 'true')
        await input.fill('30')
        await wizard.getByRole('button', { name: 'Add rule' }).click()
        await expect
            .poll(async () => (await painted(page, 'point')).radius)
            .toBe(30)

        await page.getByRole('button', { name: '+ Add rule' }).click()
        await wizard.getByLabel('Style', { exact: true }).selectOption('icon')
        await wizard.getByRole('button', { name: /Style for yes/ }).click()
        await wizard.getByRole('searchbox').fill('caf')
        await wizard.getByRole('button', { name: 'Cafe', exact: true }).click()
        await wizard.getByRole('button', { name: 'Add rule' }).click()
        await expect
            .poll(async () => (await painted(page, 'point')).icon)
            .toBe('cafe')

        const cards = page.locator('[data-classification-id]')
        await expect(cards).toHaveCount(3)
        const titles = async () => {
            const all = await cards.allInnerTexts()
            return all.map((t) => /· (.+)/.exec(t)[1])
        }
        expect(await titles()).toEqual(['icon', 'radius', 'fill colour'])

        await page.getByRole('button', { name: /Reorder icon/ }).focus()
        await page.keyboard.press('ArrowDown')
        await expect.poll(titles).toEqual(['radius', 'icon', 'fill colour'])

        const grip = await page
            .getByRole('button', { name: /Reorder fill colour/ })
            .boundingBox()
        const top = await cards.first().boundingBox()
        await page.mouse.move(grip.x + 5, grip.y + 5)
        await page.mouse.down()
        await page.mouse.move(grip.x + 5, top.y + 2, { steps: 15 })
        await page.mouse.up()
        await expect.poll(titles).toEqual(['fill colour', 'radius', 'icon'])
        await page.reload()
        await expect.poll(titles).toEqual(['fill colour', 'radius', 'icon'])
    })

    test('the toolbar says which property sets a style, and opens its rule', async ({
        page,
    }) => {
        await placePoint(page, at)
        await settle(page, 'point')
        await openWithRules(page, [rule('point', 'borderWidth', 3)])
        const { id } = (await recordsByType(page)).point
        await page.evaluate((id) => {
            window.dispatchEvent(
                new CustomEvent('selectComponent', { detail: { id } })
            )
        }, id)
        const notes = page.locator('#floating-toolbar [data-rule-note]')
        await expect(notes).toHaveText(['Set by Kind'])
        await notes.getByRole('button').click()
        const wizard = page.getByTestId('rule-wizard')
        await expect(wizard.getByText('Edit rule')).toBeVisible()
        await expect(wizard.getByLabel('Style for yes')).toHaveValue('3')
    })
})

test('on a shared map a new order saves only positions, and a failed save puts it back', async ({
    page,
}) => {
    const baseId = '11111111-1111-1111-1111-111111111111'
    const saves = []
    let failing = false
    const property = {
        id: 'prop-kind',
        baseId,
        name: 'Kind',
        type: 'text',
        position: 0,
        createdBy: null,
    }
    await mockAuth(page)
    await page.route('**/v1/graphql', async (route) => {
        const body = JSON.parse(route.request().postData() || '{}')
        let reply = { data: GQL_MOCK_RESPONSES[body.operationName] ?? {} }
        if (body.operationName === 'getComponentsForBase') {
            reply.data = {
                base: baseRow({
                    id: baseId,
                    anchor: { lngLat: [72.57, 23.02], zoom: 16 },
                }),
                components: [],
                legendPresets: [],
                metaProperties: [property],
                classifications: ['radius', 'icon'].map((key, position) =>
                    rule('point', key, key === 'icon' ? 'cafe' : 12, {
                        baseId,
                        position,
                    })
                ),
            }
        }
        if (body.operationName === 'reorderClassifications') {
            saves.push(body.variables.updates)
            reply = failing
                ? { errors: [{ message: 'nope' }] }
                : {
                      data: {
                          update_legends_classification_many: [
                              { affected_rows: 1 },
                          ],
                      },
                  }
        }
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(reply),
        })
    })
    await page.addInitScript(() =>
        localStorage.setItem('userId', 'test-user-id')
    )
    await page.goto(`/map/${baseId}`)
    const cards = page.locator('[data-classification-id]')
    const first = () => cards.first().getAttribute('data-classification-id')
    await expect(cards).toHaveCount(2)

    await page.getByRole('button', { name: /Reorder icon/ }).focus()
    await page.keyboard.press('ArrowUp')
    await expect.poll(() => saves.length).toBe(1)
    expect(saves[0]).toEqual([
        {
            where: { id: { _eq: 'rule-point-icon' } },
            _set: { position: 0 },
        },
        {
            where: { id: { _eq: 'rule-point-radius' } },
            _set: { position: 1 },
        },
    ])
    expect(await first()).toBe('rule-point-icon')

    failing = true
    await page.getByRole('button', { name: /Reorder icon/ }).focus()
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => saves.length).toBe(2)
    await expect.poll(first).toBe('rule-point-icon')
})
