import postcss, { type AtRule, type ChildNode } from 'postcss';

function candidateOf(selector: string) {
  return selector.startsWith('.')
    ? selector
        .slice(1)
        .replace(/\\([0-9a-f]{1,6})\s?|\\(.)/gi, (_, hex: string | undefined, char: string) =>
          hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : char,
        )
    : '';
}

function* rulesOf(
  nodes: ChildNode[],
  parents: AtRule[] = [],
): Generator<{
  rule: ChildNode;
  parents: AtRule[];
}> {
  for (const rule of nodes) {
    if (
      rule.type === 'atrule' &&
      rule.nodes &&
      ['media', 'supports', 'container'].includes(rule.name)
    ) {
      yield* rulesOf(rule.nodes, [...parents, rule]);
    } else {
      yield { rule, parents };
    }
  }
}

function appendRule(target: AtRule, rule: ChildNode, parents: AtRule[]) {
  for (const parent of parents) {
    const last = target.last;
    if (last?.type === 'atrule' && last.name === parent.name && last.params === parent.params) {
      target = last;
    } else {
      const wrapper = postcss.atRule({ name: parent.name, params: parent.params });
      target.append(wrapper);
      target = wrapper;
    }
  }
  target.append(rule.clone());
}

function isImportant(rule: ChildNode): boolean {
  if (rule.type !== 'rule' && rule.type !== 'atrule') return false;
  let found = false;
  rule.walkDecls((decl) => {
    if (decl.important) {
      found = true;
      return false;
    }
  });
  return found;
}

/** Keep the order of Tailwind's utilities across the shell and deferred sheets. */
export function orderUtilities<Area extends string>(
  utilities: AtRule,
  children: ChildNode[],
  owners: ReadonlyMap<string, Area | null>,
  areas: Area[],
) {
  const deferred = new Map(
    areas.map((area) => [area, postcss.atRule({ name: 'layer', params: 'utilities' })]),
  );
  const candidates = new Map<string, Area>();
  const order = ['priority'];
  const priority = postcss.atRule({ name: 'layer', params: order[0] });
  const rules = [...children];
  utilities.removeAll();
  let active: ReturnType<typeof postcss.atRule> | undefined;
  let previous: Area | null = null;
  for (const { rule, parents } of rulesOf(rules)) {
    if (isImportant(rule)) {
      // Important styles keep their source order in a single layer. CSS reverses layer precedence
      // for important declarations, so this layer is declared first.
      appendRule(priority, rule, parents);
      continue;
    }
    const candidate = rule.type === 'rule' ? candidateOf(rule.selector) : '';
    const area = owners.get(candidate) ?? null;
    if (area) candidates.set(candidate, area);
    if (!active || previous !== area) {
      const layer = `u${order.length.toString(36)}`;
      order.push(layer);
      const target = (area && deferred.get(area)) || utilities;
      active = postcss.atRule({ name: 'layer', params: layer });
      target.append(active);
      previous = area;
    }
    appendRule(active, rule, parents);
  }
  utilities.prepend(priority);
  utilities.prepend(postcss.atRule({ name: 'layer', params: order.join(',') }));
  return { deferred, candidates };
}
