/**
 * §31 Compare metadata — duplicate detection.
 */
export interface CompareResult {
  field: string;
  a: any;
  b: any;
  same: boolean;
}

export function compare(a: Record<string, any>, b: Record<string, any>, fields?: string[]): CompareResult[] {
  const keys = fields ?? Array.from(new Set([...Object.keys(a), ...Object.keys(b)]));
  return keys.map(field => {
    const av = (a as any)[field];
    const bv = (b as any)[field];
    // Normalize via JSON for deep compare
    const same = JSON.stringify(av) === JSON.stringify(bv);
    return { field, a: av, b: bv, same };
  });
}

export function compareMetadata(a: any, b: any): { same: boolean; diffs: CompareResult[]; summary: string } {
  const flatA: any = { ...(a.common ?? {}), ...(a.audio ?? {}), ...(a.video ?? {}), ...(a.image ?? {}) };
  const flatB: any = { ...(b.common ?? {}), ...(b.audio ?? {}), ...(b.video ?? {}), ...(b.image ?? {}) };
  const diffs = compare(flatA, flatB);
  const same = diffs.every(d => d.same);
  const summary = same ? "identical" : `${diffs.filter(d => !d.same).length} fields differ`;
  return { same, diffs, summary };
}
