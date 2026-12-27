import type { ReactElement } from 'react'
import type { AccessRole } from '../../utils/baseAccess'

const OPTIONS: { role: AccessRole; label: string; hint: string }[] = [
    {
        role: 'viewer',
        label: 'Everyone can view',
        hint: 'Only you can make changes.',
    },
    {
        role: 'editor',
        label: 'Everyone can edit',
        hint: 'Anyone with the link can add, change or delete objects.',
    },
]

interface ShareAccessPickerProps {
    value: AccessRole
    onChange: (role: AccessRole) => void
    disabled?: boolean
}

const ShareAccessPicker = ({
    value,
    onChange,
    disabled = false,
}: ShareAccessPickerProps): ReactElement => (
    <fieldset className="mb-4 grid gap-2" disabled={disabled}>
        <legend className="mb-2 text-sm font-medium text-ink">
            Who can do what
        </legend>
        {OPTIONS.map(({ role, label, hint }) => (
            <label
                key={role}
                className={`flex items-start gap-3 px-3 py-2 rounded-md border cursor-pointer
                    transition-colors duration-150 ${
                        value === role
                            ? 'border-accent bg-accent/10'
                            : 'border-border-card hover:bg-sidebar'
                    }`}
            >
                <input
                    type="radio"
                    name="share-access"
                    value={role}
                    checked={value === role}
                    onChange={(): void => onChange(role)}
                    className="mt-1 accent-accent"
                />
                <span className="text-left">
                    <span className="block text-sm text-ink">{label}</span>
                    <span className="block text-xs text-ink-muted">{hint}</span>
                </span>
            </label>
        ))}
    </fieldset>
)

export default ShareAccessPicker
