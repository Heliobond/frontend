import { useState, type ButtonHTMLAttributes, type ReactNode, type Ref } from 'react'

/**
 * Heliobond Tag — a selectable filter/category pill. Selected state uses a solar-tint fill paired with an ink label (color never alone).
 */
export interface TagProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Whether the tag pill is currently selected/active. Defaults to false. */
  selected?: boolean
  /** Tag text label or content. */
  children: ReactNode
  /** Optional ref forwarded to the underlying button element. */
  ref?: Ref<HTMLButtonElement>
}

export function Tag({ selected = false, onClick, children, style, ref, ...rest }: TagProps) {
  const [hover, setHover] = useState(false)
  const interactive = typeof onClick === 'function'
  return (
    <button
      ref={ref}
      type="button"
      className="hb-tag"
      aria-pressed={interactive ? selected : undefined}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        height: 34,
        padding: '0 14px',
        fontFamily: 'var(--font-body)',
        fontWeight: 500,
        fontSize: 'var(--type-small)',
        color: selected ? 'var(--ink-strong, #1a1a1a)' : 'var(--ink)',
        background: selected
          ? 'var(--solar-12)'
          : hover && interactive
            ? 'var(--ink-06)'
            : 'transparent',
        border: selected ? '1px solid var(--solar-strong, #0b6e45)' : '1px solid var(--ink-12)',
        borderRadius: 'var(--radius-pill)',
        cursor: interactive ? 'pointer' : 'default',
        transition: 'background var(--dur-press) var(--ease-out)',
        whiteSpace: 'nowrap',
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  )
}
