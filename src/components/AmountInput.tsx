import { type CSSProperties, type ReactNode, useState, useEffect } from 'react'
import PropTypes from 'prop-types'
import { useLocale } from 'next-intl'
import { formatNumber, sanitizeAmount } from '../lib/format'

export { sanitizeAmount }

/**
 * Heliobond AmountInput — the heart of deposit & withdraw. Mono numerals, a
 * visible balance, quick chips (25/50/100/Max), a live on-chain preview slot,
 * and the liquidity-cap honesty behaviour: typing past `cap` does NOT error —
 * it explains, and offers max.
 */
export interface AmountInputProps {
  /** The current numeric input string value. Defaults to empty string. */
  value?: string
  /** Callback fired when the user edits the input value. */
  onChange?: (value: string) => void
  /** Currency code displayed beside the input (e.g. "USDC"). Defaults to "USDC". */
  currency?: string
  /** Label for the user balance header display (e.g. "Wallet Balance"). */
  balanceLabel?: string
  /** Current available balance string value. */
  balance?: string
  /** Quick-select amount buttons (percentage or fixed values). Defaults to [25, 50, 100]. */
  chips?: number[]
  /** Maximum allowed liquidity cap limit value. */
  cap?: number
  /** Minimum valid amount for the screen using this input. */
  min?: number
  /** Maximum transaction amount for the screen using this input. */
  max?: number
  /** Explanatory message displayed when input exceeds liquidity cap limit. */
  capMessage?: string
  /** Custom label for the Max chip button. */
  maxChipLabel?: string
  /** Action button text shown when cap limit is reached (e.g. "Set to max"). */
  capActionLabel?: string
  /** Optional React component or element rendered as on-chain calculation preview. */
  preview?: ReactNode
  /** Accessible label text for the field input. */
  label?: string
  /** Mark the amount field invalid after submission validation. */
  invalid?: boolean
  /** Error description referenced by the amount field when invalid. */
  errorId?: string
  /** HTML `id` attribute for input binding. */
  id?: string
  /** Custom inline style overrides. */
  style?: CSSProperties
}

