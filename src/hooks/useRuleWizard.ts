import { useMemo, useState } from 'react'

export interface RuleWizardApi {
    open: boolean
    // The rule being edited; null while adding one.
    ruleId: string | null
    show: (ruleId: string | null) => void
    close: () => void
}

export function useRuleWizard(): RuleWizardApi {
    const [state, setState] = useState<{
        open: boolean
        ruleId: string | null
    }>({ open: false, ruleId: null })
    return useMemo(
        () => ({
            ...state,
            show: (ruleId): void => setState({ open: true, ruleId }),
            close: (): void => setState((s) => ({ ...s, open: false })),
        }),
        [state]
    )
}
