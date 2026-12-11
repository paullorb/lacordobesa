import { Suspense } from "react";
import { StaffLoading } from "@/components/staff/card-bits";
import { addClosure, deleteClosureRange, saveOpeningHours } from "@/app/staff/actions";
import { ActionForm, QuickForm, SubmitButton } from "@/components/staff/form-bits";
import { DateField, TimeField } from "@/components/staff/pickers";
import { requireStaff } from "@/lib/auth";
import { fmtTime } from "@/lib/data";
import { addDays, fmtStaffDate, STAFF_WEEKDAYS, todayISO } from "@/lib/dates";

export const metadata = { title: "Horarios" };

export default function HoursPage() {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Hours />
    </Suspense>
  );
}

/** Collapses consecutive closure days with the same reason and pickup flag into ranges for display. */
function groupClosures(rows: { date: string; reason: string | null; pickup_ok: boolean }[]) {
  const out: { from: string; to: string; reason: string | null; pickup_ok: boolean }[] = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (last && last.reason === r.reason && last.pickup_ok === r.pickup_ok && addDays(last.to, 1) === r.date) last.to = r.date;
    else out.push({ from: r.date, to: r.date, reason: r.reason, pickup_ok: r.pickup_ok });
  }
  return out;
}

async function Hours() {
  const { supabase } = await requireStaff();
  const today = todayISO();
  const [{ data: hours }, { data: closures }] = await Promise.all([
    supabase.from("opening_hours").select("*"),
    supabase.from("closures").select("date, reason, pickup_ok").gte("date", today).order("date"),
  ]);
  const ranges = groupClosures(closures ?? []);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-serif text-3xl">Horarios</h1>
        <p className="text-sm text-muted">Se muestran en el sitio web y determinan los horarios disponibles para reservas.</p>
      </div>

      <section className="card">
        <h2 className="mb-3 font-semibold">Horario habitual</h2>
        <ActionForm action={saveOpeningHours} className="grid gap-2">
          {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
            const h = hours?.find((x) => x.weekday === wd);
            return (
              // Four columns only once there is room for them. A `time` input will not render
              // narrower than its own content, so the one-line version needs ~440px and spilled
              // off the right of a phone; below `sm` the day name and the Ruhetag box take a row
              // of their own and the two times share the next one.
              <div
                key={wd}
                className="grid grid-cols-2 items-center gap-x-3 gap-y-2 border-b border-line py-2 last:border-0 sm:grid-cols-[6rem_1fr_1fr_auto] sm:gap-y-0"
              >
                <span className="text-sm font-semibold capitalize">{STAFF_WEEKDAYS[wd]}</span>
                <label className="!mb-0 flex items-center justify-end gap-2 text-sm normal-case tracking-normal sm:order-last sm:justify-start">
                  <input type="checkbox" name={`closed_${wd}`} defaultChecked={h?.is_closed ?? false} /> Cerrado
                </label>
                <TimeField
                  name={`opens_${wd}`}
                  defaultValue={fmtTime(h?.opens ?? null)}
                  aria-label={`${STAFF_WEEKDAYS[wd]}: apertura`}
                  className="min-w-0"
                />
                <TimeField
                  name={`closes_${wd}`}
                  defaultValue={fmtTime(h?.closes ?? null)}
                  aria-label={`${STAFF_WEEKDAYS[wd]}: cierre`}
                  className="min-w-0"
                />
              </div>
            );
          })}
          <div className="mt-2">
            <SubmitButton>Guardar horarios</SubmitButton>
          </div>
        </ActionForm>
      </section>

      <section className="card">
        <h2 className="mb-1 font-semibold">Días de cierre</h2>
        <p className="mb-4 text-sm text-muted">
          Feriados, vacaciones u otros cierres: un día o un período. No se pueden reservar mesas en esas fechas. Marcá
          «Retiro de encargos» si ese día igual se pueden pasar a buscar encargos.
        </p>
        <ul className="mb-4 grid gap-2">
          {ranges.map((r) => (
            <li key={r.from} className="flex items-center justify-between gap-3 rounded-md bg-cream px-3 py-2 text-sm">
              <span>
                <strong>
                  {fmtStaffDate(r.from)}
                  {r.to !== r.from && ` hasta ${fmtStaffDate(r.to)}`}
                </strong>
                {r.reason && <span className="ml-2 text-muted">{r.reason}</span>}
                {r.pickup_ok && <span className="ml-2 text-muted">· se pueden retirar encargos</span>}
              </span>
              <QuickForm action={deleteClosureRange}>
                <input type="hidden" name="from" value={r.from} />
                <input type="hidden" name="to" value={r.to} />
                <button className="btn-ghost">Eliminar</button>
              </QuickForm>
            </li>
          ))}
          {ranges.length === 0 && <li className="text-sm text-muted">No hay cierres próximos.</li>}
        </ul>
        <ActionForm action={addClosure} className="grid gap-3 sm:grid-cols-[auto_auto_1fr_auto_auto]" successText="Cierre añadido.">
          <div>
            <label htmlFor="cl-from">Desde</label>
            <DateField id="cl-from" name="from" min={today} required />
          </div>
          <div>
            <label htmlFor="cl-to">Hasta</label>
            <DateField id="cl-to" name="to" min={today} />
          </div>
          <div>
            <label htmlFor="cl-reason">Motivo</label>
            <input id="cl-reason" name="reason" placeholder="Vacaciones" />
          </div>
          <label className="!mb-0 flex items-center gap-2 self-end pb-2 text-sm normal-case tracking-normal">
            <input type="checkbox" name="pickup_ok" /> Retiro de encargos
          </label>
          <div className="self-end">
            <SubmitButton>Añadir</SubmitButton>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
