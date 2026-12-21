/**
 * Admin and Oracle client for privileged InvestmentVault and ProjectRegistry transactions.
 * Handles route gating via on-chain contract owner / admin checks,
 * live contract reads, and signed admin transactions with multisig support.
 */

import { AppError } from '../lib/appError'
import { STELLAR_PRECISION } from '../lib/stellar/constants'
import {
  SOROBAN_RPC_URL as RPC_URL,
  HORIZON_URL,
  NETWORK_PASSPHRASE,
  getSorobanServer,
  getHorizonServer,
} from '../config/network'
import { nativeToScVal, type xdr, type rpc } from '@stellar/stellar-sdk'

const VAULT_CONTRACT_ID = process.env.NEXT_PUBLIC_VAULT_CONTRACT_ID
const REGISTRY_CONTRACT_ID = process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID
const CONFIGURED_ADMIN_ADDR = process.env.NEXT_PUBLIC_ADMIN_ADDRESS

export const DEMO_ADMIN_ADDRESS = 'GBQHWXVZ2K4M6N8P3R5T7W9YA2C4E6G8J3L5Q7S9U2X4Z6B8D1F3H59XQ'

const TX_POLL_TIMEOUT_S = 30
const SIMULATED_DELAY_MS = 1500

export interface AdminTxResult {
  hash: string
  approvalCount?: number
}

async function withTimeout<T>(promise: Promise<T>, message: string, ms = 5000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms)
    })
    return await Promise.race([promise, timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

async function waitForTx(hash: string): Promise<void> {
  const { rpc } = await import('@stellar/stellar-sdk')
  const server = await getSorobanServer(RPC_URL)
  const deadline = Date.now() + TX_POLL_TIMEOUT_S * 1000

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000))
    const result = await withTimeout(
      server.getTransaction(hash),
      'Stellar RPC timed out while polling transaction status',
    )
    if (result.status === rpc.Api.GetTransactionStatus.SUCCESS) return
    if (result.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new AppError('txFailed')
    }
  }
  throw new AppError('timeout')
}

export interface AdminRoles {
  isVaultOwner: boolean
  isRegistryOwner: boolean
  isWhitelister: boolean
  isMultisigSigner: boolean
  isConfiguredAdmin: boolean
  isAdmin: boolean
}

async function queryMethodAddress(
  server: rpc.Server,
  contractId: string,
  method: string,
  sourceAddress: string,
  networkPassphrase: string,
): Promise<string | null> {
  const { Contract, TransactionBuilder, Account, scValToNative } =
    await import('@stellar/stellar-sdk')
  try {
    const contract = new Contract(contractId)
    const source = new Account(sourceAddress, '0')
    const tx = new TransactionBuilder(source, { fee: '100', networkPassphrase })
      .addOperation(contract.call(method))
      .setTimeout(0)
      .build()

    const simResult = (await withTimeout(
      server.simulateTransaction(tx),
      `Simulate ${method} timed out`,
      3000,
    )) as { result?: { retval?: xdr.ScVal } }
    if (simResult && 'result' in simResult && simResult.result?.retval) {
      const res = scValToNative(simResult.result.retval)
      if (typeof res === 'string') return res
    }
  } catch {
    /* method call failed or timed out */
  }
  return null
}

/**
 * Fetch granular administrative roles for the connected address by probing
 * get_owner on the vault and registry, and get_whitelister on the registry.
 */
