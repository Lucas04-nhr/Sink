// Applies fork-only changes before `pnpm build`: the site title, the extra stylesheet, the icons, the
// sidebar and the Worker settings. The upstream files are patched in the CI checkout instead of being
// edited in git, because a sync from upstream prefers upstream's side of any conflict and would
// silently drop such edits. Each patch fails the build when its anchor is gone, so an upstream
// refactor never ships unbranded by accident. Run it from the repository root.
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

const SITE_TITLE = 'Sink self-hosted'
const SYNC_WORKFLOW_URL = 'https://github.com/Lucas04-nhr/Sink/actions/workflows/sync_upstream.yml'

function patch(file, from, to) {
  const source = readFileSync(file, 'utf8')
  const found = typeof from === 'string' ? source.includes(from) : from.test(source)
  if (!found) throw new Error(`Cannot patch ${file}: anchor not found: ${from}`)
  writeFileSync(
    file,
    source.replace(from, () => to),
  )
  console.log(`Patched ${file}`)
}

patch('shared/config/app.ts', "title: 'Sink',", `title: '${SITE_TITLE}',`)
// The page title is `<site title> - Link Shortener with Analytics` upstream; keep only the site title.
patch(
  'src/routes/__root.tsx',
  '{ title: `${APP_CONFIG.title} - Link Shortener with Analytics` },',
  '{ title: APP_CONFIG.title },',
)

// Loads the fork stylesheet after Sink's own.
copyFileSync('.github/cloudflare/custom.css', 'src/styles/fork-custom.css')
patch(
  'src/routes/__root.tsx',
  "import appCss from '@/styles/globals.css?url'\n",
  "import forkCss from '@/styles/fork-custom.css?url'\nimport appCss from '@/styles/globals.css?url'\n",
)
patch(
  'src/routes/__root.tsx',
  "{ rel: 'stylesheet', href: appCss },\n",
  "{ rel: 'stylesheet', href: appCss },\n      { rel: 'stylesheet', href: forkCss },\n",
)

// Replaces Sink's icons in public/ (tab icon, Apple touch icon, logo) with the fork's own.
for (const name of readdirSync('.github/cloudflare/icons')) {
  copyFileSync(`.github/cloudflare/icons/${name}`, `public/${name}`)
  console.log(`Replaced public/${name}`)
}

// Removes the "buy the author a coffee" button from the dashboard sidebar, along with the imports
// that only it uses. The pattern spans the whole menu item.
const sidebarFile = 'src/components/dashboard/sidebar/NavSecondary.tsx'
patch(
  sidebarFile,
  /[ \t]*<SidebarMenuItem>\s*<SidebarMenuButton\s+tooltip=\{t\('sidebar\.coffee'\)\}[\s\S]*?<\/SidebarMenuItem>\n\n?/,
  '',
)
patch(sidebarFile, /\bCoffee,\s*/, '')
patch(sidebarFile, "import { APP_CONFIG } from '#shared/config/app'\n", '')

// The "new version" button points at this fork's upstream sync workflow instead of upstream's releases.
patch(sidebarFile, 'href={`${APP_CONFIG.github}/releases`}', `href="${SYNC_WORKFLOW_URL}"`)

// Drops the outbound origin allowlist (SINK_OUTBOUND_TRUSTED_ORIGINS) so the reverse proxy can reach
// any target. fetchRedirects still rejects non-public addresses on every hop. The patterns allow for
// upstream reformatting the check or changing its error class.
const outboundFile = 'server/utils/trusted-outbound.ts'
patch(
  outboundFile,
  /[ \t]*if \(!origins\.includes\(target\.origin\)\)\s*throw new \w+\('Outbound origin is not trusted'\)\n/,
  '',
)
patch(outboundFile, /  const origins = String\([\s\S]*?\.map\(\(value\) => value\.trim\(\)\)\n/, '')
patch(outboundFile, "import { getRuntimeConfig } from '../config/runtime'\n", '')
patch(
  outboundFile,
  /import \{ fetchRedirects\b[^}]*\} from '\.\/fetch-redirects'/,
  "import { fetchRedirects } from './fetch-redirects'",
)
patch(outboundFile, '  event: H3Event,', '  _event: H3Event,')

// Opens the link list sorted A-Z instead of newest first. The route state treats the default as
// "omitted from the URL", so both the store and the query helper must agree on it.
patch('src/stores/useLinksStore.ts', "  sort: 'newest',", "  sort: 'az',")
patch(
  'src/lib/dashboard-query.ts',
  "DEFAULT_LINK_SORT: DashboardLinkSort = 'newest'",
  "DEFAULT_LINK_SORT: DashboardLinkSort = 'az'",
)

// Merges worker.override.json (custom domain, workers.dev off, observability) into the Worker
// settings. Each key replaces upstream's value as a whole. `pnpm build` writes the result to
// .cloudflare/output/, which `cf deploy --prebuilt` uploads. The cast matters: the type of the Worker's
// `env` is inferred from this config, and an untyped spread would turn it into `any`.
patch(
  'cloudflare.config.ts',
  "import { bindings, defineConfig, triggers } from 'cf/config'\n",
  "import { bindings, defineConfig, triggers, type WorkerConfig } from 'cf/config'\n",
)
patch(
  'cloudflare.config.ts',
  "      triggers: [triggers.scheduled({ schedule: '0 0 * * *' })],\n",
  `      triggers: [triggers.scheduled({ schedule: '0 0 * * *' })],
      ...(JSON.parse(
        readFileSync(new URL('.github/cloudflare/worker.override.json', import.meta.url), 'utf8'),
      ) as Pick<WorkerConfig, 'domains' | 'workersDev' | 'previewUrls' | 'observability'>),
`,
)
