// Only allow redirects to paths on this site. Rejects full URLs and protocol-relative
// tricks like "//evil.com" or "/\evil.com" that browsers treat as another site.
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
