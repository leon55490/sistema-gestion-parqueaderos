// src/components/reservas/EditorEspaciosReserva.tsx — Selección de nuevos espacios para PUT /api/reservas/:id (items)
// Solo recoge la intención del usuario: la disponibilidad real, el bloqueo atómico y el nuevo precio los decide el backend.
// Opciones = espacios actuales de la reserva + espacios que el backend reporta como libres (GET /api/espacios?estado=libre).
import { useQuery } from '@tanstack/react-query';
import { listarEspaciosApi } from '@/services/endpoints';
import { Skeleton } from '@/components/ui/primitives';
import { cn, textoLegible } from '@/lib/utils';
import type { Espacio, Reserva } from '@/types/api';

// Las horas no se piden por espacio: el backend las calcula con la ventana ingreso → salida de la reserva
export interface ItemEspacio {
  espacioId: number;
}

// Items iniciales: los espacios que la reserva tiene hoy
export function itemsActualesDe(reserva: Reserva): ItemEspacio[] {
  return (reserva.reserva_espacio ?? []).map((re) => ({ espacioId: Number(re.espacio_id) }));
}

export function EditorEspaciosReserva({
  reserva,
  items,
  onChange,
}: {
  reserva: Reserva;
  items: ItemEspacio[];
  onChange: (items: ItemEspacio[]) => void;
}) {
  const libresQuery = useQuery({
    queryKey: ['espacios', 'libres-edicion'],
    queryFn: () => listarEspaciosApi({ estado: 'libre' }),
  });

  const actuales: Espacio[] = (reserva.reserva_espacio ?? [])
    .map((re) => re.espacios)
    .filter((e): e is Espacio => Boolean(e));
  const idsActuales = new Set(actuales.map((e) => Number(e.id)));
  const opciones: Espacio[] = [
    ...actuales,
    ...(libresQuery.data ?? []).filter((e) => !idsActuales.has(e.id)),
  ];

  const seleccionado = (id: number) => items.find((i) => i.espacioId === id);

  const alternar = (id: number) => {
    onChange(
      seleccionado(id) ? items.filter((i) => i.espacioId !== id) : [...items, { espacioId: id }]
    );
  };

  if (libresQuery.isLoading) return <Skeleton className="h-28 w-full" />;

  return (
    <div className="space-y-1.5">
      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {opciones.map((esp) => {
          const item = seleccionado(Number(esp.id));
          const esActual = idsActuales.has(Number(esp.id));
          return (
            <div
              key={esp.id}
              className={cn(
                'flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs',
                item ? 'border-blue-300 bg-blue-50/60' : 'border-slate-200'
              )}
            >
              <label className="flex flex-1 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(item)}
                  onChange={() => alternar(Number(esp.id))}
                  className="h-4 w-4 accent-blue-600"
                />
                <span>
                  <strong>{textoLegible(esp.numero)}</strong> ({esp.tipo}) — {textoLegible(esp.ubicacion)}
                  {esActual && <span className="ml-1.5 text-[10px] font-semibold text-blue-700">ACTUAL</span>}
                </span>
              </label>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-500">
        El servidor libera los espacios anteriores y reserva los seleccionados en una sola transacción, y
        recalcula el precio con la tarifa vigente y las horas entre el ingreso y la salida. Si un espacio ya no está libre, rechaza el cambio y la
        reserva queda como estaba.
      </p>
    </div>
  );
}
