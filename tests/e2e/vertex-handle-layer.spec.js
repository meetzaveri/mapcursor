import { test, expect } from './helpers/test.js'
import {
    clickPointerTool,
    getCanvasBox,
    setupLocalBase,
    triggerUndoKeyboard,
} from './helpers/index.js'

const DOT_PX = 11

// A wavy ring with far more vertices than fit on screen as separate dots, and
// a square drawn over its right-hand side.
const wavyRing = (lng, lat, radius, count) => {
    const points = Array.from({ length: count }, (_, i) => {
        const angle = (2 * Math.PI * i) / count
        const r = radius * (1 + 0.1 * Math.sin(angle * 25))
        return [lng + r * Math.cos(angle), lat + r * Math.sin(angle)]
    })
    return [...points, points[0]]
}

const feature = (name, ring) => ({
    type: 'Feature',
    properties: { name },
    geometry: { type: 'Polygon', coordinates: [ring] },
})

const SHAPES = {
    type: 'FeatureCollection',
    features: [
        feature('ring', wavyRing(72.5, 23, 0.05, 900)),
        feature('cover', [
            [72.52, 22.97],
            [72.58, 22.97],
            [72.58, 23.03],
            [72.52, 23.03],
            [72.52, 22.97],
        ]),
    ],
}

const dots = (page) => page.locator('.is-vertex-handle')

const dotCentres = (page) =>
    dots(page).evaluateAll((els) =>
        els.map((el) => {
            const r = el.getBoundingClientRect()
            return {
                index: Number(el.dataset.vertexIndex),
                x: r.x + r.width / 2,
                y: r.y + r.height / 2,
            }
        })
    )

const vertexOnScreen = (page, index) =>
    page.evaluate((index) => {
        const group = window.__mcTwo.scene.children.find(
            (c) => c.elementData?.componentType === 'area'
        )
        const path = group.children[0]
        const v = path.vertices[index]
        const ctm = document.getElementById(path.id).getScreenCTM()
        const p = new DOMPoint(v.x, v.y).matrixTransform(ctm)
        return { x: p.x, y: p.y }
    }, index)

async function selectRing(page) {
    await setupLocalBase(page)
    const dataTransfer = await page.evaluateHandle((content) => {
        const dt = new DataTransfer()
        dt.items.add(new File([content], 'shapes.geojson'))
        return dt
    }, JSON.stringify(SHAPES))
    const root = page.locator('#main-two-root')
    await root.dispatchEvent('dragover', { dataTransfer })
    await root.dispatchEvent('drop', { dataTransfer })
    await page.getByText('Add to map').click()
    await page.waitForFunction(
        () =>
            Array.from(window.__mcTwo.scene.children).filter(
                (c) => c.elementData?.componentType === 'area'
            ).length === 2
    )
    // The import dialog covers the map while it animates out.
    const shapeUnderVertex = async () => {
        const { x, y } = await vertexOnScreen(page, 450)
        return page.evaluate(
            ([x, y]) =>
                !!document
                    .elementFromPoint(x, y)
                    ?.closest('g[data-component-id]'),
            [x, y]
        )
    }
    await expect.poll(shapeUnderVertex).toBe(true)
    const left = await vertexOnScreen(page, 450)
    await page.mouse.click(left.x, left.y)
    await expect(dots(page).first()).toBeAttached()
    await page.waitForTimeout(200)
}

const closestPair = (points) => {
    let min = Infinity
    points.forEach((a, i) =>
        points.slice(i + 1).forEach((b) => {
            min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y))
        })
    )
    return min
}

async function wheel(page, x, y, delta, ticks) {
    await page.mouse.move(x, y)
    for (let i = 0; i < ticks; i++) {
        await page.mouse.wheel(0, delta)
        await page.waitForTimeout(16)
    }
    await page.waitForTimeout(400)
}

