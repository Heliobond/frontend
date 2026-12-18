// src/lib/tax-report.test.ts
import { describe, it, expect, vi } from '@/test/bun'
import {
  computeQuarterlyTaxReport,
  quarterlyReportFilename,
  quarterlyReportToCsv,
  downloadCsv,
  getQuarter,
  activityToInvestmentEvents,
  type InvestmentEvent,
} from './tax-report'
import type { Activity } from '../data'

describe('getQuarter', () => {
  it('maps January to Q1', () => {
    expect(getQuarter('2025-01-15')).toEqual({ year: 2025, quarterNumber: 1 })
  })
  it('maps March 31 (boundary) to Q1', () => {
    expect(getQuarter('2025-03-31')).toEqual({ year: 2025, quarterNumber: 1 })
  })
  it('maps April 1 (boundary) to Q2', () => {
    expect(getQuarter('2025-04-01')).toEqual({ year: 2025, quarterNumber: 2 })
  })
  it('maps December 31 to Q4', () => {
    expect(getQuarter('2025-12-31')).toEqual({ year: 2025, quarterNumber: 4 })
  })
  it('rejects impossible calendar dates such as June 31 (#1132)', () => {
    expect(getQuarter('2025-06-31')).toBeNull()
    expect(getQuarter('2025-06-31T12:00:00Z')).toBeNull()
  })
  it('rejects February 29 in a non-leap year and accepts it in a leap year (#1132)', () => {
    expect(getQuarter('2025-02-29')).toBeNull()
    expect(getQuarter('2024-02-29')).toEqual({ year: 2024, quarterNumber: 1 })
  })
  it('preserves UTC quarter assignment for valid timestamps with offsets (#1132)', () => {
    expect(getQuarter('2025-03-31T23:30:00-02:00')).toEqual({ year: 2025, quarterNumber: 2 })
    expect(getQuarter('2025-04-01T00:30:00+02:00')).toEqual({ year: 2025, quarterNumber: 1 })
  })
})

describe('computeQuarterlyTaxReport', () => {
  const events: InvestmentEvent[] = [
    { id: '1', projectName: 'Solar Farm A', date: '2025-01-10', type: 'deposit', amountUSD: 1000 },
    {
      id: '2',
      projectName: 'Solar Farm A',
      date: '2025-02-01',
      type: 'distribution',
      amountUSD: 50,
      costBasisUSD: 0,
    },
    {
      id: '3',
      projectName: 'Solar Farm A',
      date: '2025-04-05',
      type: 'withdrawal',
      amountUSD: 600,
      costBasisUSD: 500,
    },
    { id: '4', projectName: 'Wind Co B', date: '2025-04-20', type: 'deposit', amountUSD: 300 },
  ]

  it('groups events into the correct quarters', () => {
    const report = computeQuarterlyTaxReport(events)
    expect(report.map((l) => l.quarter)).toEqual(['2025-Q1', '2025-Q2'])
  })

  it('sums deposits, withdrawals, and distributions per quarter', () => {
    const report = computeQuarterlyTaxReport(events)
    const q1 = report.find((l) => l.quarter === '2025-Q1')!
    expect(q1.totalDeposits).toBe(1000)
    expect(q1.totalDistributions).toBe(50)

    const q2 = report.find((l) => l.quarter === '2025-Q2')!
    expect(q2.totalWithdrawals).toBe(600)
    expect(q2.totalDeposits).toBe(300)
  })

  it('computes realized gain: deposits contribute 0, distributions/withdrawals net cost basis', () => {
    const report = computeQuarterlyTaxReport(events)
    const q1 = report.find((l) => l.quarter === '2025-Q1')!
    expect(q1.realizedGainUSD).toBe(50) // distribution only, no cost basis

    const q2 = report.find((l) => l.quarter === '2025-Q2')!
    expect(q2.realizedGainUSD).toBe(100) // 600 - 500 cost basis, deposit contributes 0
  })

  it('returns an empty array for no events', () => {
    const report = computeQuarterlyTaxReport([])
    expect(report).toHaveLength(0)
    expect(report.skippedCount).toBe(0)
  })

  it('sorts multi-year results chronologically', () => {
    const multiYear: InvestmentEvent[] = [
      { id: 'a', projectName: 'X', date: '2026-01-05', type: 'deposit', amountUSD: 100 },
      { id: 'b', projectName: 'X', date: '2025-11-01', type: 'deposit', amountUSD: 100 },
    ]
    const report = computeQuarterlyTaxReport(multiYear)
    expect(report.map((l) => l.quarter)).toEqual(['2025-Q4', '2026-Q1'])
  })

  it('skips events with impossible calendar dates and excludes them from totals and CSV (#1132)', () => {
    const report = computeQuarterlyTaxReport([
      {
        id: 'bad-june',
        projectName: 'Solar Farm A',
        date: '2025-06-31',
        type: 'deposit',
        amountUSD: 500,
      },
      {
        id: 'bad-feb',
        projectName: 'Solar Farm A',
        date: '2025-02-29',
        type: 'deposit',
        amountUSD: 250,
      },
      {
        id: 'good-leap',
        projectName: 'Solar Farm A',
        date: '2024-02-29',
        type: 'deposit',
        amountUSD: 100,
      },
    ])

    expect(report.skippedCount).toBe(2)
    expect(report.skippedEvents.map((e) => e.id)).toEqual(['bad-june', 'bad-feb'])
    expect(report).toHaveLength(1)
    expect(report[0].quarter).toBe('2024-Q1')
    expect(report[0].totalDeposits).toBe(100)

    const csv = quarterlyReportToCsv(report)
    expect(csv).not.toContain('bad-june')
    expect(csv).not.toContain('bad-feb')
    expect(csv).toContain('good-leap')
  })
})

