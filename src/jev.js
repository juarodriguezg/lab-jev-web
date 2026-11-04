import crypto from "node:crypto";
import { EQUIPOS } from "./data.js";

const BASE = process.env.JEV_BASE_URL || "https://api.typesafe.ai";
export const MODELO = process.env.JEV_MODEL || "jev-latest";

export async function llamarJev(cuerpo) {
  if (process.env.JEV_MOCK === "1") return simular(cuerpo);
  const key = process.env.TYPESAFE_API_KEY;
  if (!key) throw new Error("El servidor no tiene TYPESAFE_API_KEY configurada");
  const r = await fetch(`${BASE}/v1/systemone`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(60_000),
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`Jev respondió ${r.status}: ${texto.slice(0, 300)}`);
  return JSON.parse(texto);
}

// Respuesta simulada y determinista para desarrollo (JEV_MOCK=1). No gasta saldo.
function simular(cuerpo) {
  const answers = {};
  let tokens = Math.round(JSON.stringify(cuerpo).length / 4);
  for (const [nombre, q] of Object.entries(cuerpo.questions)) {
    const h = crypto.createHash("md5").update(nombre + JSON.stringify(q.criteria)).digest();
    const r1 = h[0] / 255, r2 = h[1] / 255;
    if (q.type === "choice") {
      const id = nombre.split("_")[0];
      const pista = cuerpo._oro?.[id];
      const elegido = pista && r1 < 0.85 ? pista : EQUIPOS[h[2] % EQUIPOS.length];
      const conf = +(0.45 + r2 * 0.54).toFixed(3);
      const resto = (1 - conf) / (EQUIPOS.length - 1);
      answers[nombre] = {
        type: "choice", choice: elegido, confidence: conf,
        probabilities: Object.fromEntries(EQUIPOS.map((e) => [e, +(e === elegido ? conf : resto).toFixed(3)])),
      };
    } else {
      const id = nombre.split("_")[0];
      const real = cuerpo._oroUrg?.[id];
      const p = real ? 0.45 + r1 * 0.5 : 0.05 + r1 * 0.55;
      answers[nombre] = { type: "noul", noul: +p.toFixed(3) };
    }
  }
  return { model: "jev-simulado", answers, usage: { input_tokens: tokens, output_tokens: 0 } };
}
