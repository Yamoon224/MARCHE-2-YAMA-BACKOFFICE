"use client";

import { Btn } from "@/components/Btn";
import { useState, type FormEvent } from "react";
import { browserApi } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { danger, Feedback, field, ImageField, int, optional, primary, Pager, Section, str, useAction, usePaged } from "./shared";

type Country = components["schemas"]["Country"];

function CountryFields({ c }: { c?: Country }) {
  return (
    <>
      <label className="text-sm font-medium">Nom<input name="name" required placeholder="Ex. Côte d'Ivoire" defaultValue={c?.name} className={field} /></label>
      <label className="text-sm font-medium">Identifiant d&apos;URL<input name="slug" required defaultValue={c?.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="Ex. cote-d-ivoire" className={field} /></label>
      <ImageField name="flag" defaultValue={c?.flag_url} />
      <label className="text-sm font-medium">Position<input name="position" placeholder="0" inputMode="numeric" defaultValue={c?.position ?? 0} className={field} /></label>
      <label className="text-sm font-medium">Accroche<input name="eyebrow" maxLength={80} placeholder="Ex. Akwaba !" defaultValue={c?.eyebrow ?? ""} className={field} /></label>
      <label className="text-sm font-medium">Titre de la section<input name="title" maxLength={160} placeholder="Ex. Les saveurs de la Côte d'Ivoire" defaultValue={c?.title ?? ""} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">Sous-titre<input name="subtitle" maxLength={255} placeholder="Ex. Attiéké, alloco, garba : tout le goût d'Abidjan, livré chez vous." defaultValue={c?.subtitle ?? ""} className={field} /></label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="active" defaultChecked={c?.is_active ?? true} /> Visible sur la vitrine (si le pays a des produits)</label>
    </>
  );
}

const body = (data: FormData) => ({
  name: str(data, "name"),
  slug: str(data, "slug"),
  flag_url: optional(data, "flag"),
  eyebrow: optional(data, "eyebrow"),
  title: optional(data, "title"),
  subtitle: optional(data, "subtitle"),
  position: Number.isNaN(int(data, "position")) ? 0 : int(data, "position"),
  is_active: data.get("active") === "on",
});

/** Pays des « spécialités par pays » de l'accueil. Un produit se rattache à un pays depuis sa fiche. */
export function CountriesAdmin({ countries }: { countries: Country[] }) {
  const { run, busy, message } = useAction();
  const paged = usePaged(countries);
  const [lastId, setLastId] = useState<number | "new" | null>(null);

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLastId("new");
    const form = event.currentTarget;
    void run(() => browserApi().POST("/api/v1/catalog/countries", { body: body(new FormData(form)) }), "Pays créé.", () => form.reset());
  }

  function update(c: Country, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLastId(c.id);
    void run(
      () => browserApi().PUT("/api/v1/catalog/countries/{country}", { params: { path: { country: c.id } }, body: body(new FormData(event.currentTarget)) }),
      `Pays « ${c.name} » enregistré.`,
    );
  }

  function remove(c: Country) {
    if (!window.confirm(`Supprimer le pays « ${c.name} » ? Ses produits restent en vente, sans pays.`)) return;
    setLastId(c.id);
    void run(() => browserApi().DELETE("/api/v1/catalog/countries/{country}", { params: { path: { country: c.id } } }), "Pays supprimé.");
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {paged.visible.map((c) => (
          <li key={c.id} className="rounded-xl border border-black/10 bg-white">
            <details>
              <summary className="cursor-pointer p-3 text-sm font-medium">
                {c.name} <span className="text-black/60">({c.products_count ?? 0} produits)</span> {!c.is_active && <span className="ml-2 rounded-full bg-black/10 px-2 text-xs">Masqué</span>}
              </summary>
              <form onSubmit={(e) => update(c, e)} className="grid gap-3 border-t border-black/10 p-3 sm:grid-cols-2">
                <CountryFields c={c} />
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
      <Section title="Nouveau pays">
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
          <CountryFields />
          <div className="sm:col-span-2"><Btn type="submit" disabled={busy} className={primary}>Créer le pays</Btn></div>
          {lastId === "new" && <div className="sm:col-span-2"><Feedback message={message} /></div>}
        </form>
      </Section>
    </div>
  );
}
