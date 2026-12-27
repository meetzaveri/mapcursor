import { test, expect } from './helpers/test.js'
import {
    baseRow,
    GQL_MOCK_RESPONSES,
    mockAuth,
    pointAt,
    polygonOver,
    readCamera,
} from './helpers/index.js'

const BASE_ID = '11111111-1111-1111-1111-111111111111'
const POINT_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const AREA_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const PROPERTY_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
const ANCHOR = { lngLat: [-1.5722, 53.7778], zoom: 16 }

const READS = new Set([
    'getComponentsForBase',
    'getComponentTypes',
    'getBaseComponentCount',
    'getMetaValuesForObject',
    'getMetaValuesForObjects',
    'getMetaValuesForBase',
    'getMetaValuesForProperties',
    'updateUserRevisitCount',
])

const shape = (id, componentType, geometry, extra = {}) => ({
    id,
    componentType,
    children: null,
    ...geometry,
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
    fill: '#e5484d',
    width: 10,
    height: 10,
    stroke: '#e5484d',
    linewidth: 2,
    strokeType: null,
    textColor: '#3A342C',
    opacity: 1,
    position: 1,
    ...extra,
})

const COMPONENTS = [
    shape(POINT_ID, 'point', pointAt(500, 300, { content: 'Old Peacock' })),
    shape(
        AREA_ID,
        'area',
        polygonOver([
            { x: 640, y: 380 },
            { x: 800, y: 380 },
            { x: 800, y: 500 },
            { x: 640, y: 500 },
        ])
    ),
]

async function openBase(page, base) {
    const requests = []
    await mockAuth(page)
    await page.route('**/v1/graphql', async (route) => {
        const body = JSON.parse(route.request().postData() || '{}')
        requests.push(body)
        const replies = {
            ...GQL_MOCK_RESPONSES,
            getComponentsForBase: {
                base,
                components: base ? COMPONENTS : [],
                legendPresets: [],
                classifications: [],
                metaProperties: base
                    ? [
                          {
                              __typename: 'meta_property',
                              id: PROPERTY_ID,
                              baseId: BASE_ID,
                              name: 'Opening hours',
                              type: 'text',
                              position: 0,
                              createdBy: null,
                          },
                      ]
                    : [],
            },
            getMetaValuesForObject: {
                metaValues: [
                    {
                        __typename: 'meta_propertyValue',
                        id: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
                        baseId: BASE_ID,
                        propertyId: PROPERTY_ID,
                        objectId: body.variables?.objectId,
                        objectType: 'point',
                        value: '9 to 5',
                        createdBy: null,
                    },
                ],
            },
        }
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: replies[body.operationName] ?? {} }),
        })
    })
    await page.addInitScript(() => {
        localStorage.setItem('userId', 'test-user-id')
        localStorage.setItem('mapcursor_welcome_dismissed', '1')
    })
    await page.goto(`/map/${BASE_ID}`)
    await page.waitForSelector('#main-two-root svg')
    if (base) await page.waitForSelector(`[data-component-id="${AREA_ID}"]`)
    return requests
}

const writesIn = (requests) =>
    requests.map((r) => r.operationName).filter((name) => !READS.has(name))

