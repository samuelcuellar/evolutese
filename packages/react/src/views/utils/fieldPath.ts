export function buildPath(parent: string | undefined, child: string) {
  return parent ? `${parent}.${child}` : child;
}

export function getValueByPath<T = any>(source: any, path?: string): T | undefined {
  if (!path) return source;
  const normalized = path.replace(/\[(\d+)\]/g, ".$1");
  return normalized.split(".").reduce<any>((acc, segment) => {
    if (!segment.length) return acc;
    if (acc == null) return undefined;
    return acc[segment as keyof typeof acc];
  }, source);
}
