import type { ReactElement } from 'react'

import Modal from '../common/modal'
import { useBaseContext } from '../../views/Base/baseContext'
import { useMediaQueryUtils } from '../../constants/exportHooks'
import { LegendList, useColourRuleWizard, useLegendWizard } from './legendPanel'
import LegendPresetWizard from './legendPresetWizard'
import ColourRuleWizard from './colourRuleWizard'

interface LegendPanelModalProps {
    open: boolean
    onClose: () => void
}

export default function LegendPanelModal({
    open,
    onClose,
}: LegendPanelModalProps): ReactElement {
    const { legendPresets, legendPresetCounts, deleteLegendPreset } =
        useBaseContext()
    const wizard = useLegendWizard()
    const colourRule = useColourRuleWizard()
    const { isMobile } = useMediaQueryUtils()

    return (
        <>
            <Modal
                open={open && !wizard.wizardOpen && !colourRule.open}
                onClose={onClose}
            >
                <div
                    style={{
                        minWidth: 'min(320px, calc(100vw - 96px))',
                        maxWidth: '420px',
                    }}
                >
                    <h2 className="text-base font-semibold text-ink mb-1">
                        Legend
                    </h2>
                    <p className="text-xs text-ink-muted mb-3">
                        What the colours on this map mean.
                    </p>
                    <div className="border border-border-panel rounded-card overflow-hidden">
                        <LegendList
                            presets={legendPresets}
                            counts={legendPresetCounts}
                            onCreate={wizard.openCreate}
                            onEdit={wizard.openEdit}
                            onDelete={deleteLegendPreset}
                            onColourBy={colourRule.show}
                            blockMismatches={isMobile}
                        />
                    </div>
                </div>
            </Modal>

            <LegendPresetWizard
                open={wizard.wizardOpen}
                editing={wizard.editing}
                onClose={wizard.close}
                onSave={wizard.save}
            />
            <ColourRuleWizard
                open={colourRule.open}
                editing={colourRule.editing}
                onClose={colourRule.close}
            />
        </>
    )
}
