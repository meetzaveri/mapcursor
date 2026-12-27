import { readFileSync } from 'node:fs'
import { test, expect } from './helpers/test.js'
import { mockAuth, setupLocalBase } from './helpers/index.js'

const GUIDES = [
    ['properties', 'Add data to your map'],
    ['categorize-by-data', 'Categorize by data'],
    ['legend-presets', 'Legend presets'],
    ['style-reference', 'Style reference'],
]

test('every guide is listed, reads in order, and is in the sitemap', async ({
    page,
}) => {
    await mockAuth(page)
    await page.goto('/docs')
    const listed = page.getByRole('main').getByRole('link')
    await expect(listed).toHaveCount(GUIDES.length)
    await listed.first().click()

    const sitemap = readFileSync('public/sitemap.xml', 'utf8')
    for (const [i, [slug, title]] of GUIDES.entries()) {
        await expect(page).toHaveURL(new RegExp(`/docs/${slug}$`))
        await expect(
            page.getByRole('heading', { level: 1, name: title })
        ).toBeVisible()
        await expect(
            page.getByRole('article').locator('p').first()
        ).toBeVisible()
        await expect(page).toHaveTitle(`${title} | Mapcursor docs`)
        expect(sitemap).toContain(`https://mapcursor.com/docs/${slug}<`)
        if (GUIDES[i + 1]) {
            await page.getByRole('link', { name: /^Next: / }).click()
        }
    }
    await page.goto('/docs/no-such-guide')
    await expect(page).toHaveURL(/\/docs$/)
})

test('the map loads no docs code until a guide is opened', async ({ page }) => {
    const docsText = 'Any other key'
    const scripts = []
    page.on('response', async (r) => {
        if (!/\.js($|\?)/.test(r.url())) return
        scripts.push(await r.text().catch(() => ''))
    })
    await setupLocalBase(page)
    await page.waitForLoadState('networkidle').catch(() => {})
    expect(scripts.length).toBeGreaterThan(0)
    expect(scripts.filter((s) => s.includes(docsText))).toEqual([])

    await page
        .locator('#mc-legend-panel')
        .getByRole('link', { name: 'Learn more' })
        .first()
        .click()
    await expect(page).toHaveURL(/\/docs\/categorize-by-data$/)
    await page
        .getByRole('navigation', { name: 'Docs' })
        .getByRole('link', { name: 'Style reference' })
        .click()
    await expect
        .poll(() => scripts.some((s) => s.includes(docsText)))
        .toBe(true)
})
