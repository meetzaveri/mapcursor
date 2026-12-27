import Two from 'two.js'
import { ICON_LAYER_FLAG, getIconLayer } from '../elementStyle'
import { SVG_NS } from '../svgExportShared'
import { ICON_VIEWBOX, loadIconPaths, loadedIconPaths } from './iconLibrary'
import { scheduleRender } from '../renderScheduler'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TwoLike = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

const ICON_NODE_ATTR = 'data-mc-icon'

export interface IconSpec {
    name: string
    size: number
    colour: string
}

const pendingLayers = new WeakMap<TwoLike, Set<ShapeLike>>()

function isInScene(two: TwoLike, layer: ShapeLike): boolean {
    let node = layer
    while (node) {
        if (node === two.scene) return true
        node = node.parent
    }
    return false
}

function drawIcon(layer: ShapeLike): boolean {
    const paths = loadedIconPaths()
    const host: Element | undefined = layer._renderer?.elem
    if (!paths || !host) return false
    const { name, size, colour } = layer[ICON_LAYER_FLAG] as IconSpec
    let node = host.querySelector(`[${ICON_NODE_ATTR}]`)
    const d = paths[name]
    if (!d) {
        node?.remove()
        return true
    }
    if (!node) {
        node = document.createElementNS(SVG_NS, 'path')
        host.appendChild(node)
    }
    const half = ICON_VIEWBOX / 2
    node.setAttribute(ICON_NODE_ATTR, name)
    node.setAttribute('d', d)
    node.setAttribute('fill', colour)
    node.setAttribute(
        'transform',
        `scale(${size / ICON_VIEWBOX}) translate(${-half} ${-half})`
    )
    return true
}

// Two.js creates a layer's DOM node only when the layer is first drawn, which
// for a culled or hidden element can be much later. Undrawn layers wait here.
function drawWhenRendered(two: TwoLike, layer: ShapeLike): void {
    if (drawIcon(layer)) return
    let pending = pendingLayers.get(two)
    if (!pending) {
        const queue = new Set<ShapeLike>()
        pending = queue
        pendingLayers.set(two, queue)
        two.bind?.('render', () => {
            queue.forEach((l) => {
                if (!isInScene(two, l) || drawIcon(l)) queue.delete(l)
            })
        })
    }
    pending.add(layer)
    if (!loadedIconPaths()) {
        loadIconPaths()
            .then(() => scheduleRender(two))
            .catch((e) => console.error('[icons] load failed', e))
    }
}

export function paintIconLayer(
    two: TwoLike,
    group: ShapeLike,
    spec: IconSpec | null
): void {
    let layer = getIconLayer(group)
    if (!spec) {
        if (layer) group.remove(layer)
        return
    }
    if (!layer) {
        layer = new (Two as ShapeLike).Group()
        layer[ICON_LAYER_FLAG] = spec
        group.add(layer)
    }
    layer[ICON_LAYER_FLAG] = spec
    drawWhenRendered(two, layer)
}