export function AmountInput({
  value = '',
  onChange,
  currency = 'USDC',
  balanceLabel = '',
  balance,
  chips = [25, 50, 100],
  cap,
  min,
  max,
  capMessage,
  maxChipLabel,
  capActionLabel,
  preview,
  label = '',
  invalid = false,
  errorId,
  id = 'hb-amount',
  style,
}: AmountInputProps) {
  const locale = useLocale()
  const num = parseFloat(value)
  const overCap = cap != null && !isNaN(num) && num > cap
  const showCapNotice = overCap && (Boolean(capMessage) || Boolean(capActionLabel))

  // Announce the cap message only once when overCap first becomes true,
  // not on every keystroke while already over cap (fixes #76).
  const [wasOverCap, setWasOverCap] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWasOverCap(overCap)
  }, [overCap])

  const liveMsg = overCap && !wasOverCap ? (capMessage ?? '') : ''

  const set = (v: number) => onChange?.(String(v))
  // Enforceable bounds can be far smaller than a cent, so do not round them
  // away to "0" — let Intl keep all significant fraction digits (#969).
  const formatBound = (bound: number) =>
    formatNumber(bound, { appLocale: locale, maximumFractionDigits: 20 })

  return (
    <div style={{ position: 'relative', ...style }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 8,
        }}
      >
        <label
          htmlFor={id}
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-small)',
            fontWeight: 600,
            color: 'var(--ink)',
          }}
        >
          {label}
        </label>
        {balance != null && (
          <span
            style={{
              fontFamily: 'var(--font-data)',
              fontSize: 'var(--type-caption)',
              color: 'var(--ink-60)',
            }}
          >
            {balanceLabel} {balance} {currency}
          </span>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: 'var(--surface)',
          border: `1px solid ${overCap ? 'var(--solar)' : 'var(--ink-12)'}`,
          borderRadius: 'var(--radius-input)',
          padding: '0 16px',
          height: 64,
          transition: 'border-color var(--dur-press) var(--ease-out)',
        }}
      >
        <input
          id={id}
          type="text"
          inputMode="decimal"
          pattern="[0-9.,٠-٩۰-۹٫]*"
          placeholder="0.00"
          value={value}
          aria-label={label || 'Investment amount'}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          onFocus={(e) => e.target.select()}
          onPaste={(e) => {
            e.preventDefault()
            const { value, selectionStart, selectionEnd } = e.currentTarget
            const start = selectionStart ?? value.length
            const end = selectionEnd ?? start
            const pastedText = e.clipboardData.getData('text')
            onChange?.(sanitizeAmount(value.slice(0, start) + pastedText + value.slice(end)))
          }}
          onChange={(e) => {
            const v = sanitizeAmount(e.target.value)
            // If editing existing value, typing should replace not append when field was pre-filled
            onChange?.(v)
          }}
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontFamily: 'var(--font-data)',
            fontWeight: 600,
            fontSize: 'var(--type-data-display)',
            color: 'var(--ink)',
            fontFeatureSettings: '"tnum" 1',
          }}
        />
        <span
          style={{
            fontFamily: 'var(--font-data)',
            fontSize: 'var(--type-data)',
            color: 'var(--ink-60)',
            fontWeight: 500,
          }}
        >
          {currency}
        </span>
      </div>

      {(min != null || max != null) && (
        <p
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--type-caption)',
            color: 'var(--ink-60)',
            margin: '8px 0 0',
          }}
        >
          {[
            min != null && `Min ${formatBound(min)} ${currency}`,
            max != null && `Max ${formatBound(max)} ${currency}`,
          ]
            .filter(Boolean)
            .join(' — ')}
        </p>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        {chips.map((c) => (
          <button key={c} type="button" onClick={() => set(c)} style={chipStyle}>
            {c}
          </button>
        ))}
        {cap != null && maxChipLabel && (
          <button
            key="max"
            type="button"
            onClick={() => set(cap)}
            style={{ ...chipStyle, borderColor: 'var(--ink)' }}
          >
            {maxChipLabel}
          </button>
        )}
      </div>

      {showCapNotice && (
        <div
          style={{
            marginTop: 12,
            padding: '12px 14px',
            background: 'var(--solar-12)',
            border: '1px solid var(--solar-24)',
            borderRadius: 'var(--radius-input)',
          }}
          role="status"
        >
          {capMessage && (
            <p
              style={{
                margin: 0,
                fontFamily: 'var(--font-body)',
                fontSize: 13,
                lineHeight: 1.5,
                color: 'var(--ink)',
              }}
            >
              {capMessage}
            </p>
          )}
          {capActionLabel && (
            <button
              type="button"
              onClick={() => cap != null && set(cap)}
              style={{
                marginTop: capMessage ? 8 : 0,
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                fontFamily: 'var(--font-body)',
                fontWeight: 600,
                fontSize: 13,
                color: 'var(--ink)',
                textDecoration: 'underline',
                textUnderlineOffset: '0.2em',
              }}
            >
              {capActionLabel}
            </button>
          )}
        </div>
      )}

      {/* Hidden live region: announces cap message once when overCap first becomes true */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          overflow: 'hidden',
          clip: 'rect(0,0,0,0)',
          whiteSpace: 'nowrap',
        }}
      >
        {liveMsg}
      </div>

      {preview && (
        <div
          aria-live="polite"
          style={{
            marginTop: 12,
            padding: '14px 16px',
            background: 'var(--ink-06)',
            borderRadius: 'var(--radius-input)',
          }}
        >
          {preview}
        </div>
      )}
    </div>
  )
}

const chipStyle: CSSProperties = {
  flex: 1,
  height: 36,
  borderRadius: 'var(--radius-pill)',
  border: '1px solid var(--ink-12)',
  background: 'transparent',
  cursor: 'pointer',
  fontFamily: 'var(--font-body)',
  fontWeight: 600,
  fontSize: 'var(--type-small)',
  color: 'var(--ink)',
}

AmountInput.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
  currency: PropTypes.string,
  balanceLabel: PropTypes.string,
  balance: PropTypes.string,
  chips: PropTypes.arrayOf(PropTypes.number.isRequired),
  cap: PropTypes.number,
  min: PropTypes.number,
  max: PropTypes.number,
  capMessage: PropTypes.string,
  maxChipLabel: PropTypes.string,
  capActionLabel: PropTypes.string,
  preview: PropTypes.node,
  label: PropTypes.string,
  invalid: PropTypes.bool,
  errorId: PropTypes.string,
  id: PropTypes.string,
  style: PropTypes.object,
}

/** Alias for AmountInput (#309) */
export const InvestmentForm = AmountInput
export type InvestmentFormProps = AmountInputProps
