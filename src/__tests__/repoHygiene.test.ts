/**
 * Repo-hygiene guard (#653). Editor swap files and one-off PR write-ups used to be
 * committed at the root; they clutter the tree and show up in Prettier and search
 * results. This test fails the build if they come back.
 */
import { describe, it, expect } from '@/test/bun'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { DEV_ROUTES } from '../lib/devRoutes'
import { ROUTES } from '../lib/routeMetadata'

const ROOT = path.resolve(__dirname, '..', '..')
const SWAP = /\.(swp|swo|swn)$/

/** Only the top level plus one level of dirs — swap files never live deeper. */
function walk(dir: string, depth = 1): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === 'node_modules' || entry === '.git' || entry === '.next') return []
    const full = path.join(dir, entry)
    if (!statSync(full).isDirectory()) return [full]
    return depth > 0 ? walk(full, depth - 1) : []
  })
}

const tracked = walk(ROOT).map((file) => path.relative(ROOT, file))

describe('repo hygiene (#653)', () => {
  it('has no committed editor swap/backup files', () => {
    expect(tracked.filter((file) => SWAP.test(file))).toEqual([])
  })

  it('ignores swap/backup patterns in .gitignore', () => {
    const gitignore = readFileSync(path.join(ROOT, '.gitignore'), 'utf8')
    for (const pattern of ['*.swp', '*.swo', '*~']) expect(gitignore).toContain(pattern)
  })

  it('has no leftover single-PR write-ups at the root', () => {
    const leftovers = [
      'PR_DESCRIPTION.md',
      'pr-description.md',
      'IMPLEMENTATION_SUMMARY.md',
    ].filter((name) => existsSync(path.join(ROOT, name)))
    expect(leftovers).toEqual([])
  })

  it('does not track .vscode/ settings that .gitignore also lists', () => {
    const gitignore = readFileSync(path.join(ROOT, '.gitignore'), 'utf8')
    expect(gitignore).toContain('.vscode/')
    expect(gitignore).not.toContain('!.vscode/settings.json')
  })
})

// Check facts derived from the repository. Leave prose and layout to review.
describe('README accuracy (#659)', () => {
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8')

  it('lists every locale in the message catalog', () => {
    for (const file of readdirSync(path.join(ROOT, 'messages'))) {
      expect(readme).toContain(file)
    }
  })

  it('resolves local Markdown images relative to the repository root', () => {
    for (const [, file] of readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
      if (!file.startsWith('https://')) expect(existsSync(path.resolve(ROOT, file))).toBe(true)
    }
  })

  it('lists every route segment that src/app renders', () => {
    const routes = [
      ...ROUTES.map((r) => r.path),
      '/project/[id]', // resolves its own metadata per record
      ...DEV_ROUTES,
    ]
    for (const route of routes) {
      if (route === '/') continue // the README calls it "the landing hero"
      expect(readme).toContain(route)
    }
  })

  it('does not document a demo-mode flag that the source does not read (#873)', () => {
    const apiReference = readFileSync(path.join(ROOT, 'API_REFERENCE.md'), 'utf8')
    const envExample = readFileSync(path.join(ROOT, '.env.example'), 'utf8')

    expect(readme).not.toContain('NEXT_PUBLIC_DEMO_MODE')
    expect(apiReference).not.toContain('NEXT_PUBLIC_DEMO_MODE')
    expect(envExample).not.toContain('NEXT_PUBLIC_DEMO_MODE')
  })
})

/**
 * CONTRIBUTING.md and the PR template drifted from the repo too (#725): they
 * described an opt-in Husky hook that actually installs itself, CI jobs that
 * don't exist, two locales instead of five, and none of the test:coverage /
 * test:e2e:* commands. These checks fail when the docs go stale again.
 */
describe('contributor docs accuracy (#725)', () => {
  const contributing = readFileSync(path.join(ROOT, 'CONTRIBUTING.md'), 'utf8')
  const prTemplate = readFileSync(path.join(ROOT, '.github/PULL_REQUEST_TEMPLATE.md'), 'utf8')
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const preCommit = readFileSync(path.join(ROOT, '.husky/pre-commit'), 'utf8')
  const ci = readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8')

  it('lists every shipped locale catalog', () => {
    for (const file of readdirSync(path.join(ROOT, 'messages'))) {
      expect(contributing).toContain(file)
      expect(prTemplate).toContain(file)
    }
  })

  it('lists the application checks defined in CI', () => {
    for (const job of ['build', 'unit tests + coverage', 'typecheck + lint', 'e2e (playwright)']) {
      expect(contributing).toContain(job)
      expect(ci).toContain('name: ' + job)
    }
  })

  it('describes the hook that is actually installed', () => {
    // .husky/pre-commit runs lint-staged and typecheck — no tests.
    expect(preCommit).toContain('lint-staged')
    expect(preCommit).toContain('typecheck')
    expect(preCommit).not.toContain('run test')

    expect(contributing).toContain('bunx lint-staged')
    expect(contributing).toContain('HUSKY=0')
    expect(contributing).toContain('--no-verify')
  })

  it('documents every test command that exists', () => {
    for (const script of ['test:coverage', 'test:e2e:production', 'test:e2e:chain']) {
      expect(pkg.scripts[script]).toBeDefined()
      expect(contributing).toContain(`bun run ${script}`)
    }
  })

  for (const file of ['README.md', 'CONTRIBUTING.md', '.github/PULL_REQUEST_TEMPLATE.md']) {
    it(`${file} references only existing Bun scripts`, () => {
      const doc = readFileSync(path.join(ROOT, file), 'utf8')
      for (const [, script] of doc.matchAll(/\bbun run ([\w:-]+)/g)) {
        expect(Object.keys(pkg.scripts)).toContain(script)
      }
    })
  }
})

