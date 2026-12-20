'use client'

import { useState, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import {
  Button,
  PRIMARY_CTA_SIZE,
  AmountInput,
  LiquidityMeter,
  AddressChip,
  useToast,
} from '../components'
import { calculateWithdrawTierLimit, fetchUtilizationBps, submitWithdraw } from '../wallet/vault'
import { reportTransactionFailure } from '../lib/errorReporting'
import { parseContractError, translateContractError } from '../lib/contractErrors'
import { parseErrorCode } from '../lib/errorMessages'
import { useWallet } from '../wallet/WalletProvider'
import { TransactionPendingError } from '../wallet/transactions'
import { useTransactionFee } from '../wallet/useTransactionFee'
import { formatDecimal, parseAmount, isAmbiguousAmountInput } from '../lib/format'
import { addPendingClaim } from '../wallet/pendingClaims'
import { getExplorerTxUrl } from '../config/network'
import { useVault } from '../wallet/useVault'
import { useVaultLimits } from '../wallet/useVaultLimits'
import { usePortfolio } from '../hooks/usePortfolio'
import { useVisibleNow } from '../hooks/useVisibleNow'

const DISPLAY_DECIMALS = 2
const DEFAULT_SLIPPAGE_TOLERANCE = 0.005 // 0.5%

/**
 * Withdraw — designed with the most care of all. Capped at the live liquid
 * maximum; typing past it explains instead of erroring, with one-tap max.
 * No retention friction: exit is two taps and a signature.
 */
export interface WithdrawProps {
  onDone: () => void
  onBack: () => void
}

type WithdrawStep = 'amount' | 'confirm' | 'pending' | 'success'

export function Withdraw({ onDone, onBack }: WithdrawProps) {
  const t = useTranslations('Withdraw')
  const tErr = useTranslations('ContractErrors')
  const tErrors = useTranslations('Errors')
  const { toast } = useToast()
  const { address, sign, isDemo, connected } = useWallet()
  const { sharePrice, totalAssets } = useVault()
  const {
    minWithdrawShares,
    paused,
    maxTx,
    lockExpiresAt,
    utilizationBps,
    loading: limitsLoading,
    error: limitsError,
  } = useVaultLimits()
  const {
    portfolio,
    you,
    vaultLiquidity,
    loading: portfolioLoading,
    error: portfolioError,
  } = usePortfolio()

  // Demo fixtures are useful elsewhere in the app, but must never be treated
  // as a connected wallet's withdrawable balance while Soroban reads settle.
  const livePositionRequired = connected && !isDemo
  const positionReady =
    !livePositionRequired || Boolean(portfolio && !portfolioLoading && !portfolioError)
  const userPosition = livePositionRequired
    ? positionReady
      ? (portfolio?.usdcValue ?? 0)
      : 0
    : you.value
  const vaultLiquid =
    vaultLiquidity?.liquid ?? (totalAssets > 0 ? totalAssets * (1 - utilizationBps / 10000) : 0)
  const vaultTotal = vaultLiquidity?.total || totalAssets
  const tierLimit = calculateWithdrawTierLimit(vaultLiquid, utilizationBps)
  const immediateCap = Math.min(vaultLiquid, tierLimit)
  const userImmediateCap = Math.min(userPosition, immediateCap)
  const maxWithdrawable = Math.min(userPosition, maxTx, tierLimit)

  const chips =
    userPosition > 0 && maxWithdrawable >= minWithdrawShares * sharePrice
      ? [0.25, 0.5, 1.0]
          .map((pct) => Number((userPosition * pct).toFixed(DISPLAY_DECIMALS)))
          .map((amt) => Math.min(amt, maxWithdrawable))
          .filter(
            (amt, idx, arr) => amt >= minWithdrawShares * sharePrice && arr.indexOf(amt) === idx,
          )
      : []

  const [step, setStep] = useState<WithdrawStep>('amount')
  const [amount, setAmount] = useState('')
  const [txHash, setTxHash] = useState<string | null>(null)
  const [txError, setTxError] = useState<string | null>(null)
  const [isQueued, setIsQueued] = useState(false)
  const [estimatedAmount, setEstimatedAmount] = useState<number | null>(null)
  const [slippageTolerance, setSlippageTolerance] = useState(DEFAULT_SLIPPAGE_TOLERANCE)

  const minWithdrawUsdc = minWithdrawShares * sharePrice

  const mountedRef = useRef(true)
  const abortControllerRef = useRef<AbortController | null>(null)
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null)
  const didMountRef = useRef(false)

  const n = parseAmount(amount)
  const isAmountAmbiguous = isAmbiguousAmountInput(amount)

  const feeEstimate = useTransactionFee('withdraw', n, address, slippageTolerance)
  const feeLabel = feeEstimate.isPending
    ? t('feeEstimatePending')
    : feeEstimate.fee !== null
      ? t('feeLabelEstimated', { fee: feeEstimate.fee.toFixed(7) })
      : t('feeEstimateUnavailable')

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [])

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true
      return
    }
    stepHeadingRef.current?.focus()
  }, [step])

  const changeStep = (newStep: WithdrawStep) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    if (mountedRef.current) {
      setStep(newStep)
    }
  }

  // Consolidate amount parsing with parseAmount helper (#417).

  // Runs only from the confirmation step, after the user has reviewed the
  // amount, fee and destination (#1209).
  const submitWithdrawal = async () => {
    changeStep('pending')
    setTxError(null)
    const controller = new AbortController()
    abortControllerRef.current = controller
    try {
      const result = await submitWithdraw(
        n,
        address ?? '',
        sign,
        controller.signal,
        slippageTolerance,
      )
      const hash = typeof result === 'string' ? result : result.hash
      const queued = typeof result === 'object' ? Boolean(result.queued) : false
      const est =
        typeof result === 'object' && result.estimatedAmount !== undefined
          ? result.estimatedAmount
          : undefined
      if (queued) {
        addPendingClaim({
          id: hash,
          hash,
          ...(est === undefined ? {} : { amount: est }),
          timestamp: Date.now(),
          address: address ?? undefined,
        })
      }
      if (mountedRef.current) {
        setTxHash(hash)
        setIsQueued(queued)
        setEstimatedAmount(est ?? null)
        changeStep('success')

        if (queued) {
          toast({
            tone: 'solar',
            title: t('pendingH1'),
            message:
              est === undefined
                ? t('queuedToastNoAmount')
                : t('queuedToastWithAmount', {
                    amount: formatDecimal(est, DISPLAY_DECIMALS),
                  }),
          })
        } else {
          toast({
            tone: 'success',
            title: t('successH1'),
            message: t('settledToast', {
              amount: formatDecimal(est ?? n, DISPLAY_DECIMALS),
            }),
          })
        }
      }
    } catch (e) {
      if (mountedRef.current) {
        if (e instanceof Error && e.message === 'Aborted') {
          return
        }
        const isTimeout = e instanceof TransactionPendingError
        if (isTimeout) {
          toast({
            tone: 'solar',
            title: t('pendingToastTitle'),
            message: t('pendingToastBody'),
          })
          changeStep('amount')
          return
        }
        // Contract failures get a translated, actionable message (#610);
        // liquidity errors also show current pool utilization when readable.
        reportTransactionFailure(e, 'withdraw')
        const contractError = parseContractError(e)
        let utilization: number | undefined
        if (
          contractError?.name === 'WithdrawalExceedsLimit' ||
          contractError?.name === 'InsufficientLiquid'
        ) {
          const bps = await fetchUtilizationBps(address ?? '').catch(() => 0)
          if (bps > 0) utilization = bps / 100
        }
        if (!mountedRef.current) return
        setTxError(
          translateContractError(e, tErr, { utilization }) ?? tErrors(parseErrorCode(e) as never),
        )
        changeStep('amount')
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
      }
    }
  }

  const renderStep = (currentStep: WithdrawStep) => {
    const txExplorerUrl = txHash ? getExplorerTxUrl(txHash) : undefined

    switch (currentStep) {
      case 'amount':
        return (
          <div style={panel}>
            <h1 ref={stepHeadingRef} tabIndex={-1} style={hw}>
              {t('h1')}
            </h1>
            <p>{t('networkFee', { fee: feeLabel })}</p>
            {txError && (
              <div
                role="alert"
                style={{
                  marginBottom: 14,
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-input)',
                  background: 'rgba(179,54,27,0.07)',
                  border: '1px solid rgba(179,54,27,0.18)',
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-small)',
                  color: 'var(--ember)',
                }}
              >
                {txError}
              </div>
            )}
            <div style={{ marginBottom: 18 }}>
              <LiquidityMeter liquid={vaultLiquid} total={vaultTotal} currency="$" />
            </div>
            <AmountInput
              value={amount}
              onChange={setAmount}
              label={t('amountLabel')}
              currency="USDC"
              balanceLabel={t('yourValue')}
              balance={positionReady ? formatDecimal(userPosition, DISPLAY_DECIMALS) : '—'}
              chips={chips}
              min={minWithdrawUsdc}
              max={Math.min(userPosition, maxTx)}
              cap={userImmediateCap > 0 ? userImmediateCap : undefined}
              capMessage={t('capMessage', {
                cap: formatDecimal(immediateCap, DISPLAY_DECIMALS),
              })}
              maxChipLabel={t('maxChip')}
              capActionLabel={t('withdrawMaxAvailable')}
              invalid={isAmountAmbiguous}
            />
            {positionReady &&
              !limitsLoading &&
              n > vaultLiquid &&
              n <= tierLimit &&
              n <= userPosition &&
              n <= maxTx && (
                <div
                  role="status"
                  style={{
                    marginTop: 14,
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-input)',
                    background: 'rgba(234, 179, 8, 0.1)',
                    border: '1px solid rgba(234, 179, 8, 0.3)',
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--type-small)',
                    color: 'var(--ink)',
                  }}
                >
                  <strong>{t('warningLabel')}</strong>{' '}
                  {t('liquidWarning', {
                    amount: formatDecimal(vaultLiquid, DISPLAY_DECIMALS),
                  })}
                </div>
              )}
            {positionReady && !limitsLoading && n > tierLimit && (
              <div
                role="alert"
                style={{
                  marginTop: 14,
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-input)',
                  background: 'rgba(179,54,27,0.07)',
                  border: '1px solid rgba(179,54,27,0.18)',
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-small)',
                  color: 'var(--ember)',
                }}
              >
                {t('tierLimitExceeded', {
                  limit: formatDecimal(tierLimit, DISPLAY_DECIMALS),
                })}
              </div>
            )}
            {positionReady && !limitsLoading && n > maxTx && n <= tierLimit && (
              <div
                role="alert"
                style={{
                  marginTop: 14,
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-input)',
                  background: 'rgba(179,54,27,0.07)',
                  border: '1px solid rgba(179,54,27,0.18)',
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-small)',
                  color: 'var(--ember)',
                }}
              >
                {t('capExceeded', { max: `$${maxTx.toFixed(2)}` })}
              </div>
            )}
            {n > 0 && (
              <div style={{ marginTop: 14, marginBottom: 14 }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--type-small)',
                    color: 'var(--ink-60)',
                    cursor: 'pointer',
                  }}
                >
                  <span>{t('slippageTolerance')}</span>
                  <select
                    value={slippageTolerance}
                    onChange={(e) => setSlippageTolerance(Number(e.target.value))}
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontSize: 'var(--type-small)',
                      padding: '6px 10px',
                      borderRadius: 'var(--radius-input)',
                      border: '1px solid var(--ink-12)',
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                      cursor: 'pointer',
                    }}
                  >
                    <option value={0.001}>{t('slippageOption', { value: 'v0001' })}</option>
                    <option value={0.005}>{t('slippageOption', { value: 'v0005' })}</option>
                    <option value={0.01}>{t('slippageOption', { value: 'v001' })}</option>
                    <option value={0.02}>{t('slippageOption', { value: 'v002' })}</option>
                  </select>
                  <span style={{ color: 'var(--ink-40)', fontSize: 'var(--type-caption)' }}>
                    {t('minReturn', {
                      amount: formatDecimal(n * (1 - slippageTolerance), DISPLAY_DECIMALS),
                    })}
                  </span>
                </label>
              </div>
            )}
            <WithdrawSubmitButton
              lockExpiresAt={lockExpiresAt}
              canWithdraw={
                !isAmountAmbiguous &&
                n >= minWithdrawUsdc &&
                n <= vaultLiquid &&
                n <= tierLimit &&
                n <= userPosition &&
                !paused
              }
              canQueue={
                !isAmountAmbiguous &&
                n > vaultLiquid &&
                n <= tierLimit &&
                n <= userPosition &&
                n <= maxTx &&
                !paused
              }
              disabled={
                !positionReady ||
                limitsLoading ||
                Boolean(limitsError) ||
                isAmountAmbiguous ||
                n < minWithdrawUsdc ||
                n > userPosition ||
                n > tierLimit ||
                n > maxTx ||
                paused
              }
              reasonBeforeLock={
                !positionReady
                  ? portfolioError
                    ? t('reasonNoPosition')
                    : t('reasonLoadingPosition')
                  : limitsLoading
                    ? t('reasonLoadingLimits')
                    : limitsError
                      ? t('reasonNoLimits')
                      : paused
                        ? t('vaultPaused')
                        : undefined
              }
              reasonAfterLock={
                isAmountAmbiguous
                  ? t('reasonInvalidAmount')
                  : n > userPosition
                    ? t('reasonExceedsPosition')
                    : n > tierLimit
                      ? t('reasonExceedsTier')
                      : n > maxTx
                        ? t('reasonExceedsMaxTx')
                        : n < minWithdrawUsdc
                          ? t('reasonMin', {
                              min: formatDecimal(minWithdrawUsdc, DISPLAY_DECIMALS),
                            })
                          : undefined
              }
              withdrawLabel={t('withdrawCta', { amount: n })}
              queueLabel={t('queueLabel', { amount: formatDecimal(n, DISPLAY_DECIMALS) })}
              emptyLabel={t('withdrawCtaEmpty')}
              style={{ width: '100%', marginTop: 20, background: 'var(--primary)' }}
              onClick={() => changeStep('confirm')}
            />
            <button
              onClick={onBack}
              className="hb-textlink"
              style={{
                display: 'block',
                width: '100%',
                marginTop: 12,
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                color: 'var(--ink-60)',
              }}
            >
              {t('cancel')}
            </button>
          </div>
        )
      case 'confirm':
        return (
          <div style={panel} data-testid="withdraw-confirm">
            <h1 ref={stepHeadingRef} tabIndex={-1} style={hw}>
              {t('confirmH1')}
            </h1>
            <dl
              style={{
                display: 'grid',
                gridTemplateColumns: 'auto 1fr',
                gap: '10px 16px',
                margin: '20px 0',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
              }}
            >
              <dt style={{ color: 'var(--ink-60)' }}>{t('confirmAmount')}</dt>
              <dd style={{ margin: 0, fontFamily: 'var(--font-data)', textAlign: 'end' }}>
                {formatDecimal(n, DISPLAY_DECIMALS)} USDC
              </dd>
              <dt style={{ color: 'var(--ink-60)' }}>{t('confirmFee')}</dt>
              <dd style={{ margin: 0, fontFamily: 'var(--font-data)', textAlign: 'end' }}>
                {feeLabel}
              </dd>
              <dt style={{ color: 'var(--ink-60)' }}>{t('confirmDestination')}</dt>
              <dd
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-data)',
                  textAlign: 'end',
                  overflowWrap: 'anywhere',
                }}
              >
                {address ?? ''}
              </dd>
            </dl>
            <p
              role="alert"
              style={{
                margin: '0 0 20px',
                padding: 12,
                borderRadius: 'var(--radius-card)',
                border: '1px solid var(--ember)',
                color: 'var(--ink)',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                fontWeight: 600,
              }}
            >
              {t('confirmIrreversible')}
            </p>
            <Button
              variant="primary"
              size={PRIMARY_CTA_SIZE}
              onClick={() => void submitWithdrawal()}
              style={{ width: '100%' }}
            >
              {t('confirmCta')}
            </Button>
            <button
              type="button"
              onClick={() => changeStep('amount')}
              className="hb-textlink"
              style={{
                display: 'block',
                width: '100%',
                marginTop: 12,
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--type-small)',
                color: 'var(--ink-60)',
              }}
            >
              {t('confirmBack')}
            </button>
          </div>
        )
      case 'pending':
        return (
          <div style={panel}>
            {/* Announce pending state to screen readers (#80) */}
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
              {t('pendingH1')}. {t('pendingSub')}
            </div>
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <h1 ref={stepHeadingRef} tabIndex={-1} style={hw}>
                {t('pendingH1')}
              </h1>
              <p
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-data)',
                  color: 'var(--ink-60)',
                  margin: 0,
                }}
                aria-hidden="true"
              >
                {t('pendingSub')}
              </p>
            </div>
          </div>
        )
      case 'success':
        return (
          <div style={panel}>
            {/* Announce success to screen readers (#80) */}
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
              {isQueued ? 'Withdrawal queued' : t('successH1')}
            </div>
            <h1 ref={stepHeadingRef} tabIndex={-1} style={{ ...hw, textAlign: 'center' }}>
              {isQueued ? 'Withdrawal queued' : t('successH1')}
            </h1>
            {isQueued ? (
              <div style={{ textAlign: 'center', marginBottom: 22 }}>
                <div
                  style={{
                    display: 'inline-block',
                    padding: '8px 16px',
                    borderRadius: 'var(--radius-pill)',
                    background: 'rgba(234, 179, 8, 0.15)',
                    border: '1px solid rgba(234, 179, 8, 0.4)',
                    color: 'var(--ink)',
                    fontFamily: 'var(--font-data)',
                    fontWeight: 600,
                    fontSize: 'var(--type-small)',
                    marginBottom: 14,
                  }}
                >
                  Queued
                  {estimatedAmount !== null &&
                    ` — owed amount $${formatDecimal(estimatedAmount, DISPLAY_DECIMALS)} USDC`}
                </div>
                <p
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontSize: 'var(--type-data)',
                    lineHeight: 1.55,
                    color: 'var(--ink-60)',
                    margin: 0,
                  }}
                >
                  Your withdrawal has been queued in the FIFO queue because immediate vault
                  liquidity is limited. You can track and claim this withdrawal from your Portfolio
                  once liquidity becomes available.
                </p>
              </div>
            ) : (
              <p
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: 'var(--type-data)',
                  lineHeight: 1.55,
                  color: 'var(--ink-60)',
                  textAlign: 'center',
                  margin: '0 0 22px',
                }}
              >
                {t.rich('successBody', {
                  amount: formatDecimal(n, DISPLAY_DECIMALS),
                  num: (c: ReactNode) => (
                    <b className="hb-data" style={{ color: 'var(--ink)' }}>
                      {c}
                    </b>
                  ),
                })}
              </p>
            )}
            {txHash && (
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <AddressChip
                  value={txHash}
                  explorerUrl={txExplorerUrl}
                  label={t('transactionHashLabel')}
                />
              </div>
            )}
            <Button
              variant="primary"
              size="lg"
              style={{ width: '100%', background: 'var(--primary)' }}
              onClick={onDone}
            >
              {t('backToPortfolio')}
            </Button>
          </div>
        )
      default: {
        const _exhaustiveCheck: never = currentStep
        return _exhaustiveCheck
      }
    }
  }

  return (
    <main id="main-content" style={{ maxWidth: 520, margin: '0 auto', padding: '48px 24px 80px' }}>
      {renderStep(step)}
    </main>
  )
}

