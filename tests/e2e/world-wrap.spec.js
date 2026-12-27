import { test, expect } from './helpers/test.js'
import {
    clickToolbarButton,
    drawArea,
    placePoint,
    readCamera,
    setupLocalBase,
} from './helpers/index.js'

const WORLD = 512 * 2 ** 16 // surface units, at setupLocalBase's anchor zoom
const Z4 = 2 ** -12
const CENTRE = { x: 640, y: 360 }

const setCamera = (page, x, y, scale) =>
    page.evaluate(
        ([sx, sy, s]) => {
            const two = window.__mcTwo
            const zui = window.__mcZui
            zui.reset()
            zui.zoomSet(s, 0, 0)
            zui.translateSurface(two.width / 2 - sx * s, two.height / 2 - sy * s)
            two.update()
        },
        [x, y, scale]
    )

const centreX = async (page) => {
    const { scale, tx } = await page.evaluate(readCamera)
    return (CENTRE.x - tx) / scale
}

async function drag(page, dx, from = { x: 640, y: 600 }) {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + dx, from.y, { steps: 10 })
    await page.mouse.up()
}

const inkOnScreen = (page) =>
    page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-component-id]')).some(
            (el) => {
                const r = el.getBoundingClientRect()
                return r.right > 0 && r.left < innerWidth && r.width > 0
            }
        )
    )

async function baseWithArea(page) {
    await page.setViewportSize({ width: 1280, height: 720 })
    await setupLocalBase(page)
    await drawArea(page, [
        { x: 560, y: 300 },
        { x: 720, y: 300 },
        { x: 720, y: 420 },
    ])
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-component-id]')).toHaveCount(1)
}

for (const [name, step] of [
    ['west', 800],
    ['east', -800],
]) {
    test(`dragging once around the world, ${name}, comes back to the drawing`, async ({
        page,
    }) => {
        await baseWithArea(page)
        const start = await centreX(page)
        await setCamera(page, start, 0, Z4)

        // A world is 8192px wide at z4.
        const from = { x: step > 0 ? 200 : 1080, y: 600 }
        for (let i = 0; i < 5; i++) await drag(page, step, from)
        await expect.poll(() => inkOnScreen(page)).toBe(false)
        for (let i = 0; i < 5; i++) await drag(page, step, from)
        await drag(page, Math.sign(step) * 192, from)

        await expect.poll(() => inkOnScreen(page)).toBe(true)
        expect(Math.abs((await centreX(page)) - start) * Z4).toBeLessThan(3)
    })
}

test('the zoom button also finds the drawing, without moving the map', async ({
    page,
}) => {
    await baseWithArea(page)
    const start = await centreX(page)
    await setCamera(page, start - 2 * WORLD, 0, Z4)
    await page.click('[title="Zoom in"]')
    await expect.poll(() => inkOnScreen(page)).toBe(true)
    expect(Math.abs((await centreX(page)) - start) * Z4).toBeLessThan(3)
})

test('ink on screen never moves, even past half a world', async ({ page }) => {
    await baseWithArea(page)
    await setCamera(page, 0.7 * WORLD, 0, 1)
    await placePoint(page, { x: 640, y: 300 })
    await setCamera(page, 0.7 * WORLD, 0, 1)
    await drag(page, 60)
    expect((await centreX(page)) / WORLD).toBeCloseTo(0.7, 3)

    // Each drawing is found from its neighbouring copy.
    await setCamera(page, -0.3 * WORLD, 0, 1)
    await drag(page, 10)
    expect((await centreX(page)) / WORLD).toBeCloseTo(0.7, 3)
    await setCamera(page, WORLD, 0, 1)
    await drag(page, 10)
    expect((await centreX(page)) / WORLD).toBeCloseTo(0, 3)
})

test('a shape being drawn is not left behind', async ({ page }) => {
    await baseWithArea(page)
    await setCamera(page, 0.8 * WORLD, 0, 1)
    await clickToolbarButton(page, 'Area')
    await page.mouse.click(500, 250)
    await page.mouse.click(700, 250)
    await page.mouse.move(640, 360)
    await page.mouse.wheel(0, 100)
    await page.waitForTimeout(200)
    expect((await centreX(page)) / WORLD).toBeCloseTo(0.8, 3)
})

test('an empty base stays on the copy that holds its anchor', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await setupLocalBase(page)
    await setCamera(page, 3 * WORLD, 0, 1)
    await drag(page, 10)
    expect((await centreX(page)) / WORLD).toBeCloseTo(0, 3)
})

test('a place found across the dateline is marked and added in view', async ({
    page,
}) => {
    await page.route('**/nominatim.openstreetmap.org/**', (route) =>
        route.fulfill({
            contentType: 'application/json',
            headers: { 'access-control-allow-origin': '*' },
            body: JSON.stringify([
                {
                    place_id: 1,
                    name: 'Honolulu',
                    display_name: 'Honolulu, Hawaii',
                    lat: '21.3',
                    lon: '-157.85',
                    type: 'city',
                },
            ]),
        })
    )
    await baseWithArea(page)
    await page.getByPlaceholder(/Search a place/).fill('Honolulu')
    await page.getByText('Honolulu').first().click()
    const add = page.getByRole('button', { name: '+ Add as point' })
    await expect(add).toBeInViewport({ timeout: 15_000 })
    await add.click()
    await expect(page.locator('[data-component-id]')).toHaveCount(2)
    await expect.poll(() => inkOnScreen(page)).toBe(true)
    // Honolulu is nearer going east from India, so it joins that side.
    expect((await centreX(page)) / WORLD).toBeCloseTo(0.36, 2)
})
