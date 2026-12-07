// src/components/operaciones/PanelAvisosConductores.tsx — Conversaciones cabina ⇄ conductores (sala "operadores")
// Recibe: mensaje-cliente (aviso del conductor) y respuesta-operador (respuestas de cualquier operador).
// Envía: responder-cliente { para, mensaje } — el backend valida que el emisor sea personal y entrega solo a usuario:<para>.
import { useMemo, useState } from 'react';
import { Headset, MessageSquare, Send } from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { cn, textoLegible } from '@/lib/utils';
import type {
  EventoTiempoRealItem,
  SocketMensajeClientePayload,
  SocketRespuestaOperadorPayload,
} from '@/types/api';

interface Conversacion {
  usuarioId: number;
  nombre: string | null;
  mensajes: EventoTiempoRealItem[]; // orden cronológico
}

export function PanelAvisosConductores() {
  const { eventos, conectado, responderCliente } = useSocket();
  const [borradores, setBorradores] = useState<Record<number, string>>({});
  const [enviando, setEnviando] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const conversaciones = useMemo<Conversacion[]>(() => {
    const mapa = new Map<number, Conversacion>();
    // eventos viene del más reciente al más antiguo
    for (const ev of [...eventos].reverse()) {
      let usuarioId: number | null = null;
      let nombre: string | null = null;
      if (ev.evento === 'mensaje-cliente') {
        const d = ev.datos as SocketMensajeClientePayload;
        usuarioId = d.de;
        nombre = d.nombre ?? null;
      } else if (ev.evento === 'respuesta-operador') {
        usuarioId = (ev.datos as SocketRespuestaOperadorPayload).para;
      }
      if (usuarioId == null) continue;
      const conv = mapa.get(usuarioId) ?? { usuarioId, nombre: null, mensajes: [] };
      if (nombre) conv.nombre = nombre;
      conv.mensajes.push(ev);
      mapa.set(usuarioId, conv);
    }
    // La conversación con actividad más reciente primero
    return [...mapa.values()].reverse();
  }, [eventos]);

  const enviar = async (usuarioId: number) => {
    const texto = (borradores[usuarioId] ?? '').trim();
    if (!texto) return;
    setEnviando(usuarioId);
    setError(null);
    const ack = await responderCliente(usuarioId, texto);
    setEnviando(null);
    if (ack.ok) {
      setBorradores((b) => ({ ...b, [usuarioId]: '' }));
    } else {
      setError(ack.error ?? 'No se pudo enviar la respuesta');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-blue-600" />
          Avisos de Conductores
        </CardTitle>
        <CardDescription>
          Mensajes en vivo de la sala <code className="font-mono">operadores</code>. Tu respuesta llega
          solo al conductor.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <Alert variant="error">{error}</Alert>}
        {conversaciones.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
            Ningún conductor ha enviado avisos a cabina en esta sesión.
          </p>
        ) : (
          <div className="max-h-[28rem] space-y-3 overflow-y-auto">
            {conversaciones.map((conv) => (
              <div key={conv.usuarioId} className="rounded-lg border border-slate-200 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-800">
                  {textoLegible(conv.nombre) || 'Conductor'}{' '}
                  <span className="font-normal text-slate-500">· Usuario #{conv.usuarioId}</span>
                </p>
                <div className="space-y-1.5">
                  {conv.mensajes.map((m) => {
                    const deCabina = m.evento === 'respuesta-operador';
                    const d = m.datos as { mensaje: string; nombre?: string | null };
                    return (
                      <div
                        key={m.uid}
                        className={cn(
                          'rounded-md px-2.5 py-1.5 text-xs',
                          deCabina ? 'ml-6 bg-violet-50 text-violet-900' : 'mr-6 bg-blue-50 text-slate-800'
                        )}
                      >
                        {deCabina && (
                          <span className="mr-1 inline-flex items-center gap-1 font-semibold">
                            <Headset className="h-3 w-3" />
                            {textoLegible(d.nombre) || 'Cabina'}:
                          </span>
                        )}
                        {textoLegible(d.mensaje)}
                        <span className="ml-2 font-mono text-[10px] text-slate-400">{m.timestamp}</span>
                      </div>
                    );
                  })}
                </div>
                <form
                  className="mt-2 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void enviar(conv.usuarioId);
                  }}
                >
                  <Input
                    maxLength={200}
                    value={borradores[conv.usuarioId] ?? ''}
                    onChange={(e) =>
                      setBorradores((b) => ({ ...b, [conv.usuarioId]: e.target.value }))
                    }
                    placeholder="Responder al conductor…"
                    aria-label={`Responder a usuario ${conv.usuarioId}`}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!conectado || !(borradores[conv.usuarioId] ?? '').trim()}
                    cargando={enviando === conv.usuarioId}
                    title="Enviar respuesta"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </Button>
                </form>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
