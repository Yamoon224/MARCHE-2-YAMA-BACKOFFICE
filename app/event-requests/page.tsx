import { Suspense } from "react";
import { DataTable } from "@/components/DataTable";
import { EventRequestStatus } from "@/components/EventRequestStatus";
import { requireStaff } from "@/lib/server/staff";

export const metadata = { title: "Demandes d'événement - Backoffice Marché de Yama" };

const TYPE_LABEL: Record<string, string> = {
  tabaski: "Tabaski", ramadan: "Ramadan", bapteme: "Baptême", mariage: "Mariage", anniversaire: "Anniversaire", autre: "Autre",
};
const STATUS_LABEL: Record<string, string> = { new: "À rappeler", called: "Rappelé", closed: "Clôturée" };

const date = (value: string) => new Date(value).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });

export default function DemandesEvenementPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-bold">Demandes d&apos;événement</h1>
      <Suspense fallback={<p className="text-black/60">Chargement…</p>}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const staff = await requireStaff("/event-requests");
  if (staff.status === "down") {
    return <p role="status" className="rounded-lg bg-black/5 p-3 text-sm">Service momentanément indisponible. Réessayez dans un instant.</p>;
  }

  const list = await staff.api.GET("/api/v1/event-requests").catch(() => null);
  if (!list?.data) return <p role="alert" className="rounded-lg bg-brand-red/10 p-3 text-sm text-brand-red">Impossible de charger les demandes.</p>;

  const requests = list.data.data;
  if (requests.length === 0) return <p className="text-black/70">Aucune demande pour le moment.</p>;

  return (
    <DataTable
      name="demandes-evenement"
      title="Demandes d'événement"
      columns={[
        { header: "Reçue le" },
        { header: "Nom" },
        { header: "Téléphone" },
        { header: "Événement" },
        { header: "Date prévue" },
        { header: "Personnes", type: "number", align: "right" },
        { header: "Budget (€)", type: "number", align: "right" },
        { header: "Précisions" },
        { header: "Statut" },
      ]}
      rows={requests.map((r) => ({
        key: r.id,
        cells: [
          date(r.created_at),
          r.name,
          { value: r.phone, node: <a href={`tel:${r.phone.replace(/[^+\d]/g, "")}`} className="font-medium text-brand-green underline">{r.phone}</a> },
          TYPE_LABEL[r.event_type] ?? r.event_type,
          date(r.event_date),
          r.guests,
          r.budget_eur ?? "",
          r.details ?? "",
          { value: STATUS_LABEL[r.status] ?? r.status, node: <EventRequestStatus id={r.id} status={r.status} /> },
        ],
      }))}
    />
  );
}
