import Link from "next/link";

export type Crumb = { label: string; href?: string };

// "You are here" trail: หน้าแรก / … / current page. The last item is the current page (not a link).
export default function Breadcrumb({ items, className = "" }: { items: Crumb[]; className?: string }) {
  const trail: Crumb[] = [{ label: "หน้าแรก", href: "/" }, ...items];
  return (
    <nav aria-label="เส้นทาง" className={`text-sm text-fg-muted ${className}`}>
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-x-2">
              {last || !c.href ? (
                <span aria-current={last ? "page" : undefined} className={last ? "font-medium text-fg" : undefined}>
                  {c.label}
                </span>
              ) : (
                <Link href={c.href} className="inline-flex min-h-11 items-center hover:text-fg hover:underline md:min-h-6">
                  {c.label}
                </Link>
              )}
              {!last && <span aria-hidden="true">/</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