describe('quarterlyReportToCsv', () => {
  it('produces a header, quarter summary, and event detail', () => {
    const events: InvestmentEvent[] = [
      {
        id: '1',
        projectName: 'Solar Farm A',
        date: '2025-01-10',
        type: 'deposit',
        amountUSD: 1000,
      },
    ]
    const csv = quarterlyReportToCsv(computeQuarterlyTaxReport(events))
    const lines = csv.split('\n')
    expect(lines[0]).toBe(
      'Quarter,Type,Total Deposits (USD),Total Withdrawals (USD),Total Distributions (USD),Realized Gain (USD),Project Name,Event Type,Amount (USD),Cost Basis (USD),Event Date,Event ID',
    )
    expect(lines[1]).toBe('2025-Q1,Quarter Summary,1000.00,0.00,0.00,0.00,,,,,,')
    expect(lines[2]).toBe('2025-Q1,Event Detail,,,,,Solar Farm A,deposit,1000.00,0.00,2025-01-10,1')
  })

  it('quotes commas, quotes and newlines in project names', () => {
    const events: InvestmentEvent[] = [
      {
        id: '1',
        projectName: 'Solar, Wind & "Hydro"',
        date: '2025-01-10',
        type: 'deposit',
        amountUSD: 1000,
      },
      {
        id: '2',
        projectName: 'Line one\nLine two',
        date: '2025-01-11',
        type: 'deposit',
        amountUSD: 10,
      },
    ]
    const csv = quarterlyReportToCsv(computeQuarterlyTaxReport(events))
    expect(csv).toContain(',"Solar, Wind & ""Hydro""",deposit,1000.00,0.00')
    expect(csv).toContain(',"Line one\nLine two",deposit,10.00,0.00')
  })

  it('neutralises spreadsheet formulas in project names', () => {
    const events: InvestmentEvent[] = [
      {
        id: '1',
        projectName: "=cmd|' /C calc'!A0",
        date: '2025-01-10',
        type: 'deposit',
        amountUSD: 1000,
      },
      {
        id: '2',
        projectName: '+1+1',
        date: '2025-01-11',
        type: 'deposit',
        amountUSD: 10,
      },
      {
        id: '3',
        projectName: '@SUM(A1)',
        date: '2025-01-12',
        type: 'deposit',
        amountUSD: 10,
      },
    ]
    const csv = quarterlyReportToCsv(computeQuarterlyTaxReport(events))
    expect(csv).toContain("'=cmd|' /C calc'!A0,deposit,1000.00,0.00")
    expect(csv).toContain("'+1+1,deposit,10.00,0.00")
    expect(csv).toContain("'@SUM(A1),deposit,10.00,0.00")
  })

  it('keeps negative numeric fields unquoted', () => {
    const events: InvestmentEvent[] = [
      {
        id: '1',
        projectName: 'Solar Farm A',
        date: '2025-01-10',
        type: 'withdrawal',
        amountUSD: 100,
        costBasisUSD: 200,
      },
    ]
    const csv = quarterlyReportToCsv(computeQuarterlyTaxReport(events))
    expect(csv.split('\n')[1]).toBe('2025-Q1,Quarter Summary,0.00,100.00,0.00,-100.00,,,,,,')
  })
})

