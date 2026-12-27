import { test, expect } from './helpers/test.js'
import {
    setupLocalBase,
    getCanvasBox,
    drawArea,
    triggerUndoKeyboard,
    vertexCentres,
} from './helpers/index.js'

const handles = (page) => page.locator('.is-vertex-handle')
const outline = (page) => page.locator('.mc-selection-outline')

const centreOf = async (locator) => {
    const r = await locator.boundingBox()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}

const expectNear = (actual, expected) => {
    expect(Math.abs(actual.x - expected.x)).toBeLessThan(2)
    expect(Math.abs(actual.y - expected.y)).toBeLessThan(2)
}

test('vertex handles exist only while selected and follow edits', async ({
    page,
}) => {
    await setupLocalBase(page)
    const box = await getCanvasBox(page)
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const empty = { x: cx + 380, y: cy + 240 }
    await drawArea(page, [
        { x: cx - 150, y: cy - 100 },
        { x: cx + 150, y: cy - 100 },
        { x: cx + 100, y: cy + 120 },
    ])
    await page.mouse.click(empty.x, empty.y)
    await expect(handles(page)).toHaveCount(0)

    const [start] = await vertexCentres(page)
    await page.mouse.click(start.x, start.y)
    await expect(handles(page)).toHaveCount(3)
    expectNear(await centreOf(handles(page).first()), start)

    const before = await handles(page).first().boundingBox()
    await page.mouse.move(cx, cy)
    await page.mouse.wheel(0, -200)
    await page.waitForTimeout(400)
    const after = await handles(page).first().boundingBox()
    expect(Math.abs(after.width - before.width)).toBeLessThan(1)
    const outlineWidthPx = await outline(page).evaluate(
        (el) => Number(el.getAttribute('stroke-width')) * el.getScreenCTM().a
    )
    expect(outlineWidthPx).toBeCloseTo(2, 1)

    const [grab] = await vertexCentres(page)
    await page.mouse.move(grab.x, grab.y)
    await page.mouse.down()
    await page.mouse.move(grab.x + 40, grab.y + 50, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    const [dragged] = await vertexCentres(page)
    expectNear(dragged, { x: grab.x + 40, y: grab.y + 50 })
    const outlineStart = await outline(page).evaluate((el) => {
        const p = el.getPointAtLength(0).matrixTransform(el.getScreenCTM())
        return { x: p.x, y: p.y }
    })
    expectNear(outlineStart, dragged)
    expectNear(await centreOf(handles(page).first()), dragged)

    await page.mouse.click(empty.x, empty.y)
    await expect(handles(page)).toHaveCount(0)
    await expect(outline(page)).toHaveCount(0)
    await triggerUndoKeyboard(page)
    await page.waitForTimeout(300)
    const [reverted] = await vertexCentres(page)
    expectNear(reverted, grab)

    await page.mouse.click(reverted.x, reverted.y)
    await expect(handles(page)).toHaveCount(3)
    expectNear(await centreOf(handles(page).first()), reverted)
})
