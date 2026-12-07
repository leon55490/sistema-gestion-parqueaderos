// src/pages/cliente/ClienteCabinaPage.tsx — Conversación en tiempo real con portería
// Envía: ping-operador (con ack del servidor). Recibe: mensaje-operador en la sala privada usuario:<id>.
import { useState } from 'react';
import { Headset, MessageSquare, Radio, Send } from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@/components/ui/primitives';
import { cn, textoLegible } from '@/lib/utils';
import type { SocketMensajeOperadorPayload } from '@/types/api';

export function ClienteCabinaPage() {
  const { conectado, enviarPingOperador, eventos } = useSocket();
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);

  // Conversación de esta sesión: avisos propios confirmados por el servidor + respuestas de portería (orden cronológico)
  const conversacion = eventos
    .filter((e) => e.evento === 'ping-operador' || e.evento === 'mensaje-operador')
    .slice()
    .reverse();

  const actividad = eventos.filter(
    (e) => e.evento !== 'ping-operador' && e.evento !== 'mensaje-operador'
  );

  const manejarEnvio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    setEnviando(true);
    setErrorEnvio(null);
    const ack = await enviarPingOperador(texto);
    setEnviando(false);
    if (ack.ok) {
      setTexto('');
    } else {
      setErrorEnvio(ack.error ?? 'No se pudo enviar el aviso');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Comunicación con Portería</h1>
        <p className="text-sm text-slate-500">
          Escribe a la cabina de operadores y recibe su respuesta en tiempo real.
        </p>
      </div>

      <Alert variant="info" titulo="Cómo funciona">
        Tu aviso viaja como <code className="font-mono">ping-operador</code> a la sala{' '}
        <code className="font-mono">operadores</code>; el servidor toma tu identidad del JWT. Las
        respuestas del personal llegan solo a tu sala privada como{' '}
        <code className="font-mono">mensaje-operador</code>. Los mensajes no se guardan en base de
        datos: la conversación se ve mientras la sesión está abierta.
      </Alert>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-blue-600" />
              Conversación con Cabina
            </CardTitle>
            <Badge variant={conectado ? 'success' : 'warning'}>
              {conectado ? 'Socket conectado' : 'Reconectando…'}
            </Badge>
          </div>
          <CardDescription>
            Útil para avisar que llegas a portería o pedir asistencia en talanquera.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-h-80 min-h-32 space-y-2.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            {conversacion.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Aún no hay mensajes en esta sesión.
              </p>
            ) : (
              conversacion.map((m) => {
                const propio = m.evento === 'ping-operador';
                const datos = m.datos as Partial<SocketMensajeOperadorPayload> & { mensaje?: string };
                return (
                  <div key={m.uid} className={cn('flex', propio ? 'justify-end' : 'justify-start')}>
                    <div
                      className={cn(
                        'max-w-[85%] rounded-xl px-3 py-2 text-sm shadow-xs',
                        propio
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-800'
                      )}
                    >
                      {!propio && (
                        <p className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold text-violet-700">
                          <Headset className="h-3 w-3" />
                          {textoLegible(datos.nombre) || 'Portería'}
                        </p>
                      )}
                      <p>{textoLegible(datos.mensaje)}</p>
                      <p
                        className={cn(
                          'mt-0.5 text-right font-mono text-[10px]',
                          propio ? 'text-blue-100' : 'text-slate-400'
                        )}
                      >
                        {m.timestamp}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {errorEnvio && <Alert variant="error">{errorEnvio}</Alert>}

          <form onSubmit={manejarEnvio} className="space-y-3">
            <div>
              <Label htmlFor="msg-cabina">Mensaje para operadores (máx. 200 caracteres)</Label>
              <Input
                id="msg-cabina"
                maxLength={200}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Ej: Ya voy saliendo hacia la talanquera norte con mi vehículo"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">{texto.length} / 200</span>
              <Button type="submit" disabled={!conectado || !texto.trim()} cargando={enviando}>
                <Send className="h-4 w-4" />
                Enviar aviso
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-blue-600" />
            Actividad en tu sala privada Socket.IO
          </CardTitle>
        </CardHeader>
        <CardContent>
          {actividad.length === 0 ? (
            <p className="text-xs text-slate-500">Sin eventos registrados en esta sesión.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {actividad.map((ev) => (
                <div
                  key={ev.uid}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="default" className="font-mono text-[10px]">
                      {ev.evento}
                    </Badge>
                    <span className="text-slate-700">{ev.descripcion}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {ev.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
