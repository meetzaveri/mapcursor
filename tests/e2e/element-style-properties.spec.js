import { test, expect } from './helpers/test.js'
import {
    setupLocalBase,
    getCanvasBox,
    drawArea,
    drawShape,
    drawRoute,
    placePoint,
    clickPointerTool,
    getDraftComponents,
    triggerUndoKeyboard,
} from './helpers/index.js'

const recordOf = async (page, type) =>
    Object.values((await getDraftComponents(page)) ?? {}).find(
        (c) => c.componentType === type
    )

const select = async (page, type) => {
    await expect.poll(() => recordOf(page, type)).toBeTruthy()
    const { id } = await recordOf(page, type)
    await clickPointerTool(page)
    await page.evaluate((id) => {
        window.dispatchEvent(
            new CustomEvent('selectComponent', { detail: { id } })
        )
    }, id)
    await page.waitForSelector('#floating-toolbar')
}

const painted = (page, type) =>
    page.evaluate((type) => {
        const g = Array.from(window.__mcTwo.scene.children).find(
            (c) => c?.elementData?.componentType === type
        )
        const shape =
            type === 'point'
                ? g.children.find((c) => c.radius && c.linewidth > 0)
                : g.children[0]
        return {
            fill: String(shape.fill),
            stroke: String(shape.stroke),
            linewidth: shape.linewidth,
            radius: shape.radius,
            width: shape.width,
            icon:
                g._renderer.elem
                    .querySelector('[data-mc-icon]')
                    ?.getAttribute('data-mc-icon') ?? null,
        }
    }, type)

const field = (page, type, key) => async () =>
    (await recordOf(page, type))?.[key]

const slide = async (page, section, value) => {
    const range = page.locator(
        `#floating-toolbar [data-section="${section}"] input[type="range"]`
    )
    await range.fill(String(value))
    await range.press('ArrowRight')
}