describe('quarterlyReportFilename (#980)', () => {
  const deposit = (id: string, date: string): InvestmentEvent => ({
    id,
    projectName: 'Solar Farm A',
    date,
    type: 'deposit',
    amountUSD: 100,
  })

  it('labels an empty report as covering all periods', () => {
    expect(quarterlyReportFilename(computeQuarterlyTaxReport([]))).toBe(
      'heliobond-quarterly-tax-report-all-periods.csv',
    )
  })

  it('uses the exported quarter year instead of the current year', () => {
    const report = computeQuarterlyTaxReport([deposit('1', '2024-05-01')])

    expect(quarterlyReportFilename(report)).toBe('heliobond-quarterly-tax-report-2024-Q2.csv')
  })

  it('identifies the start and end quarters of a same-year export', () => {
    const report = computeQuarterlyTaxReport([
      deposit('1', '2025-08-01'),
      deposit('2', '2025-02-01'),
    ])

    expect(quarterlyReportFilename(report)).toBe('heliobond-quarterly-tax-report-2025-Q1-Q3.csv')
  })

  it('identifies both years of a multi-year export', () => {
    const report = computeQuarterlyTaxReport([
      deposit('1', '2025-02-01'),
      deposit('2', '2024-11-01'),
    ])

    expect(quarterlyReportFilename(report)).toBe(
      'heliobond-quarterly-tax-report-2024-Q4-to-2025-Q1.csv',
    )
  })
})