export async function getAdminRoles(address: string | null): Promise<AdminRoles> {
  const emptyRoles: AdminRoles = {
    isVaultOwner: false,
    isRegistryOwner: false,
    isWhitelister: false,
    isMultisigSigner: false,
    isConfiguredAdmin: false,
    isAdmin: false,
  }

  if (!address) return emptyRoles

  const configuredAdminAddr = process.env.NEXT_PUBLIC_ADMIN_ADDRESS ?? CONFIGURED_ADMIN_ADDR
  const configuredList = (configuredAdminAddr || '')
    .split(',')
    .map((a) => a.trim().toUpperCase())
    .filter(Boolean)

  const isConfiguredAdmin = configuredList.includes(address.toUpperCase())
  if (isConfiguredAdmin) {
    return {
      isVaultOwner: true,
      isRegistryOwner: true,
      isWhitelister: true,
      isMultisigSigner: true,
      isConfiguredAdmin: true,
      isAdmin: true,
    }
  }

  const vaultContractId = process.env.NEXT_PUBLIC_VAULT_CONTRACT_ID ?? VAULT_CONTRACT_ID
  const registryContractId = process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID ?? REGISTRY_CONTRACT_ID

  if (!vaultContractId && !registryContractId) {
    const isDemo = address.toUpperCase() === DEMO_ADMIN_ADDRESS.toUpperCase()
    return {
      isVaultOwner: isDemo,
      isRegistryOwner: isDemo,
      isWhitelister: isDemo,
      isMultisigSigner: false,
      isConfiguredAdmin: false,
      isAdmin: isDemo,
    }
  }

  try {
    const server = await getSorobanServer(RPC_URL)
    const networkPassphrase = NETWORK_PASSPHRASE

    // Run parallel reads in one RPC round trip
    const [vaultOwner, registryOwner, whitelister] = await Promise.all([
      vaultContractId
        ? queryMethodAddress(server, vaultContractId, 'get_owner', address, networkPassphrase)
        : Promise.resolve(null),
      registryContractId
        ? queryMethodAddress(server, registryContractId, 'get_owner', address, networkPassphrase)
        : Promise.resolve(null),
      registryContractId
        ? queryMethodAddress(
            server,
            registryContractId,
            'get_whitelister',
            address,
            networkPassphrase,
          )
        : Promise.resolve(null),
    ])

    const isVaultOwner = Boolean(vaultOwner && vaultOwner.toUpperCase() === address.toUpperCase())
    const isRegistryOwner = Boolean(
      registryOwner && registryOwner.toUpperCase() === address.toUpperCase(),
    )
    const isWhitelister = Boolean(
      whitelister && whitelister.toUpperCase() === address.toUpperCase(),
    )
    const isAdmin = isVaultOwner || isRegistryOwner || isWhitelister

    return {
      isVaultOwner,
      isRegistryOwner,
      isWhitelister,
      isMultisigSigner: false,
      isConfiguredAdmin: false,
      isAdmin,
    }
  } catch {
    return emptyRoles
  }
}

/** Check if connected address is an authorized administrator */
export async function checkIsAdmin(address: string | null): Promise<boolean> {
  const roles = await getAdminRoles(address)
  return roles.isAdmin
}

/** Multisig configuration from get_multisig_admin: signers and threshold (0 = off). */
export interface MultisigConfig {
  signers: string[]
  threshold: number
}

/** Read multisig config from get_multisig_admin. Threshold 0 means multisig is off. */
export async function getMultisigConfig(
  contractId: string,
  address: string,
): Promise<MultisigConfig> {
  const { Contract, TransactionBuilder, Account, scValToNative } =
    await import('@stellar/stellar-sdk')
  const server = await getSorobanServer(RPC_URL)
  const contract = new Contract(contractId)
  const source = new Account(address, '0')
  const networkPassphrase = NETWORK_PASSPHRASE

  const tx = new TransactionBuilder(source, { fee: '100', networkPassphrase })
    .addOperation(contract.call('get_multisig_admin'))
    .setTimeout(0)
    .build()

  const sim = await withTimeout(server.simulateTransaction(tx), 'Simulate timed out', 3000)
  if ('result' in sim && sim.result?.retval) {
    const res = scValToNative(sim.result.retval) as [string[], number]
    return { signers: res[0] ?? [], threshold: res[1] ?? 0 }
  }
  return { signers: [], threshold: 0 }
}

/** Check if contract deployment uses multisig (threshold > 0). */
export async function isMultisigDeployment(address?: string): Promise<boolean> {
  const contractId = VAULT_CONTRACT_ID || REGISTRY_CONTRACT_ID
  if (!contractId || !address) return false

  try {
    const config = await getMultisigConfig(contractId, address)
    return config.threshold > 0
  } catch {
    return false
  }
}