test.describe('element style properties', () => {
    let at
    test.beforeEach(async ({ page }) => {
        await setupLocalBase(page)
        const box = await getCanvasBox(page)
        at = { x: box.x + box.width * 0.55, y: box.y + box.height * 0.5 }
    })

    test('a point: radius, icon search, border, undo', async ({ page }) => {
        await placePoint(page, at)
        await select(page, 'point')

        await slide(page, 'pointRadius', 19)
        await expect.poll(field(page, 'point', 'pointRadius')).toBe(20)
        expect((await painted(page, 'point')).radius).toBe(20)

        await expect(
            page.locator('#floating-toolbar [data-section="fill"]')
        ).toContainText('#FF5630')

        const icon = page.locator('#floating-toolbar [data-section="icon"]')
        await icon.getByRole('button', { name: /Choose icon/ }).click()
        await icon.getByRole('searchbox').fill('caf')
        await icon.getByRole('button', { name: 'Cafe', exact: true }).click()
        await expect.poll(field(page, 'point', 'icon')).toBe('cafe')
        await expect
            .poll(async () => (await painted(page, 'point')).icon)
            .toBe('cafe')
        await expect(
            page.locator('#floating-toolbar [data-section="iconSize"]')
        ).toContainText('28 px')

        await page.locator('#border-width-section button[title="6px"]').click()
        await expect.poll(field(page, 'point', 'borderWidth')).toBe(6)
        expect((await painted(page, 'point')).linewidth).toBe(6)

        await triggerUndoKeyboard(page)
        await expect.poll(field(page, 'point', 'borderWidth')).toBe(null)
        await expect
            .poll(async () => (await painted(page, 'point')).linewidth)
            .toBe(2)
        await triggerUndoKeyboard(page)
        await expect
            .poll(async () => (await painted(page, 'point')).icon)
            .toBe(null)
    })

    test('an icon survives a reload', async ({ page }) => {
        await placePoint(page, at)
        await select(page, 'point')
        const icon = page.locator('#floating-toolbar [data-section="icon"]')
        await icon.getByRole('button', { name: /Choose icon/ }).click()
        await icon.getByRole('button', { name: 'Airport', exact: true }).click()
        await expect.poll(field(page, 'point', 'icon')).toBe('airport')
        await page.reload()
        await expect(page.locator('[data-mc-icon="airport"]')).toHaveCount(1)
    })

    test('an area’s fill is its own colour, and its outline fades alone', async ({
        page,
    }) => {
        await drawArea(page, [
            { x: at.x - 80, y: at.y - 60 },
            { x: at.x + 80, y: at.y - 60 },
            { x: at.x, y: at.y + 60 },
        ])
        await select(page, 'area')
        const before = await painted(page, 'area')

        const fill = page.locator(
            '#floating-toolbar [data-section="fillColor"]'
        )
        await fill.getByRole('button').first().click()
        const hex = fill.locator('input').first()
        await hex.click()
        await hex.fill('00AA44')
        await hex.press('Enter')
        await expect.poll(field(page, 'area', 'fillColor')).toBe('#00AA44')
        const after = await painted(page, 'area')
        expect(after.fill).toBe('rgba(0,170,68,0.5)')
        expect(after.stroke).toBe(before.stroke)

        await page.locator('#stroke-opacity-handle').focus()
        await page.keyboard.press('ArrowLeft')
        await expect
            .poll(async () => (await painted(page, 'area')).stroke)
            .toMatch(/^rgba\(.*,0\.9\)$/)
        expect((await painted(page, 'area')).fill).toBe(after.fill)
    })

    test('a route has stroke opacity', async ({ page }) => {
        await drawRoute(page, [
            { x: at.x - 80, y: at.y },
            { x: at.x + 80, y: at.y + 30 },
        ])
        await select(page, 'route')
        await expect(page.locator('#stroke-opacity-main')).toHaveCount(1)
        await expect(page.locator('[data-section="icon"]')).toHaveCount(0)
    })

    test('a radius map: radius in metres, and a border that holds its screen width', async ({
        page,
    }) => {
        await drawShape(page, 'circle', {
            startX: at.x - 60,
            startY: at.y - 60,
            endX: at.x + 60,
            endY: at.y + 60,
        })
        await select(page, 'circle')
        const width = (await painted(page, 'circle')).width
        const input = page
            .locator('#floating-toolbar [data-section="circleRadius"]')
            .getByRole('textbox')
        const meters = Number(await input.inputValue())
        await input.fill(String(meters * 2))
        await input.press('Enter')
        await expect
            .poll(async () => (await painted(page, 'circle')).width / width)
            .toBeCloseTo(2, 1)

        await page.locator('#border-width-section button[title="4px"]').click()
        await expect.poll(field(page, 'circle', 'borderWidth')).toBe(4)
        const near = (await painted(page, 'circle')).linewidth
        await page.evaluate(() =>
            window.dispatchEvent(
                new CustomEvent('zoomChanged', { detail: { scale: 0.25 } })
            )
        )
        await expect
            .poll(async () => (await painted(page, 'circle')).linewidth)
            .toBeGreaterThan(near)
    })

    test('a group: a border reaches only the members that have one, and undoes', async ({
        page,
    }) => {
        await placePoint(page, { x: at.x - 90, y: at.y - 60 })
        await drawRoute(page, [
            { x: at.x - 80, y: at.y + 20 },
            { x: at.x + 60, y: at.y + 40 },
        ])
        await clickPointerTool(page)
        await page.keyboard.down('Shift')
        await page.mouse.move(at.x - 150, at.y - 120)
        await page.mouse.down()
        await page.mouse.move(at.x + 120, at.y + 100, { steps: 8 })
        await page.mouse.up()
        await page.keyboard.up('Shift')

        await page.locator('#border-width-section button[title="6px"]').click()
        await expect.poll(field(page, 'point', 'borderWidth')).toBe(6)
        expect((await recordOf(page, 'route')).borderWidth ?? null).toBe(null)

        await triggerUndoKeyboard(page)
        await expect.poll(field(page, 'point', 'borderWidth')).toBe(null)
    })

    test('mobile: radius and icon under Fill, border under Stroke', async ({
        page,
    }) => {
        await placePoint(page, { x: 200, y: 350 })
        await select(page, 'point')
        await page.setViewportSize({ width: 390, height: 780 })
        const panel = page.locator('#floating-toolbar')
        await expect(panel).toHaveCount(0)
        await page.mouse.click(360, 744)
        await expect(
            panel.locator('[data-section="pointRadius"]')
        ).toBeVisible()
        await expect(panel.locator('[data-section="icon"]')).toBeVisible()
        await panel.getByRole('button', { name: 'Stroke', exact: true }).click()
        await expect(panel.locator('#border-width-section')).toBeVisible()
    })
})
