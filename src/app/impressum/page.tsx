import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLegal, legal } from "@/lib/legal";

export const metadata = { title: "DayFlow — Impressum" };

export default function ImpressumPage() {
  if (!hasLegal) notFound();
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-3">
      <h1 className="text-2xl font-bold">Impressum</h1>
      <p className="whitespace-pre-line text-slate-600">{`${legal.name}\n${legal.address}\n${legal.email}`}</p>
      <Link href="/" className="text-sm text-indigo-600 underline">DayFlow</Link>
    </main>
  );
}
