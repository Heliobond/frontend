import { describe, it, expect } from '@/test/bun'
import { mapBackendProject } from './api'

const row = {
  id: 7,
  credit_quality: 80,
  green_impact: 70,
  power_output_kw: 0,
  efficiency_pct: 0,
  forest_density_pct: 0,
  ndvi_score: 0,
  timestamp: 0,
}

describe('mapBackendProject risk rating (#1206)', () => {
  it('maps a valid rating, case-insensitively', () => {
    expect(mapBackendProject({ ...row, risk_rating: 'High' }).riskRating).toBe('high')
  })

  it('drops unknown or missing ratings', () => {
    expect(mapBackendProject({ ...row, risk_rating: 'extreme' }).riskRating).toBeUndefined()
    expect(mapBackendProject(row).riskRating).toBeUndefined()
  })
})
