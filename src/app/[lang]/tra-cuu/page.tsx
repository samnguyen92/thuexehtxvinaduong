import type { Metadata } from "next";
import { dict, isLocale } from "@/i18n";
import { LookupForm } from "./lookup-form";

export async function generateMetadata({ params }: PageProps<"/[lang]/tra-cuu">): Promise<Metadata> {
  const { lang } = await params;
  return { title: dict(isLocale(lang) ? lang : "vi").lookup.metaTitle };
}

export default async function LookupPage({ params }: PageProps<"/[lang]/tra-cuu">) {
  const { lang } = await params;
  const t = dict(isLocale(lang) ? lang : "vi").lookup;
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-2xl border bg-background p-6">
        <h1 className="font-heading text-2xl font-bold">{t.title}</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">{t.intro}</p>
        <LookupForm />
      </div>
    </main>
  );
}
