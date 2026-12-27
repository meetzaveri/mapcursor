import type { ReactElement } from 'react'
import Button from '../common/button'
import ShareAccessPicker from './shareAccessPicker'
import ShareImagesNote from './shareImagesNote'
import type { AccessRole } from '../../utils/baseAccess'

interface ShareConfirmStepProps {
    role: AccessRole
    onRoleChange: (role: AccessRole) => void
    // The live link when the canvas is already shared, null before that.
    sharedUrl: string | null
    hasImageElements: boolean
    imagePropertyNames: readonly string[]
    busy: boolean
    error: string | null
    onConfirm: () => void
    onCancel: () => void
    onStopSharing: () => void
}

const ShareConfirmStep = ({
    role,
    onRoleChange,
    sharedUrl,
    hasImageElements,
    imagePropertyNames,
    busy,
    error,
    onConfirm,
    onCancel,
    onStopSharing,
}: ShareConfirmStepProps): ReactElement => (
    <>
        <h2 className="text-lg font-semibold mb-3 font-display">
            {sharedUrl ? 'Sharing settings' : 'Share this canvas'}
        </h2>
        <ShareImagesNote
            hasImageElements={hasImageElements}
            imagePropertyNames={imagePropertyNames}
        />
        <ShareAccessPicker
            value={role}
            onChange={onRoleChange}
            disabled={busy}
        />
        {sharedUrl && (
            <>
                <p className="text-sm text-ink-mid mb-2">
                    Anyone with this link can open the canvas:
                </p>
                <div className="text-sm rounded-md bg-sidebar border border-border-card text-ink px-3 py-2 mb-4 break-all">
                    {sharedUrl}
                </div>
            </>
        )}
        {error && (
            <p role="alert" className="text-sm text-red-500 mb-4">
                {error}
            </p>
        )}
        <div className="flex flex-wrap gap-2 justify-end">
            {sharedUrl && (
                <button
                    type="button"
                    onClick={onStopSharing}
                    disabled={busy}
                    className="mr-auto px-2 text-sm rounded-md text-red-500
                        hover:bg-red-500/10 disabled:opacity-60"
                >
                    Stop sharing
                </button>
            )}
            <Button
                intent="secondary"
                size="medium"
                label="Cancel"
                onClick={onCancel}
                disabled={busy}
            />
            <Button
                intent="primary"
                size="medium"
                label={sharedUrl ? 'Save' : 'Yes, share'}
                onClick={onConfirm}
                loading={busy}
                disabled={busy}
            />
        </div>
    </>
)

export default ShareConfirmStep
