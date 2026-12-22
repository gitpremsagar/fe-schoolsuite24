import Link from "next/link";

export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-muted/30 px-4 py-10">
      <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border bg-card p-6 md:p-10 [&_a]:underline [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-sm [&_p]:leading-relaxed [&_section]:space-y-2 [&_ul]:space-y-1 [&_ul]:text-sm">
        <div>
          <Link href="/" className="text-sm text-muted-foreground underline">
            ← Back
          </Link>
          <h1 className="mt-3 text-3xl font-semibold">{title}</h1>
          <p className="text-sm text-muted-foreground">Last updated: {updated}</p>
        </div>
        {children}
        <p className="border-t pt-4 text-xs text-muted-foreground">
          <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link> ·{" "}
          <Link href="/data-deletion">Data deletion</Link>
        </p>
      </article>
    </div>
  );
}