async function sendContractTx(
  contractId: string,
  method: string,
  args: unknown[],
  address: string,
  sign: (xdr: string) => Promise<string>,
): Promise<string> {
  const { rpc, Contract, TransactionBuilder, Transaction, nativeToScVal, Address } =
    await import('@stellar/stellar-sdk')

  const server = await getSorobanServer(RPC_URL)
  const horizon = await getHorizonServer(HORIZON_URL)
  const contract = new Contract(contractId)

  const account = await withTimeout(
    horizon.loadAccount(address),
    'Stellar Horizon timed out loading account',
  )
  const networkPassphrase = NETWORK_PASSPHRASE

  const scArgs = args.map((a) => {
    if (a && typeof a === 'object' && typeof (a as { switch?: unknown }).switch === 'function') {
      return a as xdr.ScVal
    }
    if (typeof a === 'string' && a.startsWith('G') && a.length === 56) {
      try {
        return new Address(a).toScVal()
      } catch {
        return nativeToScVal(a)
      }
    }
    return nativeToScVal(a)
  })

  const tx = new TransactionBuilder(account, { fee: '100', networkPassphrase })
    .addOperation(contract.call(method, ...scArgs))
    .setTimeout(180)
    .build()

  const simResult = await withTimeout(server.simulateTransaction(tx), 'Simulation timed out')
  if ('error' in simResult) throw new AppError('simulationFailed')

  const assembled = rpc.assembleTransaction(tx, simResult).build()
  const signedXdr = await sign(assembled.toXDR())
  const signedTx = new Transaction(signedXdr, networkPassphrase)

  const sendResult = await withTimeout(
    server.sendTransaction(signedTx),
    'Transaction submit timed out',
  )
  if (sendResult.status === 'ERROR') {
    throw new AppError('txFailed')
  }

  await waitForTx(sendResult.hash)
  return sendResult.hash
}

function simulateDemoTx(): Promise<string> {
  return new Promise<string>((resolve) => {
    setTimeout(() => {
      resolve(
        `demo${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}…${Math.random().toString(36).slice(2, 8)}`,
      )
    }, SIMULATED_DELAY_MS)
  })
}

/**
 * Validate project ID is an integer within [1, 2^32 - 1]
 */
export function validateProjectId(id: number): number {
  if (!Number.isInteger(id) || id < 1 || id > 0xffffffff) {
    throw new AppError('invalidProjectId')
  }
  return id
}

/** Build ScVal arguments for fund_project (u32, i128) */
export function buildFundProjectArgs(
  projectId: number,
  amount: number | bigint,
): [xdr.ScVal, xdr.ScVal] {
  validateProjectId(projectId)
  const scaledAmount =
    typeof amount === 'bigint' ? amount : BigInt(Math.round(amount * STELLAR_PRECISION))
  return [nativeToScVal(projectId, { type: 'u32' }), nativeToScVal(scaledAmount, { type: 'i128' })]
}

/** Build ScVal arguments for update_impact_score (u32, u32, u32) */
export function buildUpdateScoresArgs(
  projectId: number,
  credit: number,
  green: number,
): [xdr.ScVal, xdr.ScVal, xdr.ScVal] {
  validateProjectId(projectId)
  if (!Number.isInteger(credit) || credit < 0 || credit > 100) {
    throw new AppError('invalidCreditScore')
  }
  if (!Number.isInteger(green) || green < 0 || green > 100) {
    throw new AppError('invalidGreenScore')
  }
  return [
    nativeToScVal(projectId, { type: 'u32' }),
    nativeToScVal(credit, { type: 'u32' }),
    nativeToScVal(green, { type: 'u32' }),
  ]
}

/** Execute fund_project on InvestmentVault */
export async function submitFundProject(
  projectId: number,
  amount: number,
  address: string,
  sign: (xdr: string) => Promise<string>,
  isMultisig = false,
  approvals: string[] = [],
): Promise<AdminTxResult> {
  if (!VAULT_CONTRACT_ID) {
    const hash = await simulateDemoTx()
    return { hash, approvalCount: isMultisig ? approvals.length || 1 : undefined }
  }

  const method = isMultisig ? 'fund_project_with_approvals' : 'fund_project'
  const args = buildFundProjectArgs(projectId, amount)
  if (isMultisig) {
    const { Address } = await import('@stellar/stellar-sdk')
    args.push(approvals.map((a) => new Address(a).toScVal()) as never)
  }
  const hash = await sendContractTx(VAULT_CONTRACT_ID, method, args, address, sign)
  return { hash, approvalCount: isMultisig ? approvals.length || 1 : undefined }
}

