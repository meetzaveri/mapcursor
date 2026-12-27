import { test, expect } from './helpers/test.js'
import {
    GQL_MOCK_RESPONSES,
    mockAuth,
    pointAt,
} from './helpers/index.js'

const SHARED_PATH = '/map/99999999-9999-9999-9999-999999999999'
const LOCAL_BASE = 'share-modal-base'

const POINT = {
    id: 'local-point',
    componentType: 'point',
    ...pointAt(500, 300, { content: 'Cafe' }),
    width: 10,
    height: 10,
    fill: '#e5484d',
    stroke: '#e5484d',
    linewidth: 2,
    opacity: 1,
    position: 1,
}

async function openLocalCanvas(page, { failShare = false } = {}) {
    await mockAuth(page)
    await page.route('**/v1/graphql', async (route) => {
        const { operationName } = JSON.parse(route.request().postData() || '{}')
        const body =
            failShare && operationName === 'setPublicAccess'
                ? { errors: [{ message: 'nope' }] }
                : { data: GQL_MOCK_RESPONSES[operationName] ?? {} }
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(body),
        })
    })
    await page.addInitScript(
        ({ base, point }) => {
            if (sessionStorage.getItem('seeded')) return
            sessionStorage.setItem('seeded', '1')
            localStorage.setItem('mapcursor_welcome_dismissed', '1')
            localStorage.setItem('mapcursor_local_base_id', base)
            localStorage.setItem(
                `mapcursor_map_anchor_${base}`,
                JSON.stringify({
                    mapAnchor: { lngLat: [72.5714, 23.0225], zoom: 16 },
                    savedAt: Date.now(),
                })
            )
            localStorage.setItem(
                'mapcursor_local_draft',
                JSON.stringify({
                    baseId: base,
                    timestamp: Date.now(),
                    components: { [point.id]: { ...point, baseId: base } },
                })
            )
        },
        { base: LOCAL_BASE, point: POINT }
    )
    await page.goto('/')
    await page.waitForSelector('[data-component-id="local-point"]')
    await page.click('#mc-share-button')
}

const confirm = (page) =>
    page.getByRole('button', { name: 'Yes, share' }).click()

test('shows no link until the share is confirmed', async ({ page }) => {
    await openLocalCanvas(page)
    await expect(page.getByText('Share this canvas')).toBeVisible()
    await expect(page.getByText(/Your link will be/)).toHaveCount(0)
    await expect(page.getByText(/\/map\//)).toHaveCount(0)
})

test('copies the full link, counts down, then opens the map in a new tab', async ({
    page,
    context,
}) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openLocalCanvas(page)
    await confirm(page)

    const url = new URL(SHARED_PATH, page.url()).href
    await expect(page.getByText(url)).toBeVisible()
    await expect(page.getByText('Share this canvas')).toHaveCount(0)
    await expect(page.getByText('Link copied to your clipboard.')).toBeVisible()
    await expect(page.getByRole('status')).toHaveText(/in 3s/)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)

    const tab = await context.waitForEvent('page', { timeout: 9_000 })
    await tab.waitForURL(url)
    await expect(page.getByText('Your canvas is shared')).toHaveCount(0)
})

test('"Stay here" cancels the countdown', async ({ page, context }) => {
    await openLocalCanvas(page)
    await confirm(page)
    await expect(page.getByRole('status')).toHaveText(/in [1-2]s/)
    await page.getByRole('button', { name: 'Stay here' }).click()
    await page.waitForTimeout(3000)
    expect(context.pages()).toHaveLength(1)
})

test('a failed share stays on the first step', async ({ page }) => {
    await openLocalCanvas(page, { failShare: true })
    await confirm(page)
    await expect(page.getByRole('alert')).toContainText('Could not share')
    await expect(page.getByText('Your canvas is shared')).toHaveCount(0)
})

test('offers a button when the browser blocks the new tab', async ({
    page,
    context,
}) => {
    // Playwright's browser never blocks popups, so stand in for one that does.
    await page.addInitScript(() => {
        window.open = () => null
    })
    await openLocalCanvas(page)
    await confirm(page)
    await expect(page.getByRole('status')).toContainText('blocked', {
        timeout: 9_000,
    })
    const opened = context.waitForEvent('page')
    await page.getByRole('link', { name: 'Open now' }).click()
    await (await opened).waitForURL(`**${SHARED_PATH}`)
})
