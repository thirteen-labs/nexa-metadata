/**
 * §31 Compare metadata — duplicate detection.
 */
export interface CompareResult {
  field: string;
  a: any;
  b: any;
  same: boolean;
}

/** Order-independent deep equality for plain metadata objects/arrays. */
export function deepEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  if (typeof a === "object") {
    const ak = Object.keys(a).sort();
    const bk = Object.keys(b).sort();
    if (ak.length !== bk.length || ak.some((k, i) => k !== bk[i])) return false;
    return ak.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

export function compare(a: Record<string, any>, b: Record<string, any>, fields?: string[]): CompareResult[] {
  const keys = fields ?? Array.from(new Set([...Object.keys(a), ...Object.keys(b)]));
  return keys.map(field => {
    const av = (a as any)[field];
    const bv = (b as any)[field];
    return { field, a: av, b: bv, same: deepEqual(av, bv) };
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
