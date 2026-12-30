"use client";

import { SearchSelect } from "@/components/SearchSelect";
import { Btn } from "@/components/Btn";
import { useState, type FormEvent } from "react";
import { browserApi } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { formatMoney } from "@/lib/format";
import { danger, Feedback, field, ImageField, int, optional, primary, Pager, Section, str, useAction, usePaged } from "./shared";

type Recipe = components["schemas"]["Recipe"];
type Product = components["schemas"]["Product"];
type Row = { key: number; productId: string; quantity: string; optional: boolean };
type Country = components["schemas"]["Country"];
type Step = { key: number; title: string; text: string; minutes: string };

const UNIT: Record<string, string> = { piece: "pièces", kg: "grammes", g: "grammes", l: "millilitres" };
let nextKey = 1;

function IngredientRows({ rows, setRows, products }: { rows: Row[]; setRows: (r: Row[]) => void; products: Product[] }) {
  const unitOf = (id: string) => UNIT[products.find((p) => String(p.id) === id)?.sale_unit ?? "piece"];
  const patch = (key: number, change: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));

  return (
    <fieldset className="sm:col-span-2">
      <legend className="text-sm font-medium">Ingrédients</legend>
      <ul className="mt-1 space-y-2">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center gap-2">
            <SearchSelect aria-label="Produit" value={r.productId} onChange={(productId) => patch(r.key, { productId })} placeholder="Choisir un produit…" className="min-w-48 flex-1" options={products.map((p) => ({ value: String(p.id), label: p.name }))} />
            <input aria-label="Quantité" placeholder="Quantité" inputMode="numeric" value={r.quantity} onChange={(e) => patch(r.key, { quantity: e.target.value })} className={`${field} mt-0 w-24`} />
            <span className="text-xs text-black/60">{unitOf(r.productId)}</span>
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={r.optional} onChange={(e) => patch(r.key, { optional: e.target.checked })} /> Facultatif</label>
            <Btn type="button" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="text-xs text-brand-red underline">Retirer</Btn>
          </li>
        ))}
      </ul>
      <Btn type="button" onClick={() => setRows([...rows, { key: nextKey++, productId: "", quantity: "1", optional: false }])} className="mt-2 text-sm text-brand-green underline">+ Ajouter un ingrédient</Btn>
    </fieldset>
  );
}

function StepRows({ steps, setSteps }: { steps: Step[]; setSteps: (s: Step[]) => void }) {
  const patch = (key: number, change: Partial<Step>) => setSteps(steps.map((s) => (s.key === key ? { ...s, ...change } : s)));

  return (
    <fieldset className="sm:col-span-2">
      <legend className="text-sm font-medium">Étapes de préparation</legend>
      <ol className="mt-1 space-y-3">
        {steps.map((s, i) => (
          <li key={s.key} className="rounded-lg border border-black/10 p-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold">{i + 1}.</span>
              <input aria-label={`Titre de l'étape ${i + 1}`} placeholder="Titre" value={s.title} maxLength={160} onChange={(e) => patch(s.key, { title: e.target.value })} className={`${field} mt-0 min-w-40 flex-1`} />
              <input aria-label={`Durée de l'étape ${i + 1} en minutes`} placeholder="Minutes" inputMode="numeric" value={s.minutes} onChange={(e) => patch(s.key, { minutes: e.target.value })} className={`${field} mt-0 w-24`} />
              <Btn type="button" onClick={() => setSteps(steps.filter((x) => x.key !== s.key))} className="text-xs text-brand-red underline">Retirer</Btn>
            </div>
            <textarea aria-label={`Description de l'étape ${i + 1}`} placeholder="Description" rows={2} value={s.text} maxLength={2000} onChange={(e) => patch(s.key, { text: e.target.value })} className={field} />
          </li>
        ))}
      </ol>
      <Btn type="button" onClick={() => setSteps([...steps, { key: nextKey++, title: "", text: "", minutes: "" }])} className="mt-2 text-sm text-brand-green underline">+ Ajouter une étape</Btn>
    </fieldset>
  );
}

