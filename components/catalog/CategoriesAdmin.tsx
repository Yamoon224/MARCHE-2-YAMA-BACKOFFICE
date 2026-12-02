"use client";

import { Btn } from "@/components/Btn";
import { useState, type FormEvent } from "react";
import { browserApi } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { danger, Feedback, field, ImageField, int, optional, primary, Pager, Section, str, useAction, usePaged } from "./shared";

type Category = components["schemas"]["Category"];

function CategoryFields({ c, parents }: { c?: Category; parents: Category[] }) {
  return (
    <>
      <label className="text-sm font-medium">Rayon parent
        <select name="parent" defaultValue={c?.parent_id ?? ""} className={field}>
          <option value="">Aucun (grand rayon)</option>
          {parents.filter((p) => p.id !== c?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium">Nom<input name="name" required placeholder="Ex. Fruits et légumes" defaultValue={c?.name} className={field} /></label>
      <label className="text-sm font-medium">Identifiant d&apos;URL<input name="slug" required defaultValue={c?.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="Ex. fruits-legumes" className={field} /></label>
      <label className="text-sm font-medium">Icône (emoji)<input name="icon" placeholder="Ex. 🥬" maxLength={16} defaultValue={c?.icon ?? ""} className={field} /></label>
      <label className="text-sm font-medium">Position<input name="position" placeholder="0" inputMode="numeric" defaultValue={c?.position ?? 0} className={field} /></label>
      <ImageField name="image" defaultValue={c?.image_url} />
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="home" defaultChecked={c?.show_on_home ?? false} /> Afficher comme section de l&apos;accueil (4 produits du rayon)</label>
      <label className="text-sm font-medium">Titre de la section<input name="homeTitle" maxLength={120} placeholder="Ex. Du frais, tous les jours" defaultValue={c?.home_title ?? ""} className={field} /></label>
      <label className="text-sm font-medium">Sous-titre de la section<input name="homeSubtitle" maxLength={255} placeholder="Ex. Fruits et légumes de saison." defaultValue={c?.home_subtitle ?? ""} className={field} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={c?.is_active ?? true} /> Visible sur la vitrine</label>
    </>
  );
}

const body = (data: FormData) => ({
  name: str(data, "name"),
  slug: str(data, "slug"),
  parent_id: data.get("parent") ? Number(data.get("parent")) : null,
  icon: optional(data, "icon"),
  image_url: optional(data, "image"),
  position: Number.isNaN(int(data, "position")) ? 0 : int(data, "position"),
  is_active: data.get("active") === "on",
  show_on_home: data.get("home") === "on",
  home_title: optional(data, "homeTitle"),
  home_subtitle: optional(data, "homeSubtitle"),
});

export function CategoriesAdmin({ categories }: { categories: Category[] }) {
  const { run, busy, message } = useAction();
  const paged = usePaged(categories);
  const parents = categories.filter((c) => c.parent_id == null);
  // Rayon dont on vient d'envoyer le formulaire : le résultat s'affiche sous son bouton, pas tout en haut de la page.
  const [lastId, setLastId] = useState<number | "new" | null>(null);

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLastId("new");
    const form = event.currentTarget;
    void run(() => browserApi().POST("/api/v1/catalog/categories", { body: body(new FormData(form)) }), "Rayon créé.", () => form.reset());
  }

  function update(c: Category, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLastId(c.id);
    void run(
      () => browserApi().PUT("/api/v1/catalog/categories/{category}", { params: { path: { category: c.id } }, body: body(new FormData(event.currentTarget)) }),
      `Rayon « ${c.name} » enregistré.`,
    );
  }

  function remove(c: Category) {
    if (!window.confirm(`Supprimer le rayon « ${c.name} » ?`)) return;
    setLastId(c.id);
    void run(() => browserApi().DELETE("/api/v1/catalog/categories/{category}", { params: { path: { category: c.id } } }), "Rayon supprimé.");
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {paged.visible.map((c) => (
          <li key={c.id} className="rounded-xl border border-black/10 bg-white">
            <details>
              <summary className="cursor-pointer p-3 text-sm font-medium">
                <span aria-hidden="true">{c.icon ?? "🛒"}</span> {c.name} {!c.is_active && <span className="ml-2 rounded-full bg-black/10 px-2 text-xs">Masqué</span>}
              </summary>
              <form onSubmit={(e) => update(c, e)} className="grid gap-3 border-t border-black/10 p-3 sm:grid-cols-2">
                <CategoryFields c={c} parents={parents} />
                <div className="flex gap-2 sm:col-span-2">
                  <Btn type="submit" disabled={busy} className={primary}>Enregistrer</Btn>
                  <Btn type="button" disabled={busy} onClick={() => remove(c)} className={danger}>Supprimer</Btn>
                </div>
                {lastId === c.id && <div className="sm:col-span-2"><Feedback message={message} /></div>}
              </form>
            </details>
          </li>
        ))}
      </ul>
      <Pager {...paged} />
      <Section title="Nouveau rayon">
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
          <CategoryFields parents={parents} />
          <div className="sm:col-span-2"><Btn type="submit" disabled={busy} className={primary}>Créer le rayon</Btn></div>
          {lastId === "new" && <div className="sm:col-span-2"><Feedback message={message} /></div>}
        </form>
      </Section>
    </div>
  );
}