test('dots never overlap, and zooming in reveals more of them', async ({
    page,
}) => {
    await selectRing(page)
    const before = await dotCentres(page)
    expect(before.length).toBeGreaterThan(20)
    expect(before.length).toBeLessThan(400)
    expect(closestPair(before)).toBeGreaterThanOrEqual(DOT_PX)

    const target = await vertexOnScreen(page, 450)
    await wheel(page, target.x, target.y, -120, 16)
    const after = await dotCentres(page)
    expect(closestPair(after)).toBeGreaterThanOrEqual(DOT_PX)
    expect(after.length).toBeLessThan(400)
    const indexGap = (points) => {
        const i = points.map((p) => p.index).sort((a, b) => a - b)
        return Math.min(...i.slice(1).map((v, k) => v - i[k]))
    }
    expect(indexGap(after)).toBeLessThan(indexGap(before))
    for (const dot of after.slice(0, 5)) {
        const v = await vertexOnScreen(page, dot.index)
        expect(Math.hypot(v.x - dot.x, v.y - dot.y)).toBeLessThan(1.5)
    }
})

test('a shape stacked above does not cover the dots', async ({ page }) => {
    await selectRing(page)
    const { width, height } = page.viewportSize()
    const covered = await page.evaluate(
        ({ width, height }) => {
            const cover = Array.from(window.__mcTwo.scene.children).filter(
                (c) => c.elementData?.componentType === 'area'
            )[1]
            const box = document
                .getElementById(cover.children[0].id)
                .getBoundingClientRect()
            return [...document.querySelectorAll('.is-vertex-handle')]
                .map((el) => {
                    const r = el.getBoundingClientRect()
                    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
                })
                .filter(
                    (p) =>
                        p.x > box.left &&
                        p.x < box.right &&
                        p.y > Math.max(box.top, 160) &&
                        p.y < Math.min(box.bottom, height - 160) &&
                        p.x < width - 420
                )
                .map((p) =>
                    document
                        .elementFromPoint(p.x, p.y)
                        ?.classList.contains('is-vertex-handle')
                )
        },
        { width, height }
    )
    expect(covered.length).toBeGreaterThan(0)
    expect(covered.every(Boolean)).toBe(true)
})

test('dots follow the shape during a move, and a pan brings in new ones', async ({
    page,
}) => {
    await selectRing(page)
    const [probe] = await dotCentres(page)
    const inside = await vertexOnScreen(page, 450)
    const grab = { x: inside.x + 60, y: inside.y }
    await page.mouse.move(grab.x, grab.y)
    await page.mouse.down()
    await page.mouse.move(grab.x + 50, grab.y + 30, { steps: 6 })
    const during = (await dotCentres(page)).find((d) => d.index === probe.index)
    expect(Math.abs(during.x - probe.x - 50)).toBeLessThan(2)
    expect(Math.abs(during.y - probe.y - 30)).toBeLessThan(2)
    await page.mouse.up()
    await page.waitForTimeout(300)
    const v = await vertexOnScreen(page, probe.index)
    const settled = (await dotCentres(page)).find(
        (d) => d.index === probe.index
    )
    expect(Math.hypot(v.x - settled.x, v.y - settled.y)).toBeLessThan(1.5)

    const target = await vertexOnScreen(page, 450)
    await wheel(page, target.x, target.y, -120, 20)
    const before = new Set((await dotCentres(page)).map((d) => d.index))
    await page.evaluate(() => {
        const zui = window.__mcZui.zui ?? window.__mcZui
        zui.translateSurface(0, window.innerHeight * 1.5)
        window.dispatchEvent(new Event('cameraChanged'))
    })
    await expect
        .poll(async () =>
            (await dotCentres(page)).some((d) => !before.has(d.index))
        )
        .toBe(true)
})

test('double-clicking a dot adds no text, and deleting the shape removes its dots', async ({
    page,
}) => {
    await selectRing(page)
    const box = await getCanvasBox(page)
    const dot = (await dotCentres(page)).find(
        (d) => d.x > box.x + 300 && d.y > 200 && d.y < box.height - 200
    )
    await page.mouse.dblclick(dot.x, dot.y)
    await page.waitForTimeout(300)
    await expect(page.locator('.temp-input-area')).toHaveCount(0)
    await expect(dots(page).first()).toBeAttached()

    await clickPointerTool(page)
    await page.keyboard.press('Delete')
    await expect(dots(page)).toHaveCount(0)
    await expect(page.locator('[data-vertex-owner]')).toHaveCount(0)
    await triggerUndoKeyboard(page)
    await page.waitForTimeout(400)
    await expect(page.locator('g.dragger-picker')).toHaveCount(2)
})