describe('activityToInvestmentEvents (#787)', () => {
  it('converts portfolio activity feed items into investment events', () => {
    const activity: Activity[] = [
      {
        kind: 'Deposit',
        amount: '$1,000.00',
        shares: '1,000 HBS',
        when: '2025-01-15',
        hash: '0xhash1',
      },
      {
        kind: 'Withdrawal',
        amount: '$400.00',
        shares: '400 HBS',
        when: '2025-04-10',
        hash: '0xhash2',
      },
      {
        kind: 'Score update',
        amount: '',
        shares: '',
        when: '2025-05-01',
        hash: '0xhash3',
      },
    ]

    const events = activityToInvestmentEvents(activity)
    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({
      id: '0xhash1',
      type: 'deposit',
      amountUSD: 1000,
      date: '2025-01-15',
    })
    expect(events[1]).toMatchObject({
      id: '0xhash2',
      type: 'withdrawal',
      amountUSD: 400,
      date: '2025-04-10',
      costBasisStatus: 'unavailable',
    })
    expect(events[1].costBasisUSD).toBeUndefined()
  })

  it('distinguishes missing withdrawal basis from explicit basis (#977)', () => {
    const activityWithExplicit: (Activity & { costBasis?: string })[] = [
      {
        kind: 'Withdrawal',
        amount: '$500.00',
        shares: '500 HBS',
        when: '2025-04-10',
        hash: '0xexplicit',
        costBasis: '$350.00',
      },
      {
        kind: 'Withdrawal',
        amount: '$200.00',
        shares: '200 HBS',
        when: '2025-04-11',
        hash: '0xmissing',
      },
    ]

    const events = activityToInvestmentEvents(activityWithExplicit)
    expect(events[0].costBasisUSD).toBe(350)
    expect(events[0].costBasisStatus).toBe('known')
    expect(events[1].costBasisUSD).toBeUndefined()
    expect(events[1].costBasisStatus).toBe('unavailable')

    const report = computeQuarterlyTaxReport(events)
    expect(report[0].hasUnavailableBasis).toBe(true)
    expect(report[0].realizedGainUSD).toBeNull()

    const csv = quarterlyReportToCsv(report)
    expect(csv).toContain('2025-Q2,Quarter Summary')
    expect(csv).toContain('Unavailable')
  })

  it('retains computed gain when explicit basis is supplied (#977)', () => {
    const explicitEvent: InvestmentEvent = {
      id: 'w1',
      projectName: 'Solar Farm A',
      date: '2025-04-05',
      type: 'withdrawal',
      amountUSD: 600,
      costBasisUSD: 500,
      costBasisStatus: 'known',
    }

    const report = computeQuarterlyTaxReport([explicitEvent])
    expect(report[0].hasUnavailableBasis).toBe(false)
    expect(report[0].realizedGainUSD).toBe(100)
  })

  it('handles empty activity list', () => {
    expect(activityToInvestmentEvents([])).toEqual([])
  })

  it('treats malformed withdrawal cost basis strings as unavailable (#1133)', () => {
    const activityWithMalformed: (Activity & { costBasis?: string; basis?: string })[] = [
      {
        kind: 'Withdrawal',
        amount: '20',
        shares: '20 HBS',
        when: '2025-01-01',
        hash: '0xmalformed',
        costBasis: '12oops34',
      },
      {
        kind: 'Withdrawal',
        amount: '$50.00',
        shares: '50 HBS',
        when: '2025-01-02',
        hash: '0xmalformed-basis',
        basis: '$12,34',
      },
    ]

    const events = activityToInvestmentEvents(activityWithMalformed)
    expect(events[0].costBasisUSD).toBeUndefined()
    expect(events[0].costBasisStatus).toBe('unavailable')
    expect(events[1].costBasisUSD).toBeUndefined()
    expect(events[1].costBasisStatus).toBe('unavailable')

    const report = computeQuarterlyTaxReport(events)
    expect(report).toHaveLength(1)
    expect(report[0].totalWithdrawals).toBe(70)
    expect(report[0].hasUnavailableBasis).toBe(true)
    expect(report[0].realizedGainUSD).toBeNull()

    const csv = quarterlyReportToCsv(report)
    expect(csv).not.toContain('NaN')
    expect(csv).not.toContain('-1214')
    expect(csv).toContain('2025-Q1,Quarter Summary,0.00,70.00,0.00,Unavailable,,,,,,')
    expect(csv).toContain('withdrawal,20.00,Unavailable,2025-01-01,0xmalformed')
  })

  it('treats non-finite cost basis numbers as unavailable in converter and report builder (#1133)', () => {
    const fromActivity = activityToInvestmentEvents([
      {
        kind: 'Withdrawal',
        amount: '$100.00',
        shares: '100 HBS',
        when: '2025-01-10',
        hash: '0xnan-activity',
        costBasisUSD: Number.NaN,
      } as Activity & { costBasisUSD?: number },
      {
        kind: 'Withdrawal',
        amount: '$100.00',
        shares: '100 HBS',
        when: '2025-01-11',
        hash: '0xinf-activity',
        costBasis: Number.POSITIVE_INFINITY,
      } as Activity & { costBasis?: number },
    ])

    expect(fromActivity[0].costBasisUSD).toBeUndefined()
    expect(fromActivity[0].costBasisStatus).toBe('unavailable')
    expect(fromActivity[1].costBasisUSD).toBeUndefined()
    expect(fromActivity[1].costBasisStatus).toBe('unavailable')

    const directReport = computeQuarterlyTaxReport([
      {
        id: 'direct-nan',
        projectName: 'Solar Farm A',
        date: '2025-01-15',
        type: 'withdrawal',
        amountUSD: 20,
        costBasisUSD: Number.NaN,
      },
    ])

    expect(directReport[0].totalWithdrawals).toBe(20)
    expect(directReport[0].hasUnavailableBasis).toBe(true)
    expect(directReport[0].realizedGainUSD).toBeNull()

    const csv = quarterlyReportToCsv(directReport)
    expect(csv).not.toContain('NaN')
    expect(csv).toContain('2025-Q1,Quarter Summary,0.00,20.00,0.00,Unavailable,,,,,,')
    expect(csv).toContain('withdrawal,20.00,Unavailable,2025-01-15,direct-nan')
  })

  it('preserves legitimate zero and supported currency basis formats (#1133)', () => {
    const events = activityToInvestmentEvents([
      {
        kind: 'Withdrawal',
        amount: '$100.00',
        shares: '100 HBS',
        when: '2025-02-01',
        hash: '0xzero-str',
        costBasis: '$0.00',
      } as Activity & { costBasis?: string },
      {
        kind: 'Withdrawal',
        amount: '$200.00',
        shares: '200 HBS',
        when: '2025-02-02',
        hash: '0xzero-num',
        costBasisUSD: 0,
      } as Activity & { costBasisUSD?: number },
      {
        kind: 'Withdrawal',
        amount: '$1,500.00',
        shares: '1500 HBS',
        when: '2025-02-03',
        hash: '0xcurrency',
        costBasis: '$1,250.50 USDC',
      } as Activity & { costBasis?: string },
    ])

    expect(events[0]).toMatchObject({ costBasisUSD: 0, costBasisStatus: 'known' })
    expect(events[1]).toMatchObject({ costBasisUSD: 0, costBasisStatus: 'known' })
    expect(events[2]).toMatchObject({ costBasisUSD: 1250.5, costBasisStatus: 'known' })

    const report = computeQuarterlyTaxReport(events)
    expect(report[0].hasUnavailableBasis).toBe(false)
    expect(report[0].totalWithdrawals).toBe(1800)
    expect(report[0].realizedGainUSD).toBe(549.5)
  })

  it('marks quarter gain unavailable when a quarter mixes valid and invalid basis values (#1133)', () => {
    const report = computeQuarterlyTaxReport([
      {
        id: 'valid-w',
        projectName: 'Solar Farm A',
        date: '2025-04-05',
        type: 'withdrawal',
        amountUSD: 600,
        costBasisUSD: 500,
        costBasisStatus: 'known',
      },
      {
        id: 'invalid-w',
        projectName: 'Solar Farm A',
        date: '2025-04-10',
        type: 'withdrawal',
        amountUSD: 200,
        costBasisUSD: Number.NaN,
      },
    ])

    expect(report[0].totalWithdrawals).toBe(800)
    expect(report[0].hasUnavailableBasis).toBe(true)
    expect(report[0].realizedGainUSD).toBeNull()

    const csv = quarterlyReportToCsv(report)
    expect(csv).not.toContain('NaN')
    expect(csv).toContain('2025-Q2,Quarter Summary,0.00,800.00,0.00,Unavailable,,,,,,')
    expect(csv).toContain('withdrawal,600.00,500.00,2025-04-05,valid-w')
    expect(csv).toContain('withdrawal,200.00,Unavailable,2025-04-10,invalid-w')
  })
})

describe('downloadCsv', () => {
  const header = 'Project\n"'

  it.each([0, 1024 * 1024 - header.length - 1])(
    'preserves the bytes of a quoted Unicode project name (prefix length %d)',
    async (prefixLength) => {
      const csv = `${header}${'a'.repeat(prefixLength)}🌞, ""Solar"""\n`
      const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:csv')
      const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
      try {
        downloadCsv('tax.csv', csv)
        const blob = createObjectURL.mock.calls[0][0] as Blob
        const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as ArrayBuffer)
          reader.onerror = () => reject(reader.error)
          reader.readAsArrayBuffer(blob)
        })
        expect(new Uint8Array(buffer)).toEqual(new TextEncoder().encode(csv))
      } finally {
        document.querySelector('a[download="tax.csv"]')?.remove()
        frame.mockRestore()
        createObjectURL.mockRestore()
      }
    },
  )
})
