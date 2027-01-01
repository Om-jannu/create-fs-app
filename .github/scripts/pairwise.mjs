/**
 * Deterministic pairwise (2-way) covering set of stacks.
 *
 * A stack is `{ key, parts: { <slot>: <part name>, ... } }`. Two parts "make a pair" when
 * they sit in different slots of the same stack. `pairwise()` returns a subset of the stacks
 * in which every pair that occurs in the input occurs at least once.
 *
 * Greedy: sort by key, repeatedly take the stack that covers the most pairs not covered yet
 * (ties go to the smaller key), then drop stacks that became redundant. The same input always
 * gives the same output, so a pull request re-run tests the same stacks.
 */

/** All `slot=part|slot=part` pair ids of one stack, slots in alphabetical order. */
export function pairsOf(stack) {
  const entries = Object.entries(stack.parts).sort(([a], [b]) => a.localeCompare(b));
  const pairs = [];
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      pairs.push(`${entries[i][0]}=${entries[i][1]}|${entries[j][0]}=${entries[j][1]}`);
    }
  }
  return pairs;
}

/** Pairs that occur in `stacks` but in none of `selected`. */
export function uncoveredPairs(stacks, selected) {
  const covered = new Set(selected.flatMap(pairsOf));
  return [...new Set(stacks.flatMap(pairsOf))].filter((pair) => !covered.has(pair)).sort();
}

/**
 * @param {{ key: string, parts: Record<string, string> }[]} stacks
 * @returns {{ key: string, parts: Record<string, string> }[]} covering subset, sorted by key
 */
export function pairwise(stacks) {
  const sorted = [...stacks].sort((a, b) => a.key.localeCompare(b.key));
  const uncovered = new Set(sorted.flatMap(pairsOf));
  const pairs = new Map(sorted.map((stack) => [stack.key, pairsOf(stack)]));
  const chosen = [];
  while (uncovered.size > 0) {
    let best = null;
    let bestGain = 0;
    for (const stack of sorted) {
      const gain = pairs.get(stack.key).filter((pair) => uncovered.has(pair)).length;
      if (gain > bestGain) {
        best = stack;
        bestGain = gain;
      }
    }
    chosen.push(best);
    for (const pair of pairs.get(best.key)) uncovered.delete(pair);
  }
  // Drop a stack when the others already cover all of its pairs (latest picks first).
  for (const stack of [...chosen].reverse()) {
    const others = chosen.filter((other) => other !== stack);
    const covered = new Set(others.flatMap((other) => pairs.get(other.key)));
    if (pairs.get(stack.key).every((pair) => covered.has(pair))) chosen.splice(chosen.indexOf(stack), 1);
  }
  return chosen.sort((a, b) => a.key.localeCompare(b.key));
}
