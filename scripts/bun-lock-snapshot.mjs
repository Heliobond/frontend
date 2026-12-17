#!/usr/bin/env node
// Builds a GitHub dependency-submission snapshot from bun.lock so the dependency
// graph (dependency review, Dependabot alerts, SBOM) sees the resolved tree.
// Usage: node scripts/bun-lock-snapshot.mjs [bun.lock] > snapshot.json
// Requires GITHUB_SHA, GITHUB_REF, GITHUB_RUN_ID and GITHUB_WORKFLOW in CI.

import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** Extract `name@version` of every entry in the `packages` section of a bun.lock. */
export function parseBunLockPackages(text) {
  const start = text.indexOf('"packages": {')
  if (start === -1) throw new Error('bun.lock has no "packages" section')
  const seen = new Map()
  // Entries look like:  "key": ["name@version", "", {...}, "sha512-..."],
  const re = /^\s{4}"[^"]+":\s*\["((?:@[^/"]+\/)?[^@"]+)@([^"]+)"/gm
  re.lastIndex = start
  let m
  while ((m = re.exec(text))) {
    const [, name, version] = m
    // Skip non-registry resolutions (workspace:, github:, file:, link:, npm: aliases).
    if (/^(workspace|github|git|file|link|npm):/.test(version)) continue
    seen.set(`${name}@${version}`, { name, version })
  }
  return [...seen.values()].sort((a, b) =>
    a.name === b.name ? a.version.localeCompare(b.version) : a.name.localeCompare(b.name),
  )
}

export function toPurl({ name, version }) {
  // Scoped names: pkg:npm/%40scope/name@version
  const encoded = name.startsWith('@') ? `%40${name.slice(1)}` : name
  return `pkg:npm/${encoded}@${version}`
}

export function buildSnapshot(packages, env = process.env) {
  const resolved = {}
  for (const p of packages) {
    const purl = toPurl(p)
    resolved[`${p.name}@${p.version}`] = { package_url: purl }
  }
  return {
    version: 0,
    sha: env.GITHUB_SHA,
    ref: env.GITHUB_REF,
    job: {
      correlator: `${env.GITHUB_WORKFLOW ?? 'bun-lock-snapshot'}_bun-lock`,
      id: String(env.GITHUB_RUN_ID ?? '0'),
    },
    detector: {
      name: 'bun-lock-snapshot',
      version: '1.0.0',
      url: 'https://github.com/Heliobond/frontend',
    },
    scanned: new Date().toISOString(),
    manifests: {
      'bun.lock': {
        name: 'bun.lock',
        file: { source_location: 'bun.lock' },
        resolved,
      },
    },
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2] ?? 'bun.lock'
  const packages = parseBunLockPackages(readFileSync(file, 'utf8'))
  if (packages.length === 0) throw new Error(`no packages parsed from ${file}`)
  process.stdout.write(JSON.stringify(buildSnapshot(packages), null, 2) + '\n')
}
