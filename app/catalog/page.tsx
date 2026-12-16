import Link from "next/link";
import { Suspense } from "react";
import { CategoriesAdmin } from "@/components/catalog/CategoriesAdmin";
import { CountriesAdmin } from "@/components/catalog/CountriesAdmin";
import { RecipesAdmin } from "@/components/catalog/RecipesAdmin";
import { requireStaff } from "@/lib/server/staff";

export const metadata = { title: "Rayons, pays et recettes - Backoffice Marché de Yama" };

type SearchParams = Promise<{ section?: string | string[] }>;

const SECTIONS = [
  { value: "rayons", label: "Rayons" },
  { value: "pays", label: "Pays" },
  { value: "recettes", label: "Recettes" },
] as const;

export default function CataloguePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="px-4 py-6">
      <h1 className="mb-4 text-2xl font-bold">Rayons et recettes</h1>
      <Suspense fallback={<p className="text-black/60">Chargement…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const section = SECTIONS.find((s) => s.value === raw.section)?.value ?? "rayons";

  const staff = await requireStaff("/catalog");
  if (staff.status === "down") {
    return <p role="status" className="rounded-lg bg-black/5 p-3 text-sm">Service momentanément indisponible. Réessayez dans un instant.</p>;
  }

  if (!["admin", "catalog_manager"].includes(staff.user.role)) {
    return <p role="alert" className="rounded-lg bg-brand-red/10 p-3 text-sm text-brand-red">Votre rôle ne permet pas de gérer le catalogue.</p>;
  }

  return (
    <div className="space-y-4">
      <nav aria-label="Sections du catalogue" className="flex max-w-5xl flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <Link
            key={s.value}
            href={`/catalog?section=${s.value}`}
            aria-current={s.value === section ? "page" : undefined}
            className={`rounded-full border px-4 py-2 text-sm font-medium ${s.value === section ? "border-brand-green bg-brand-green text-white" : "border-black/20 bg-white"}`}
          >
            {s.label}
          </Link>
        ))}
      </nav>
      <Suspense key={section} fallback={<p className="text-black/60">Chargement…</p>}>
        <Section section={section} api={staff.api} />
      </Suspense>
    </div>
  );
}

async function Section({ section, api }: { section: (typeof SECTIONS)[number]["value"]; api: StaffApi }) {
  const failed = <p role="alert" className="rounded-lg bg-brand-red/10 p-3 text-sm text-brand-red">Chargement impossible. Réessayez.</p>;

  if (section === "recettes") {
    const [recipes, products, countries] = await Promise.all([
      api.GET("/api/v1/catalog/recipes").catch(() => null),
      allProducts(api).catch(() => null),
      api.GET("/api/v1/catalog/countries").catch(() => null),
    ]);
    return recipes?.data && products && countries?.data
      ? <div className="max-w-5xl"><RecipesAdmin recipes={recipes.data.data ?? []} products={products} countries={countries.data.data ?? []} /></div>
      : failed;
  }

  if (section === "pays") {
    const countries = await api.GET("/api/v1/catalog/countries").catch(() => null);
    return countries?.data ? <div className="max-w-5xl"><CountriesAdmin countries={countries.data.data ?? []} /></div> : failed;
  }

  const r = await api.GET("/api/v1/catalog/categories").catch(() => null);
  return r?.data ? <div className="max-w-5xl"><CategoriesAdmin categories={r.data.data ?? []} /></div> : failed;
}

type StaffApi = Extract<Awaited<ReturnType<typeof requireStaff>>, { status: "ok" }>["api"];

/** Tous les produits, page après page (l'API en donne 200 au plus) : chacun doit pouvoir devenir un ingrédient. */
async function allProducts(api: StaffApi) {
  const page = (number: number) => api.GET("/api/v1/catalog/products", { params: { query: { per_page: 200, page: number } } });
  const first = (await page(1)).data;
  if (!first) return null;

  const products = [...first.data];
  for (let number = 2; number <= (first.meta?.last_page ?? 1); number++) {
    const next = (await page(number)).data;
    if (!next) return null;
    products.push(...next.data);
  }

  return products;
}
