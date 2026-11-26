// src/services/tasas.service.js — conversión de tarifas de parqueadero a dólares (USD) para extranjeros
// Consume una API pública de tasas de cambio con timeout y degradación elegante (nunca lanza 500).
import 'dotenv/config';

const URL_TASAS_DEFECTO = 'https://open.er-api.com/v6/latest/USD';

export async function consultarTasaUsdCop() {
  const url = process.env.TASAS_API_URL || URL_TASAS_DEFECTO;

  // AbortSignal.timeout: si en 3 segundos el tercero no responde, abortamos
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(3000) });
  if (!respuesta.ok) {
    throw new Error(`La API respondió ${respuesta.status}`);
  }

  const datos = await respuesta.json();
  const tasaCop = datos.rates?.COP; // pesos colombianos por 1 dólar (USD)

  // Nunca asumas la forma de una respuesta ajena: si no trae la tasa numérica, es un fallo
  if (typeof tasaCop !== 'number' || tasaCop <= 0) {
    throw new Error('La respuesta no trae una tasa COP válida');
  }

  return tasaCop;
}

export async function precioEnDolares(precioCop) {
  try {
    const tasaCop = await consultarTasaUsdCop();
    return {
      cop: precioCop,
      usd: Number((precioCop / tasaCop).toFixed(2)),
      tasa: tasaCop,
      fuente: 'open.er-api.com',
    };
  } catch (error) {
    // Si el servicio externo falla o tarda más de 3s, degradamos con elegancia: la API sigue viva
    console.error('API de tasas no disponible:', error.message);
    return {
      cop: precioCop,
      usd: null,
      tasa: null,
      fuente: 'no-disponible',
    };
  }
}

export async function convertirTarifaParqueadero({ precioHora, precioDia }) {
  try {
    const tasaCop = await consultarTasaUsdCop();
    return {
      precioHora: {
        cop: precioHora,
        usd: Number((precioHora / tasaCop).toFixed(2)),
      },
      precioDia: {
        cop: precioDia,
        usd: Number((precioDia / tasaCop).toFixed(2)),
      },
      tasa: tasaCop,
      fuente: 'open.er-api.com',
    };
  } catch (error) {
    console.error('API de tasas no disponible:', error.message);
    return {
      precioHora: { cop: precioHora, usd: null },
      precioDia: { cop: precioDia, usd: null },
      tasa: null,
      fuente: 'no-disponible',
    };
  }
}
