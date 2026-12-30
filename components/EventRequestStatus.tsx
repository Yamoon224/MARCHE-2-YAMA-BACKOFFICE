"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserApi } from "@/lib/api/client";

export const EVENT_STATUS_LABEL = { new: "À rappeler", called: "Rappelé", closed: "Clôturée" } as const;
type Status = keyof typeof EVENT_STATUS_LABEL;

/** Suivi d'une demande : le changement est enregistré dès la sélection. */
export function EventRequestStatus({ id, status }: { id: number; status: Status }) {
  const router = useRouter();
  const [value, setValue] = useState<Status>(status);
  const [failed, setFailed] = useState(false);

  async function change(next: Status) {
    const previous = value;
    setValue(next);
    setFailed(false);
    const result = await browserApi()
      .PATCH("/api/v1/event-requests/{eventRequest}", { params: { path: { eventRequest: id } }, body: { status: next } })
      .catch(() => null);
    if (!result?.response.ok) {
      setValue(previous);
      return setFailed(true);
    }
    router.refresh();
  }

  return (
    <>
      <select
        aria-label={`Statut de la demande ${id}`}
        value={value}
        onChange={(e) => change(e.target.value as Status)}
        className="rounded-lg border border-black/20 bg-white px-2 py-1 text-sm"
      >
        {Object.entries(EVENT_STATUS_LABEL).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      {failed && <p role="alert" className="mt-1 text-xs text-brand-red">Non enregistré</p>}
    </>
  );
}
