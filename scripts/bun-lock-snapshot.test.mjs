import { describe, expect, test } from 'bun:test'
import { buildSnapshot, parseBunLockPackages, toPurl } from './bun-lock-snapshot.mjs'

const LOCK = `{
  "lockfileVersion": 1,
  "packages": {
    "@adobe/css-tools": ["@adobe/css-tools@4.5.0", "", {}, "sha512-aaa"],

    "next": ["next@16.4.2", "", { "dependencies": {} }, "sha512-bbb"],

    "local": ["local@workspace:packages/local"],
  }
}`

describe('bun-lock-snapshot', () => {
  test('parses scoped and unscoped registry packages and skips workspace entries', () => {
    expect(parseBunLockPackages(LOCK)).toEqual([
      { name: '@adobe/css-tools', version: '4.5.0' },
      { name: 'next', version: '16.4.2' },
    ])
  })

  test('maps packages to npm purls with an encoded scope', () => {
    expect(toPurl({ name: '@adobe/css-tools', version: '4.5.0' })).toBe(
      'pkg:npm/%40adobe/css-tools@4.5.0',
    )
    expect(toPurl({ name: 'next', version: '16.4.2' })).toBe('pkg:npm/next@16.4.2')
  })

  test('builds a snapshot with the resolved versions', () => {
    const snap = buildSnapshot(parseBunLockPackages(LOCK), {
      GITHUB_SHA: 'abc',
      GITHUB_REF: 'refs/heads/main',
      GITHUB_RUN_ID: '1',
    })
    expect(snap.manifests['bun.lock'].resolved['next@16.4.2'].package_url).toBe(
      'pkg:npm/next@16.4.2',
    )
  })

  test('fails loudly when there is no packages section', () => {
    expect(() => parseBunLockPackages('{}')).toThrow('bun.lock has no "packages" section')
  })
})
