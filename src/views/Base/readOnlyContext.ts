import type { BaseContextValue } from '../../types/base'

const noop = (): void => {}
const resolved = async (): Promise<void> => {}
const denied = async (): Promise<{ ok: false; error: string }> => ({
    ok: false,
    error: 'This map is view only.',
})

// Hasura drops a viewer's update or delete without an error, so an edit that
// got this far would look saved and be gone on reload.
export function readOnlyContext(value: BaseContextValue): BaseContextValue {
    return {
        ...value,
        addToLocalComponentStore: noop,
        updateComponentVerticesInLocalStore: noop,
        updateComponentBulkPropertiesInLocalStore: noop,
        deleteComponentFromLocalStore: noop,
        deleteBulkComponentsFromLocalStore: noop,
        applyProperty: noop,
        applyGroupProperty: noop,
        reorderSelected: noop,
        commitBatch: noop,
        recordBatchToHistoryLog: noop,
        undoLastAction: noop,
        redoLastAction: noop,
        clearBase: noop,
        beginBaseImport: noop,
        importDataFiles: () =>
            value.showCanvasNotice("This map is view only, so you can't import into it."),
        enableTextDrawMode: noop,
        createTextAtSurface: noop,
        updateLegendPreset: noop,
        deleteLegendPreset: noop,
        applyLegendPresetToSelection: noop,
        saveRule: resolved,
        reorderRules: resolved,
        removeRule: resolved,
        meta: {
            ...value.meta,
            addPropertyToObject: denied,
            setValue: denied,
            removeValue: denied,
            renameProperty: denied,
            changePropertyType: denied,
            deleteProperty: denied,
            applyHistory: resolved,
            copyValuesForPaste: resolved,
            mergeIncoming: async () => new Map<string, string>(),
        },
    }
}
