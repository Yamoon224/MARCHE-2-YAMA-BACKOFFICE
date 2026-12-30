"use client";

import { ActionIcon } from "@/components/ActionIcon";
import { SearchSelect } from "@/components/SearchSelect";
import { Btn } from "@/components/Btn";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import { browserApi } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { moveItem, pickImages, slugify } from "@/lib/catalog/products";
import { extractApiError } from "@/lib/format";
import { companionIdentity, companionUnits, findCompanion, FORMAT_LABEL } from "@/lib/catalog/companion";
import { defaultPriceUnit, formatPrice, parsePrice, priceUnitsFor, type PriceUnit, type SaleUnit } from "@/lib/catalog/price-unit";
import { field, optional, primary, str } from "./shared";

export type Product = components["schemas"]["Product"];
type Category = components["schemas"]["Category"];
type Country = components["schemas"]["Country"];
type ProductWrite = components["schemas"]["ProductUpdate"];
type Pending = { file: File; preview: string };

type Props = {
  /** `null` : création. */
  product: Product | null;
  categories: Category[];
  countries: Country[];
  onClose: () => void;
};

const ghost = "rounded-lg border border-black/20 bg-white px-2 py-1 text-xs font-medium hover:bg-black/5 disabled:opacity-40";

/** Ajout / modification d'un produit, galerie comprise. En création, les images partent juste après l'enregistrement du produit. */
/** Rayons suivis de leurs sous-catégories (« Rayon › Sous-catégorie »), pour que chacune soit identifiable et choisissable. */
function categoryOptions(categories: Category[]) {
  const ids = new Set(categories.map((c) => c.id));
  const top = categories.filter((c) => c.parent_id == null || !ids.has(c.parent_id));

  return top.flatMap((parent) => [
    { value: String(parent.id), label: parent.name },
    ...categories.filter((c) => c.parent_id === parent.id).map((c) => ({ value: String(c.id), label: `${parent.name} › ${c.name}` })),
  ]);
}