function WithdrawSubmitButton({
  lockExpiresAt,
  canWithdraw,
  canQueue,
  disabled,
  reasonBeforeLock,
  reasonAfterLock,
  withdrawLabel,
  queueLabel,
  emptyLabel,
  onClick,
  style,
}: {
  lockExpiresAt: number
  canWithdraw: boolean
  canQueue: boolean
  disabled: boolean
  reasonBeforeLock?: string
  reasonAfterLock?: string
  withdrawLabel: string
  queueLabel: string
  emptyLabel: string
  onClick: () => void | Promise<void>
  style: CSSProperties
}) {
  const now = useVisibleNow('seconds')
  const lockRemaining = Math.max(0, lockExpiresAt - now)
  const isLocked = lockExpiresAt > now
  const hours = Math.floor(lockRemaining / 3600)
  const minutes = Math.floor((lockRemaining % 3600) / 60)
  const lockText = `Withdrawals unlock in ${hours} h ${minutes} m`

  return (
    <Button
      variant="primary"
      size={PRIMARY_CTA_SIZE}
      style={style}
      disabled={disabled || isLocked}
      reason={reasonBeforeLock ?? (isLocked ? lockText : reasonAfterLock)}
      onClick={onClick}
    >
      {canWithdraw && !isLocked ? withdrawLabel : canQueue && !isLocked ? queueLabel : emptyLabel}
    </Button>
  )
}

const panel: CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--ink-12)',
  borderRadius: 'var(--radius-modal)',
  padding: 28,
  boxShadow: 'var(--shadow-sm)',
  maxHeight: 'calc(100dvh - 32px)',
  overflowY: 'auto',
}
const hw: CSSProperties = {
  fontFamily: 'var(--font-display)',
  fontWeight: 700,
  fontSize: 'var(--type-h3)',
  lineHeight: 1.2,
  letterSpacing: '-0.01em',
  margin: '0 0 18px',
  color: 'var(--ink)',
}