function RecipeForm({ recipe, products, countries, busy, submitLabel, onSubmit, onDelete }: {
  recipe?: Recipe; products: Product[]; countries: Country[]; busy: boolean; submitLabel: string;
  onSubmit: (body: components["schemas"]["RecipeInput"], reset: () => void) => void; onDelete?: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    (recipe?.items ?? []).map((i) => ({ key: nextKey++, productId: String(i.product_id), quantity: String(i.quantity), optional: i.is_optional ?? false })),
  );
  const [steps, setSteps] = useState<Step[]>(() =>
    (recipe?.steps ?? []).map((s) => ({ key: nextKey++, title: s.title, text: s.text, minutes: s.minutes == null ? "" : String(s.minutes) })),
  );
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const items = rows.filter((r) => r.productId !== "");

    if (items.some((r) => !/^[1-9]\d*$/.test(r.quantity))) return setError("Chaque quantité doit être un entier supérieur à 0.");
    const filled = steps.filter((s) => s.title.trim() !== "" || s.text.trim() !== "");
    if (filled.some((s) => s.title.trim() === "" || s.text.trim() === "")) return setError("Chaque étape doit avoir un titre et une description.");
    if (filled.some((s) => s.minutes !== "" && !/^\d+$/.test(s.minutes))) return setError("La durée d'une étape est un nombre entier de minutes.");
    setError(null);

    const duration = int(data, "duration");
    const servings = int(data, "servings");

    onSubmit(
      {
        name: str(data, "name"),
        slug: str(data, "slug"),
        icon: optional(data, "icon"),
        image_url: optional(data, "image"),
        position: Number.isNaN(int(data, "position")) ? 0 : int(data, "position"),
        is_active: data.get("active") === "on",
        is_popular: data.get("popular") === "on",
        country_id: str(data, "country") ? Number(str(data, "country")) : null,
        summary: optional(data, "summary"),
        difficulty: str(data, "difficulty") as "facile" | "moyen" | "difficile",
        duration_minutes: Number.isNaN(duration) ? null : duration,
        servings: Number.isNaN(servings) ? 4 : servings,
        video_url: optional(data, "video"),
        tip: optional(data, "tip"),
        steps: filled.map((s) => ({ title: s.title.trim(), text: s.text.trim(), minutes: s.minutes === "" ? null : Number(s.minutes) })),
        items: items.map((r) => ({ product_id: Number(r.productId), quantity: Number(r.quantity), is_optional: r.optional })),
      },
      () => { form.reset(); setRows([]); setSteps([]); },
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-medium">Nom<input name="name" required placeholder="Ex. Kèdjenou de poulet" defaultValue={recipe?.name} className={field} /></label>
      <label className="text-sm font-medium">Identifiant d&apos;URL<input name="slug" required placeholder="kedjenou-de-poulet" defaultValue={recipe?.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" className={field} /></label>
      <label className="text-sm font-medium">Icône (emoji)<input name="icon" placeholder="Ex. 🍗" maxLength={16} defaultValue={recipe?.icon ?? ""} className={field} /></label>
      <label className="text-sm font-medium">Position<input name="position" placeholder="0" inputMode="numeric" defaultValue={recipe?.position ?? 0} className={field} /></label>
      <ImageField name="image" defaultValue={recipe?.image_url} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={recipe?.is_active ?? true} /> Affichée sur la vitrine</label>
      <label className="text-sm font-medium">Pays
        <select name="country" defaultValue={recipe?.country_id ?? ""} className={field}>
          <option value="">Aucun</option>
          {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium">Difficulté
        <select name="difficulty" defaultValue={recipe?.difficulty ?? "facile"} className={field}>
          <option value="facile">Facile</option>
          <option value="moyen">Moyen</option>
          <option value="difficile">Difficile</option>
        </select>
      </label>
      <label className="text-sm font-medium">Durée totale (minutes)<input name="duration" inputMode="numeric" defaultValue={recipe?.duration_minutes ?? ""} className={field} /></label>
      <label className="text-sm font-medium">Nombre de personnes<input name="servings" inputMode="numeric" defaultValue={recipe?.servings ?? 4} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">Résumé<textarea name="summary" rows={2} maxLength={1000} defaultValue={recipe?.summary ?? ""} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">Vidéo (lien YouTube ou autre)<input name="video" type="url" defaultValue={recipe?.video_url ?? ""} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">Conseil<textarea name="tip" rows={2} maxLength={2000} defaultValue={recipe?.tip ?? ""} className={field} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="popular" defaultChecked={recipe?.is_popular ?? false} /> Recette populaire</label>
      <IngredientRows rows={rows} setRows={setRows} products={products} />
      <StepRows steps={steps} setSteps={setSteps} />
      {error && <p role="alert" className="text-sm text-brand-red sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <Btn type="submit" action="save" disabled={busy} className={primary}>{submitLabel}</Btn>
        {onDelete && <Btn type="button" disabled={busy} onClick={onDelete} className={danger}>Supprimer</Btn>}
      </div>
    </form>
  );
}

export function RecipesAdmin({ recipes, products, countries }: { recipes: Recipe[]; products: Product[]; countries: Country[] }) {
  const { run, busy, message } = useAction();
  const paged = usePaged(recipes);

  return (
    <div className="space-y-4">
      <Feedback message={message} />
      <ul className="space-y-2">
        {paged.visible.map((r) => (
          <li key={r.id} className="rounded-xl border border-black/10 bg-white">
            <details>
              <summary className="flex cursor-pointer flex-wrap justify-between gap-2 p-3 text-sm">
                <span className="font-medium"><span aria-hidden="true">{r.icon ?? "🍲"}</span> {r.name} {!r.is_active && <span className="ml-2 rounded-full bg-black/10 px-2 text-xs">Masquée</span>}</span>
                <span className="text-black/60">{r.items.length} ingrédients · {formatMoney(r.total_minor)}</span>
              </summary>
              <div className="border-t border-black/10 p-3">
                <RecipeForm
                  recipe={r} products={products} countries={countries} busy={busy} submitLabel="Enregistrer"
                  onSubmit={(body) => void run(() => browserApi().PUT("/api/v1/catalog/recipes/{recipe}", { params: { path: { recipe: r.id } }, body }), `Recette « ${r.name} » enregistrée.`)}
                  onDelete={() => window.confirm(`Supprimer la recette « ${r.name} » ?`) && void run(() => browserApi().DELETE("/api/v1/catalog/recipes/{recipe}", { params: { path: { recipe: r.id } } }), "Recette supprimée.")}
                />
              </div>
            </details>
          </li>
        ))}
      </ul>
      <Pager {...paged} />
      <Section title="Nouvelle recette">
        <RecipeForm
          products={products} countries={countries} busy={busy} submitLabel="Créer la recette"
          onSubmit={(body, reset) => void run(() => browserApi().POST("/api/v1/catalog/recipes", { body }), "Recette créée.", reset)}
        />
      </Section>
    </div>
  );
}