/**
 * Bun version parity (#790). Pinned versions drifted across package.json,
 * README, CONTRIBUTING, and GitHub Actions workflows, causing local/CI lockfile
 * divergence. These checks ensure the version is single-sourced from package.json
 * and all workflows reference it via bun-version-file.
 */
describe('bun version parity (#790)', () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8')
  const contributing = readFileSync(path.join(ROOT, 'CONTRIBUTING.md'), 'utf8')
  const ci = readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8')
  const e2eChain = readFileSync(path.join(ROOT, '.github/workflows/e2e-chain.yml'), 'utf8')

  it('declares the canonical bun version in packageManager', () => {
    expect(pkg.packageManager).toMatch(/^bun@\d+\.\d+\.\d+$/)
    const version = pkg.packageManager.replace('bun@', '')

    for (const doc of [readme, contributing]) {
      const plain = doc.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '')
      const versions = [...plain.matchAll(/\bbun\s+v?(\d+\.\d+\.\d+)\b/gi)]
      expect([...new Set(versions.map((match) => match[1]))]).toEqual([version])
    }
  })

  it('uses bun-version-file: package.json in all workflow setup-bun steps', () => {
    // Neither workflow should hard-code BUN_VERSION or bun-version strings
    expect(ci).not.toContain('BUN_VERSION:')
    expect(ci).not.toMatch(/bun-version:\s*['"]?\d+\.\d+/i)
    expect(e2eChain).not.toMatch(/bun-version:\s*['"]?\d+\.\d+/i)

    // Every oven-sh/setup-bun step must specify bun-version-file: package.json
    const ciSetupBunCount = (ci.match(/uses:\s*oven-sh\/setup-bun@[0-9a-f]{40}/g) || []).length
    const ciVersionFileCount = (ci.match(/bun-version-file:\s*package\.json/g) || []).length
    expect(ciSetupBunCount).toBeGreaterThan(0)
    expect(ciVersionFileCount).toBe(ciSetupBunCount)

    const e2eSetupBunCount = (e2eChain.match(/uses:\s*oven-sh\/setup-bun@[0-9a-f]{40}/g) || [])
      .length
    const e2eVersionFileCount = (e2eChain.match(/bun-version-file:\s*package\.json/g) || []).length
    expect(e2eSetupBunCount).toBe(1)
    expect(e2eVersionFileCount).toBe(e2eSetupBunCount)
  })
})

/**
 * GitHub Actions hardening (#916). A tag or branch ref can be retargeted by the
 * publisher that owns it, so CI must only ever run code from an immutable commit:
 * every `uses:` is pinned to a full SHA (with the release it corresponds to in a
 * trailing comment for Dependabot), no workflow hands out token permissions up
 * front, and no checkout leaves the workflow credential in `.git/config`.
 */
describe('GitHub Actions hardening (#916)', () => {
  const dir = path.join(ROOT, '.github', 'workflows')
  const workflows = readdirSync(dir)
    .filter((file) => file.endsWith('.yml'))
    .map(
      (file) =>
        [
          file,
          readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').split('\n'),
        ] as const,
    )

  it('pins every action to a full commit SHA and names its release', () => {
    const unpinned = workflows.flatMap(([file, lines]) =>
      lines
        .filter((line) => line.includes('uses: '))
        .filter((line) => !/uses: [\w./-]+@[0-9a-f]{40} # \S+/.test(line))
        .map((line) => `${file}: ${line.trim()}`),
    )
    expect(unpinned).toEqual([])
  })

  it('gives every workflow an empty default token permission set', () => {
    const inherited = workflows
      .filter(([, lines]) => lines.filter((line) => /^permissions: \{\}$/.test(line)).length !== 1)
      .map(([file]) => file)
    expect(inherited).toEqual([])
  })

  it('stops every checkout from persisting the workflow credential', () => {
    const missing = workflows.flatMap(([file, lines]) =>
      lines
        .map((line, i) => (/(^|\s)uses: actions\/checkout@/.test(line) ? i : -1))
        .filter((i) => i >= 0)
        .filter((i) =>
          lines.slice(i, i + 8).every((next) => !/persist-credentials: false/.test(next)),
        )
        .map((i) => `${file}:${i + 1}`),
    )
    expect(missing).toEqual([])
  })
})
