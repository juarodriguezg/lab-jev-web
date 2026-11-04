// Lógica compartida entre el navegador (vista previa en vivo) y el servidor (calificación oficial).
export function normalizar(texto) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Cuenta coincidencias de palabras clave por equipo; empate o cero coincidencias → "tecnico".
export function clasificarReglas(texto, palabras) {
  const t = normalizar(texto);
  const conteo = {};
  for (const [eq, claves] of Object.entries(palabras)) conteo[eq] = claves.filter((k) => k && t.includes(k)).length;
  const mejor = Math.max(...Object.values(conteo));
  const ganadores = Object.keys(conteo).filter((e) => conteo[e] === mejor);
  return { equipo: mejor > 0 && ganadores.length === 1 ? ganadores[0] : "tecnico", conteo };
}

export function limpiarPalabras(palabras, equipos) {
  const out = {};
  for (const eq of equipos) {
    const lista = Array.isArray(palabras?.[eq]) ? palabras[eq] : [];
    out[eq] = [...new Set(lista.map((k) => normalizar(String(k))).filter(Boolean))];
  }
  return out;
}

export function validarPalabras(p) {
  const errores = [];
  for (const [eq, lista] of Object.entries(p)) {
    if (lista.length === 0) errores.push(`«${eq}» no tiene palabras clave`);
    if (lista.length > 6) errores.push(`«${eq}» tiene más de 6 palabras clave`);
    for (const k of lista) {
      if (k.length < 3) errores.push(`«${k}» es demasiado corta (mínimo 3 letras)`);
      if (k.split(" ").length > 2) errores.push(`«${k}» tiene más de 2 palabras: no copies frases de los mensajes`);
    }
  }
  return errores;
}

export const contarPalabras = (s) => (String(s || "").trim().match(/\S+/g) || []).length;

export function validarCriterios(c, equipos) {
  const errores = [];
  const textos = [];
  for (const eq of equipos) {
    const d = String(c?.equipo?.[eq] || "").trim();
    if (contarPalabras(d) < 4) errores.push(`La descripción de «${eq}» necesita al menos 4 palabras`);
    if (contarPalabras(d) > 40) errores.push(`La descripción de «${eq}» supera 40 palabras`);
    textos.push(d.toLowerCase());
  }
  for (const k of ["true", "false"]) {
    const d = String(c?.urgente?.[k] || "").trim();
    if (contarPalabras(d) < 4) errores.push(`La descripción de urgente=${k} necesita al menos 4 palabras`);
    if (contarPalabras(d) > 40) errores.push(`La descripción de urgente=${k} supera 40 palabras`);
    textos.push(d.toLowerCase());
  }
  if (new Set(textos).size !== textos.length) errores.push("Hay descripciones repetidas: cada opción debe ser distinta");
  if (textos.some((t) => /\b[mh]\d{2}\b/.test(t))) errores.push("No menciones ids de mensajes (m01, h03…) en los criterios");
  return errores;
}

// Construye el cuerpo de la petición a Jev: un state con todos los mensajes y 2 preguntas por mensaje.
export function construirPeticion(mensajes, criterios, modelo = "jev-latest") {
  const state = Object.fromEntries(mensajes.map((m) => [m.id, m.texto]));
  const questions = {};
  for (const m of mensajes) {
    questions[`${m.id}_equipo`] = {
      type: "choice",
      instructions: `Considera solo el mensaje '${m.id}' del estado. ¿Qué equipo debe atenderlo?`,
      criteria: criterios.equipo,
    };
    questions[`${m.id}_urgente`] = {
      type: "noul",
      instructions: `Considera solo el mensaje '${m.id}' del estado. ¿Es urgente?`,
      criteria: criterios.urgente,
    };
  }
  return { model: modelo, state, questions };
}

export function exactitudUmbral(resultados, umbral) {
  const ok = resultados.filter((r) => (r.urgenteP >= umbral) === r.urgenteReal).length;
  return ok / resultados.length;
}