const centreOf = async (page, id) => {
    const box = await page
        .locator(`[data-component-id="${id}"]`)
        .first()
        .boundingBox()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test.describe('a viewer', () => {
    const viewOnly = () =>
        baseRow({ id: BASE_ID, anchor: ANCHOR, publicRole: 'viewer' })

    test('gets the map without any editing tools', async ({ page }) => {
        await openBase(page, viewOnly())
        await expect(page.locator('#mc-view-only')).toHaveText('View only')
        await expect(page.locator('#mc-shapes-toolbar')).toHaveCount(0)

        await page.click('[title="Menu"]')
        await expect(page.getByText('Export data')).toBeVisible()
        await expect(page.getByText('Import data')).toBeHidden()
        await expect(page.getByText('Edit as GeoJSON')).toHaveCount(0)
        await expect(page.getByText('Clear canvas')).toHaveCount(0)
    })

    test('can read an object’s properties but not change them', async ({
        page,
    }) => {
        await openBase(page, viewOnly())
        const { x, y } = await centreOf(page, POINT_ID)
        await page.mouse.click(x, y)

        const panel = page.locator('#mc-meta-panel')
        await expect(page.getByText('9 to 5')).toBeVisible()
        await expect(page.getByText('+ Add property')).toHaveCount(0)
        await expect(
            page.getByRole('button', { name: 'Edit value' })
        ).toHaveCount(0)
        await page.getByText('9 to 5').click()
        await expect(panel.locator('input, textarea')).toHaveCount(0)

        await page.mouse.click(300, 600)
        await expect(page.getByText('9 to 5')).toHaveCount(0)
    })

    test('pans when dragging an object, and never sends a write', async ({
        page,
    }) => {
        const requests = await openBase(page, viewOnly())
        const geometry = () =>
            page.evaluate(
                (id) => {
                    const g = window.__mcTwo.scene.children.find(
                        (c) => c?.elementData?.id === id
                    )
                    return { x: g.translation.x, y: g.translation.y }
                },
                AREA_ID
            )
        const before = await geometry()
        const camera = await page.evaluate(readCamera)
        const { x, y } = await centreOf(page, AREA_ID)

        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + 90, y + 60, { steps: 6 })
        await page.mouse.up()

        const moved = await page.evaluate(readCamera)
        expect(moved.tx - camera.tx).toBeCloseTo(90, 0)
        expect(moved.ty - camera.ty).toBeCloseTo(60, 0)
        expect(await geometry()).toEqual(before)

        await page.mouse.click(x + 90, y + 60)
        await expect(page.locator('.mc-selection-outline')).toHaveCount(1)
        await page.mouse.dblclick(x + 90, y + 60)
        await page.keyboard.press('Delete')
        await page.keyboard.press('ControlOrMeta+c')
        await page.keyboard.press('ControlOrMeta+v')
        await page.keyboard.press(']')
        await page.keyboard.press('t')
        await page.mouse.click(300, 600)
        await page.mouse.dblclick(300, 600)
        await page.keyboard.press('ControlOrMeta+z')
        await page.waitForTimeout(500)

        await expect(
            page.locator(`[data-component-id="${AREA_ID}"]`).first()
        ).toBeAttached()
        await expect(page.locator('.temp-input-area')).toHaveCount(0)
        expect(writesIn(requests)).toEqual([])
    })

    test('can copy the link but not change who has access', async ({
        page,
    }) => {
        const requests = await openBase(page, viewOnly())
        await page.click('#mc-share-button')
        await expect(page.getByText(new RegExp(`/map/${BASE_ID}`))).toBeVisible()
        await expect(page.getByRole('radio')).toHaveCount(0)
        expect(writesIn(requests)).toEqual([])
    })
})

test('a private or missing map says so instead of opening an empty canvas', async ({
    page,
}) => {
    await openBase(page, null)
    await expect(page.locator('#mc-view-only')).toHaveText(
        "This map is private or doesn't exist"
    )
    await expect(page.locator('#mc-shapes-toolbar')).toHaveCount(0)
})

test('everyone can edit when the owner allows it', async ({ page }) => {
    const requests = await openBase(
        page,
        baseRow({ id: BASE_ID, anchor: ANCHOR, publicRole: 'editor' })
    )
    await expect(page.locator('#mc-shapes-toolbar')).toHaveCount(1)
    await expect(page.locator('#mc-view-only')).toHaveCount(0)

    const { x, y } = await centreOf(page, AREA_ID)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 60, y + 40, { steps: 6 })
    await page.mouse.up()
    await expect
        .poll(() => writesIn(requests))
        .toContain('updateComponentInfo')
})

test('the owner can switch a view-only map to editable, then stop sharing', async ({
    page,
}) => {
    const requests = await openBase(
        page,
        baseRow({
            id: BASE_ID,
            anchor: ANCHOR,
            createdBy: 'test-user-id',
            publicRole: 'viewer',
        })
    )
    await expect(page.locator('#mc-shapes-toolbar')).toHaveCount(1)

    await page.click('#mc-share-button')
    await expect(page.getByLabel('Everyone can view')).toBeChecked()
    await page.getByLabel('Everyone can edit').check()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect
        .poll(
            () =>
                requests.find((r) => r.operationName === 'sharePersistedBase')
                    ?.variables.role
        )
        .toBe('editor')

    await expect(page.getByText('Your canvas is shared')).toBeVisible()
    await expect(page.getByText(/in a new tab/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByText('Your canvas is shared')).toHaveCount(0)

    await page.click('#mc-share-button')
    await expect(page.getByLabel('Everyone can edit')).toBeChecked()
    await page.getByRole('button', { name: 'Stop sharing' }).click()
    await expect(page.getByText('Sharing is off')).toBeVisible()
    expect(writesIn(requests)).toContain('stopSharingBase')
})