export function ProductFormModal({ product: initial, categories, countries, onClose }: Props) {
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(initial);
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const previews = useRef<string[]>([]);
  const [saleUnit, setSaleUnit] = useState<SaleUnit>(initial?.sale_unit ?? "piece");
  const [priceUnit, setPriceUnit] = useState<PriceUnit>(defaultPriceUnit(initial?.sale_unit ?? "piece"));
  const [priceText, setPriceText] = useState(initial ? formatPrice(initial.price_minor, defaultPriceUnit(initial.sale_unit)) : "");
  const [compareText, setCompareText] = useState(initial?.compare_at_price_minor ? formatPrice(initial.compare_at_price_minor, defaultPriceUnit(initial.sale_unit)) : "");

  // Second mode de vente (ex. à la pièce en plus du kilo) : un produit « compagnon » du même groupe de formats.
  const [companion, setCompanion] = useState<Product | null>(null);
  const [companionOn, setCompanionOn] = useState(false);
  const [companionUnit, setCompanionUnit] = useState<SaleUnit>(companionUnits(initial?.sale_unit ?? "piece")[0]);
  const [companionPriceUnit, setCompanionPriceUnit] = useState<PriceUnit>(defaultPriceUnit(companionUnits(initial?.sale_unit ?? "piece")[0]));
  const [companionPrice, setCompanionPrice] = useState("");

  // En modification : retrouve le compagnon existant (même nom, même groupe, autre mode de vente).
  useEffect(() => {
    if (!initial?.variant_group) return;
    let cancelled = false;

    void browserApi()
      .GET("/api/v1/catalog/products", { params: { query: { q: initial.name, per_page: 50 } } })
      .then(({ data }) => {
        const found = findCompanion(data?.data ?? [], initial);
        if (cancelled || !found) return;
        const unit = defaultPriceUnit(found.sale_unit);
        setCompanion(found);
        setCompanionOn(true);
        setCompanionUnit(found.sale_unit);
        setCompanionPriceUnit(unit);
        setCompanionPrice(formatPrice(found.price_minor, unit));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [initial]);

  // Libère les aperçus (URL d'objets) à la fermeture.
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const images = [...(product?.images ?? [])].sort((a, b) => a.position - b.position);
  const editing = product !== null;

  /** Change l'unité de saisie des prix en conservant leur valeur (ex. 20 €/kg devient 0,0200 €/g). */
  function switchPriceUnit(next: PriceUnit) {
    const convert = (text: string) => {
      const cents = parsePrice(text, priceUnit);
      return cents === null ? text : formatPrice(cents, next);
    };
    setPriceText(convert(priceText));
    setCompareText(convert(compareText));
    setPriceUnit(next);
  }

  /** Change le mode de vente : le prix saisi est gardé tel quel, sauf entre kilo et gramme où il est converti. */
  function switchSaleUnit(next: SaleUnit) {
    const unit = defaultPriceUnit(next);
    const weights = ["kg", "g"];
    const samePrice = weights.includes(saleUnit) && weights.includes(next);
    // Entre kilo et gramme, on relit le prix dans l'ancienne unité ; sinon dans la nouvelle (le nombre ne change pas).
    const price = parsePrice(priceText, samePrice ? priceUnit : unit);
    const compare = parsePrice(compareText, samePrice ? priceUnit : unit);
    setSaleUnit(next);
    if (companionUnit === next) {
      const other = companionUnits(next)[0];
      setCompanionUnit(other);
      setCompanionPriceUnit(defaultPriceUnit(other));
    }
    setPriceUnit(unit);
    if (price !== null) setPriceText(formatPrice(price, unit));
    if (compare !== null) setCompareText(formatPrice(compare, unit));
  }

  /** Appel d'API sur la galerie : met à jour le produit affiché avec la réponse. */
  async function gallery(action: () => Promise<{ data?: { data?: Product }; error?: unknown }>) {
    setBusy(true);
    setError(null);

    try {
      const { data, error: failure } = await action();
      if (failure || !data?.data) return setError(extractApiError(failure, "Opération impossible. Réessayez."));
      setProduct(data.data);
      router.refresh();
    } catch {
      setError("Service momentanément indisponible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  function upload(id: number, files: File[]) {
    const form = new FormData();
    files.forEach((file) => form.append("images[]", file));

    return browserApi().POST("/api/v1/catalog/products/{product}/images", {
      params: { path: { product: id } },
      body: { images: [] },
      bodySerializer: () => form,
    });
  }

  function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    const { accepted, error: refusal } = pickImages(list, images.length + pending.length);
    setError(refusal);
    const chosen = accepted.map((i) => list[i]);
    if (fileInput.current) fileInput.current.value = "";
    if (chosen.length === 0) return;

    if (product) {
      void gallery(() => upload(product.id, chosen));
      return;
    }

    const added = chosen.map((file) => ({ file, preview: URL.createObjectURL(file) }));
    previews.current.push(...added.map((a) => a.preview));
    setPending((current) => [...current, ...added]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const price = parsePrice(priceText, priceUnit);
    const compare = compareText.trim() === "" ? null : parsePrice(compareText, priceUnit);

    if (str(data, "name") === "") return setError("Le nom du produit est obligatoire.");
    if (price === null || (compare === null && compareText.trim() !== "")) {
      return setError(priceUnit === "g" || priceUnit === "ml" ? "Les prix doivent être des montants en euros, 5 décimales au plus (ex. 0,0199)." : "Les prix doivent être des montants en euros (ex. 12,50).");
    }

    const companionCents = companionOn ? parsePrice(companionPrice, companionPriceUnit) : null;
    if (companionOn && (companionCents === null || companionCents <= 0)) {
      return setError(`Indiquez le prix ${FORMAT_LABEL[companionUnit].toLowerCase()} (montant en euros supérieur à 0).`);
    }

    // Les deux modes de vente partagent un groupe de formats : on en crée un si le produit n'en a pas.
    const group = slugify(str(data, "variant_group")) || (companionOn ? slugify(optional(data, "slug") ?? product?.slug ?? str(data, "name")) : null);

    const common = {
      category_id: Number(str(data, "category")),
      name: str(data, "name"),
      description: optional(data, "description"),
      country_id: data.get("country") ? Number(data.get("country")) : null,
      variant_group: group || null,
      variant_label: optional(data, "variant_label") ?? (companionOn ? FORMAT_LABEL[saleUnit] : null),
      price_minor: price,
      compare_at_price_minor: compare,
      is_featured: data.get("featured") === "on",
      track_stock: data.get("track_stock") === "on",
      is_active: data.get("active") === "on",
    };

    let companionId: number | null = companion?.id ?? null;

    /** Crée, met à jour ou retire le produit vendu dans l'autre mode, à partir du produit principal enregistré. */
    async function syncCompanion(main: Product): Promise<string | null> {
      const api = browserApi();

      if (!companionOn) {
        if (!companion) return null;
        const { error: failure } = await api.DELETE("/api/v1/catalog/products/{product}", { params: { path: { product: companion.id } } });
        if (failure) return extractApiError(failure);
        setCompanion(null);
        return null;
      }

      const shared = {
        category_id: main.category_id,
        name: main.name,
        description: main.description ?? null,
        country_id: main.country_id ?? null,
        variant_group: main.variant_group ?? group,
        variant_label: FORMAT_LABEL[companionUnit],
        sale_unit: companionUnit,
        price_minor: companionCents as number,
        compare_at_price_minor: null,
        is_featured: main.is_featured,
        is_active: main.is_active,
        track_stock: main.track_stock,
        perishable: main.perishable,
        vat_rate_bp: main.vat_rate_bp,
        is_weight_variable: companionUnit !== "piece",
      };

      const { data: saved, error: failure } = companion
        ? await api.PUT("/api/v1/catalog/products/{product}", { params: { path: { product: companion.id } }, body: shared as unknown as ProductWrite })
        : await api.POST("/api/v1/catalog/products", { body: { ...shared, ...companionIdentity(main, companionUnit) } as unknown as ProductWrite });
      if (failure || !saved?.data) return extractApiError(failure);
      setCompanion(saved.data);
      companionId = saved.data.id;
      return null;
    }

    setBusy(true);
    setError(null);

    try {
      if (product) {
        const { data: saved, error: failure } = await browserApi().PUT("/api/v1/catalog/products/{product}", {
          params: { path: { product: product.id } },
          body: { ...common, slug: optional(data, "slug") ?? undefined, sale_unit: saleUnit },
        });
        if (failure || !saved?.data) return setError(extractApiError(failure));

        const problem = await syncCompanion(saved.data);
        router.refresh();
        if (problem) return setError(`Produit enregistré, mais l'autre mode de vente a échoué : ${problem}`);
        return onClose();
      }

      const vat = Number.parseFloat(str(data, "vat").replace(",", "."));
      const body = {
        ...common,
        sku: str(data, "sku"),
        slug: optional(data, "slug") ?? slugify(str(data, "name")),
        sale_unit: saleUnit,
        is_weight_variable: data.get("weight") === "on",
        perishable: data.get("perishable") === "on",
        vat_rate_bp: Number.isFinite(vat) ? Math.round(vat * 100) : 0,
      } as unknown as ProductWrite;

      const { data: created, error: failure } = await browserApi().POST("/api/v1/catalog/products", { body });
      if (failure || !created?.data) return setError(extractApiError(failure));

      const problem = companionOn ? await syncCompanion(created.data) : null;
      router.refresh();
      if (problem) {
        // Le produit existe : on passe en modification, un nouvel enregistrement recréera l'autre mode de vente.
        setProduct(created.data);
        return setError(`Produit créé, mais l'autre mode de vente a échoué : ${problem}`);
      }
      if (pending.length === 0) return onClose();

      // Les images sont envoyées aussi au produit vendu dans l'autre mode, pour que sa fiche ne soit pas vide.
      const files = pending.map((p) => p.file);
      const sent = await upload(created.data.id, files);
      const sentCompanion = sent.error || companionId === null ? null : await upload(companionId, files);
      if (sent.error || !sent.data?.data || sentCompanion?.error) {
        // Le produit existe : on passe en modification pour que les images puissent être renvoyées.
        setProduct(created.data);
        setPending([]);
        return setError(`Produit créé, mais l'envoi des images a échoué : ${extractApiError(sent.error ?? sentCompanion?.error, "réessayez depuis la galerie.")}`);
      }
      router.refresh();
      onClose();
    } catch {
      setError("Service momentanément indisponible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  const title = editing ? `Modifier « ${product.name} »` : "Nouveau produit";
  const formId = "product-form";

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      size="xl"
      footer={
        <>
          <Btn type="button" onClick={onClose} className="rounded-full border border-black/20 px-4 py-2 text-sm font-medium">Annuler</Btn>
          <Btn type="submit" form={formId} disabled={busy} className={primary}>{busy ? "Enregistrement…" : editing ? "Enregistrer" : "Créer le produit"}</Btn>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <form id={formId} onSubmit={submit} className="grid content-start gap-3 sm:grid-cols-2" noValidate>
          <label className="text-sm font-medium sm:col-span-2">Nom<input name="name" placeholder="Ex. Riz parfumé 5 kg" defaultValue={product?.name ?? ""} required maxLength={255} className={field} /></label>
          <label className="text-sm font-medium">Référence (SKU)
            <input name="sku" placeholder="Ex. RIZ-5KG" defaultValue={product?.sku ?? ""} required readOnly={editing} maxLength={40} className={`${field} ${editing ? "bg-black/5" : ""}`} />
          </label>
          <label className="text-sm font-medium">Adresse (slug)
            <input name="slug" defaultValue={product?.slug ?? ""} placeholder={editing ? undefined : "Généré depuis le nom"} className={field} />
          </label>
          <label className="text-sm font-medium">Rayon
            <SearchSelect name="category" required defaultValue={String(product?.category_id ?? categories[0]?.id ?? "")} placeholder="Choisir un rayon…" aria-label="Rayon" className="mt-1" options={categoryOptions(categories)} />
          </label>
          <label className="text-sm font-medium">Pays d&apos;origine ou de spécialité
            {/* Un nouveau produit sans pays est rattaché à la Côte d'Ivoire par le serveur : on l'affiche d'emblée. */}
            <SearchSelect
              name="country"
              defaultValue={String(product ? (product.country_id ?? "") : (countries.find((c) => c.slug === "cote-d-ivoire")?.id ?? ""))}
              emptyLabel={editing ? "Aucun pays" : undefined}
              placeholder="Choisir un pays…"
              aria-label="Pays"
              className="mt-1"
              options={countries.map((c) => ({ value: String(c.id), label: c.name }))}
            />
            {countries.length === 0 && <span className="mt-1 block text-xs font-normal text-black/60">Aucun pays disponible : créez-les dans Catalogue, section Pays.</span>}
          </label>
          <label className="text-sm font-medium">Vendu
            <SearchSelect name="sale_unit" value={saleUnit} onChange={(v) => switchSaleUnit(v as SaleUnit)} aria-label="Mode de vente" className="mt-1" options={[{ value: "piece", label: "À la pièce" }, { value: "kg", label: "Au kilo" }, { value: "g", label: "Au gramme" }, { value: "l", label: "Au litre" }]} />
            {editing && <span className="mt-1 block text-xs font-normal text-black/60">Le prix est celui d&apos;une unité de vente : pensez à le corriger si vous changez de mode (ex. prix au kilo vs prix à la pièce).</span>}
          </label>
          <div className="text-sm font-medium">Prix de vente
            <div className="mt-1 flex gap-2">
              <input name="price" aria-label="Prix" inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value)} required placeholder={priceUnit === "g" || priceUnit === "ml" ? "Ex. 0,0199" : "Ex. 12,50"} className={`${field} !mt-0 min-w-0 flex-1`} />
              <SearchSelect aria-label="Unité du prix" value={priceUnit} onChange={(v) => switchPriceUnit(v as PriceUnit)} options={priceUnitsFor(saleUnit)} className="w-44 shrink-0" />
            </div>
            {saleUnit === "g" && <span className="mt-1 block text-xs font-normal text-black/60">La boutique affiche ce produit au gramme.</span>}
            {saleUnit !== "g" && (priceUnit === "g" || priceUnit === "ml") && (
              <span className="mt-1 block text-xs font-normal text-black/60">
                Enregistré à {formatPrice(parsePrice(priceText, priceUnit) ?? 0, saleUnit === "kg" ? "kg" : "l")} € le {saleUnit === "kg" ? "kilo" : "litre"} (prix affiché sur la vitrine).{saleUnit === "kg" && " Pour l'afficher au gramme, choisissez « Au gramme » dans « Vendu »."}
              </span>
            )}
          </div>
          <label className="text-sm font-medium">Ancien prix barré (promotion), même unité<input name="compare" inputMode="decimal" value={compareText} onChange={(e) => setCompareText(e.target.value)} placeholder="Vide = pas de promo" className={field} /></label>
          {!editing && (
            <label className="text-sm font-medium">TVA (%)<input name="vat" inputMode="decimal" placeholder="Ex. 5,5" defaultValue="5,5" className={field} /></label>
          )}
          <label className="text-sm font-medium sm:col-span-2">Description<textarea name="description" rows={6} defaultValue={product?.description ?? ""} placeholder="Description visible sur la fiche produit (laissez une ligne vide entre deux paragraphes)" className={field} /></label>
          <fieldset className="grid gap-3 rounded-lg border border-black/10 p-3 sm:col-span-2">
            <legend className="px-1 text-sm font-medium">Autre mode de vente (optionnel)</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={companionOn} onChange={(e) => setCompanionOn(e.target.checked)} /> Vendre aussi ce produit en {companionUnits(saleUnit).map((u) => FORMAT_LABEL[u].toLowerCase()).join(" ou ")}
            </label>
            {companionOn && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">Vendu
                  <SearchSelect
                    aria-label="Autre mode de vente"
                    className="mt-1"
                    value={companionUnit}
                    onChange={(v) => { setCompanionUnit(v as SaleUnit); setCompanionPriceUnit(defaultPriceUnit(v as SaleUnit)); }}
                    options={companionUnits(saleUnit).map((u) => ({ value: u, label: FORMAT_LABEL[u] }))}
                  />
                </label>
                <div className="text-sm font-medium">Prix (€)
                  <div className="mt-1 flex gap-2">
                    <input aria-label="Prix de l'autre mode de vente" inputMode="decimal" value={companionPrice} onChange={(e) => setCompanionPrice(e.target.value)} placeholder="Ex. 2,49" className={`${field} !mt-0 min-w-0 flex-1`} />
                    <SearchSelect aria-label="Unité du prix de l'autre mode" value={companionPriceUnit} onChange={(v) => setCompanionPriceUnit(v as PriceUnit)} options={priceUnitsFor(companionUnit)} className="w-44 shrink-0" />
                  </div>
                </div>
                <p className="text-xs font-normal text-black/60 sm:col-span-2">
                  {companion ? "Ce second mode est un produit lié (même fiche « Choisissez votre format ») : sa référence est " + companion.sku + "." : "Un second produit lié est créé automatiquement (référence dérivée de celle-ci). "}
                  Il a son propre stock. Décocher la case le supprime (restaurable).
                </p>
              </div>
            )}
          </fieldset>
          <fieldset className="grid gap-3 rounded-lg border border-black/10 p-3 sm:col-span-2 sm:grid-cols-2">
            <legend className="px-1 text-sm font-medium">Formats (optionnel)</legend>
            <label className="text-sm font-medium">Groupe de formats
              <input name="variant_group" defaultValue={product?.variant_group ?? ""} placeholder="Ex. placali-precuit" maxLength={120} className={field} />
              <span className="mt-1 block text-xs font-normal text-black/60">Les produits ayant le même groupe sont proposés ensemble sur la fiche (« Choisissez votre format »). Chaque format garde son propre SKU, prix et stock.</span>
            </label>
            <label className="text-sm font-medium">Nom du format
              <input name="variant_label" defaultValue={product?.variant_label ?? ""} placeholder="Ex. Gros 500g pour 2 personnes" maxLength={120} className={field} />
            </label>
          </fieldset>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={product?.is_featured ?? false} /> Mettre en avant (best seller)</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={product?.is_active ?? true} /> Visible sur la vitrine</label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="track_stock" defaultChecked={product?.track_stock ?? false} /> Gérer le stock de ce produit (décoché : commande possible sans stock)</label>
          {!editing && (
            <>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="weight" /> Poids variable (pesée en préparation)</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="perishable" /> Produit périssable</label>
            </>
          )}
        </form>

        <section aria-label="Galerie d'images">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Images ({editing ? images.length : pending.length}/10)</h3>
            <label className={`${primary} act act-green act-solid inline-flex cursor-pointer items-center gap-1.5 text-xs ${busy ? "pointer-events-none opacity-60" : ""}`}>
              <ActionIcon name="upload" className="act-icon h-4 w-4" />
              Ajouter des images
              <input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Ajouter des images" onChange={(e) => onFiles(e.target.files)} className="sr-only" />
            </label>
          </div>
          <p className="mt-1 text-xs text-black/60">JPG, PNG ou WebP, 4 Mo maximum chacune. La première image est la couverture.{!editing && " Elles sont envoyées à la création du produit."}</p>

          {editing && images.length === 0 && <p className="mt-3 rounded-lg bg-black/5 p-4 text-center text-sm text-black/60">Aucune image.</p>}
          {!editing && pending.length === 0 && <p className="mt-3 rounded-lg bg-black/5 p-4 text-center text-sm text-black/60">Aucune image choisie.</p>}

          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {editing && images.map((image, index) => (
              <li key={image.id} className="rounded-xl border border-black/10 p-2" data-testid="gallery-image">
                {/* eslint-disable-next-line @next/next/no-img-element -- image servie par l'API */}
                <img src={image.url} alt={`Image ${index + 1} de ${product.name}`} className="aspect-square w-full rounded-lg object-cover" />
                <p className="mt-1 text-center text-xs">{image.is_cover ? <b className="text-brand-green">Couverture</b> : <span className="text-black/50">Image {index + 1}</span>}</p>
                <div className="mt-1 flex flex-wrap justify-center gap-1">
                  <Btn type="button" disabled={busy || index === 0} aria-label="Avancer l'image" onClick={() => void gallery(() => browserApi().PUT("/api/v1/catalog/products/{product}/images/order", { params: { path: { product: product.id } }, body: { ids: moveItem(images, index, -1).map((i) => i.id) } }))} className={ghost}>←</Btn>
                  <Btn type="button" disabled={busy || index === images.length - 1} aria-label="Reculer l'image" onClick={() => void gallery(() => browserApi().PUT("/api/v1/catalog/products/{product}/images/order", { params: { path: { product: product.id } }, body: { ids: moveItem(images, index, 1).map((i) => i.id) } }))} className={ghost}>→</Btn>
                  {!image.is_cover && <Btn type="button" disabled={busy} onClick={() => void gallery(() => browserApi().POST("/api/v1/catalog/products/{product}/images/{image}/cover", { params: { path: { product: product.id, image: image.id } } }))} action="confirm" className={ghost}>Couverture</Btn>}
                  <Btn type="button" disabled={busy} aria-label="Supprimer l'image" onClick={() => void gallery(() => browserApi().DELETE("/api/v1/catalog/products/{product}/images/{image}", { params: { path: { product: product.id, image: image.id } } }))} className={`${ghost} text-brand-red`}>Supprimer</Btn>
                </div>
              </li>
            ))}
            {!editing && pending.map((item, index) => (
              <li key={item.preview} className="rounded-xl border border-black/10 p-2" data-testid="pending-image">
                {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local avant envoi */}
                <img src={item.preview} alt={`Aperçu ${item.file.name}`} className="aspect-square w-full rounded-lg object-cover" />
                <p className="mt-1 truncate text-center text-xs">{index === 0 ? <b className="text-brand-green">Couverture</b> : item.file.name}</p>
                <div className="mt-1 flex justify-center gap-1">
                  <Btn type="button" disabled={index === 0} aria-label="Avancer l'image" onClick={() => setPending((p) => moveItem(p, index, -1))} className={ghost}>←</Btn>
                  <Btn type="button" disabled={index === pending.length - 1} aria-label="Reculer l'image" onClick={() => setPending((p) => moveItem(p, index, 1))} className={ghost}>→</Btn>
                  <Btn type="button" aria-label="Retirer l'image" onClick={() => setPending((p) => p.filter((_, i) => i !== index))} className={`${ghost} text-brand-red`}>Retirer</Btn>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-brand-red/10 p-3 text-sm text-brand-red">{error}</p>}
    </Modal>
  );
}
