'use client'

import { useEffect, useRef } from 'react'
import { BRAND, SOLAR_DEEP, SOLAR_HALO, SOLAR_HIGHLIGHT } from '../brand/palette'

export interface AllocationSlice {
  label: string
  value: number
  color?: string
}

export interface AssetAllocationChartProps {
  slices: AllocationSlice[]
  size?: number
  'aria-label'?: string
}

const DEFAULT_COLORS = [
  BRAND.solar,
  SOLAR_DEEP,
  SOLAR_HALO,
  SOLAR_HIGHLIGHT,
  BRAND.ink,
]

export function AssetAllocationChart({
  slices,
  size = 160,
  'aria-label': ariaLabel = 'Asset allocation chart',
}: AssetAllocationChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const total = slices.reduce((sum, s) => sum + s.value, 0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || total === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.scale(dpr, dpr)

    const cx = size / 2
    const cy = size / 2
    const outerR = size / 2 - 4
    const innerR = outerR * 0.55
    let startAngle = -Math.PI / 2

    slices.forEach((slice, i) => {
      const sweep = (slice.value / total) * 2 * Math.PI
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, outerR, startAngle, startAngle + sweep)
      ctx.closePath()
      ctx.fillStyle = slice.color ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length]
      ctx.fill()
      startAngle += sweep
    })

    // punch out centre hole
    ctx.beginPath()
    ctx.arc(cx, cy, innerR, 0, 2 * Math.PI)
    ctx.fillStyle = getComputedStyle(canvas).getPropertyValue('--surface').trim() || '#fff'
    ctx.fill()
  }, [slices, size, total])

  if (total === 0) return null

  return (
    <div style={{ display: 'inline-block' }}>
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        aria-hidden="true"
        style={{ width: size, height: size, display: 'block' }}
      />
      {/* visually-hidden table exposes the same data to screen readers */}
      <table
        aria-label={ariaLabel}
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)',
          whiteSpace: 'nowrap',
        }}
      >
        <caption>Asset allocation</caption>
        <thead>
          <tr>
            <th scope="col">Asset</th>
            <th scope="col">Value</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {slices.map((slice) => (
            <tr key={slice.label}>
              <td>{slice.label}</td>
              <td>{slice.value}</td>
              <td>{((slice.value / total) * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
