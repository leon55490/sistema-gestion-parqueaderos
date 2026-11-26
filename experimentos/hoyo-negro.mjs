// experimentos/hoyo-negro.mjs — un "servicio" en el puerto 3602 que acepta la conexión y nunca contesta (Semana 11)
import net from 'node:net';

net
  .createServer(() => {})
  .listen(3602, () => console.log('Hoyo negro en 3602: acepto la conexión y nunca respondo'));