/** Execute update_impact_score on ProjectRegistry / InvestmentVault */
export async function submitUpdateScores(
  projectId: number,
  credit: number,
  green: number,
  address: string,
  sign: (xdr: string) => Promise<string>,
  isMultisig = false,
  approvals: string[] = [],
): Promise<AdminTxResult> {
  const targetContract = REGISTRY_CONTRACT_ID || VAULT_CONTRACT_ID
  if (!targetContract) {
    const hash = await simulateDemoTx()
    return { hash, approvalCount: isMultisig ? approvals.length || 1 : undefined }
  }

  const method = isMultisig ? 'update_impact_score_approved' : 'update_impact_score'
  const args = buildUpdateScoresArgs(projectId, credit, green)
  if (isMultisig) {
    const { Address } = await import('@stellar/stellar-sdk')
    args.push(approvals.map((a) => new Address(a).toScVal()) as never)
  }
  const hash = await sendContractTx(targetContract, method, args, address, sign)
  return { hash, approvalCount: isMultisig ? approvals.length || 1 : undefined }
}

/** Execute set_whitelist on ProjectRegistry. No multisig variant exists. */
export async function submitSetWhitelist(
  creatorAddress: string,
  approved: boolean,
  address: string,
  sign: (xdr: string) => Promise<string>,
): Promise<AdminTxResult> {
  const targetContract = REGISTRY_CONTRACT_ID || VAULT_CONTRACT_ID
  if (!targetContract) {
    const hash = await simulateDemoTx()
    return { hash }
  }

  const { nativeToScVal } = await import('@stellar/stellar-sdk')
  const hash = await sendContractTx(
    targetContract,
    'set_whitelist',
    [creatorAddress, nativeToScVal(approved)],
    address,
    sign,
  )
  return { hash }
}

export type PausableContract = 'vault' | 'registry'

export interface PauseState {
  /** null when the contract is not configured or the read failed. */
  paused: boolean | null
  /** null when no emergency admin is set. */
  emergencyAdmin: string | null
}

function pausableContractId(contract: PausableContract): string | undefined {
  return contract === 'vault' ? VAULT_CONTRACT_ID : REGISTRY_CONTRACT_ID
}

/** Simulate a view function and return its native value, or null if the call fails. */
async function queryMethodValue(
  contractId: string,
  method: string,
  sourceAddress: string,
): Promise<unknown> {
  const { Contract, TransactionBuilder, Account, scValToNative } =
    await import('@stellar/stellar-sdk')
  try {
    const server = await getSorobanServer(RPC_URL)
    const contract = new Contract(contractId)
    const source = new Account(sourceAddress, '0')
    const tx = new TransactionBuilder(source, { fee: '100', networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(contract.call(method))
      .setTimeout(0)
      .build()
    const sim = (await withTimeout(
      server.simulateTransaction(tx),
      `Simulate ${method} timed out`,
      3000,
    )) as { result?: { retval?: xdr.ScVal } }
    if (sim && 'result' in sim && sim.result?.retval) return scValToNative(sim.result.retval)
  } catch {
    /* view call failed or timed out */
  }
  return null
}

/** Live pause state and emergency admin for one contract. */
export async function getPauseState(
  contract: PausableContract,
  address: string | null,
): Promise<PauseState> {
  const contractId = pausableContractId(contract)
  if (!contractId || !address) return { paused: null, emergencyAdmin: null }

  const [paused, emergencyAdmin] = await Promise.all([
    queryMethodValue(contractId, 'is_paused', address),
    queryMethodValue(contractId, 'get_emergency_admin', address),
  ])
  return {
    paused: typeof paused === 'boolean' ? paused : null,
    emergencyAdmin: typeof emergencyAdmin === 'string' ? emergencyAdmin : null,
  }
}

/**
 * Pause or resume a vault or registry. The owner calls pause() / unpause() with
 * no arguments. The emergency admin calls emergency_pause(caller) /
 * emergency_unpause(caller) with its own address. The contract spec has no
 * *_approved variant for pause, so multisig deployments use the owner path.
 */
export async function submitSetPaused(
  contract: PausableContract,
  paused: boolean,
  address: string,
  sign: (xdr: string) => Promise<string>,
  { emergency = false }: { emergency?: boolean } = {},
): Promise<AdminTxResult> {
  const contractId = pausableContractId(contract)
  if (!contractId) {
    const hash = await simulateDemoTx()
    return { hash }
  }

  let method: string
  if (emergency) method = paused ? 'emergency_pause' : 'emergency_unpause'
  else method = paused ? 'pause' : 'unpause'
  const args = emergency ? [address] : []
  const hash = await sendContractTx(contractId, method, args, address, sign)
  return { hash }
}
