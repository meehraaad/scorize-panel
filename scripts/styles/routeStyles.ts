import { readFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import postcss from 'postcss';
import { normalizePath, type Plugin } from 'vite';
import { orderUtilities } from './orderedUtilities.ts';

const AREAS = {
  academy: ['services'],
  case: ['applications', 'contract', 'documents', 'writing'],
  home: ['home'],
  staff: ['finance', 'hr', 'sales', 'supervisor'],
} as const;
type Area = keyof typeof AREAS;
const areaNames = Object.keys(AREAS) as Area[];

// These widgets are part of the shell even though the feature owns their code.
const SHELL = [
  'src/features/finance/ratesBubble.tsx',
  'src/features/hr/me/MeTabs.tsx',
  'src/features/sales/components/HeaderCustomerSearch.tsx',
];
const EXCLUDED = ['src/**/*.test.*', 'src/mocks/**', 'src/test/**'];
const pathsOf = (area: Area) => AREAS[area].map((feature) => `src/features/${feature}/**/*.tsx`);

const scan = (base: string, include: string[], exclude: string[]) =>
  new Scanner({
    sources: [
      ...include.map((pattern) => ({ base, pattern, negated: false })),
      ...exclude.map((pattern) => ({ base, pattern, negated: true })),
    ],
  }).scan();

/** Generate the utilities once. Shared selectors occur only once, and named layers retain their
 * order relative to utilities loaded later with their feature. */
async function splitStyles(code: string, entry: string, root: string) {
  const sources = scan(
    root,
    ['src/**/*', 'index.html'],
    [...EXCLUDED, ...areaNames.flatMap(pathsOf)],
  );
  const owners = new Map<string, Area | null>(
    [...sources, ...scan(root, SHELL, [])].map((value) => [value, null]),
  );
  for (const area of areaNames) {
    for (const candidate of scan(root, pathsOf(area), [...EXCLUDED, ...SHELL])) {
      owners.set(candidate, owners.has(candidate) ? null : area);
    }
  }

  const compiler = await compile(code, {
    base: dirname(entry),
    onDependency: () => undefined,
    shouldRewriteUrls: true,
  });
  const css = postcss.parse(compiler.build([...owners.keys()]), { from: entry });
  const utilities = css.nodes.find(
    (node) =>
      node.type === 'atrule' && node.name === 'layer' && node.params === 'utilities' && node.nodes,
  );
  if (!utilities || utilities.type !== 'atrule' || !utilities.nodes)
    throw new Error('Tailwind utility layer is missing');

  return { css, ...orderUtilities(utilities, utilities.nodes, owners, areaNames) };
}

export function routeStyles(root: string): Plugin {
  const entry = normalizePath(resolve(root, 'src/styles/index.css'));
  const asset = (area: Area) => normalizePath(resolve(dirname(entry), `route-${area}.css`));
  let styles: ReturnType<typeof splitStyles> | undefined;
  const sheets = () =>
    (styles ??= readFile(entry, 'utf8').then((code) => splitStyles(code, entry, root)));
  return {
    name: 'panel-route-styles',
    apply: 'build',
    enforce: 'pre',
    resolveId(id) {
      return areaNames.some((area) => asset(area) === id) ? id : undefined;
    },
    load(id) {
      const area = areaNames.find((name) => asset(name) === id);
      return area && sheets().then((output) => output.deferred.get(area)?.toString());
    },
    async transform(code, id) {
      if (id === entry) {
        return { code: (await sheets()).css.toString(), map: null };
      }
      const file = normalizePath(relative(root, id));
      if (!file.endsWith('.tsx') || file.endsWith('.test.tsx') || SHELL.includes(file)) return;
      const area = areaNames.find((name) =>
        AREAS[name].some((feature) => file.startsWith(`src/features/${feature}/`)),
      );
      if (!area) return;
      const { candidates } = await sheets();
      const used = new Scanner({}).scanFiles([{ content: code, extension: 'tsx' }]);
      if (!used.some((candidate) => candidates.get(candidate) === area)) return;
      // Styles follow their components, including when a component is used in another panel.
      return { code: `${code}\nimport ${JSON.stringify(asset(area))};\n`, map: null };
    },
  };
}
