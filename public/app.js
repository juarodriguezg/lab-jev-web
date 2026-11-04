import { clasificarReglas, limpiarPalabras, validarPalabras, validarCriterios, construirPeticion, exactitudUmbral } from "/shared.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pct = (x) => `${Math.round((x || 0) * 100)}%`;

let cfg = null, yo = null;
let token = localStorage.getItem("jevlab_token");
const borrador = { palabras: null, criterios: null, sel: null, umbral: 0.5, confirmar: false };

async function api(ruta, body) {
  const r = await fetch(ruta, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && token) { salir(); throw new Error(data.error || "Sesión vencida"); }
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
function toast(msg, ms = 3500) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms); }
function salir() { token = null; yo = null; localStorage.removeItem("jevlab_token"); render(); }

const pts = (m, t) => yo?.puntos?.[m]?.[t] || 0;
const ptsM = (m) => Object.values(yo?.puntos?.[m] || {}).reduce((a, b) => a + b, 0);
const maxM = (m) => Object.values(cfg.puntos[m]).reduce((a, b) => a + b, 0);

// ---------------- login ----------------
function vistaLogin(modo = "ingresar") {
  $("#barra").hidden = true;
  $("#app").innerHTML = `
  <section class="portada"><div>
  <span class="tag">TypeSafe · PLN UNAL 2026-2</span>
  <div class="gigante">JEV</div><p class="sub">Laboratorio: decisiones estructuradas<br>con probabilidades</p>
  <div class="card login">
    <h2>Entra a la práctica</h2>
    <p>Tres misiones sobre clasificación de texto: reglas con palabras clave contra <b>Jev</b>, un modelo que responde con probabilidades. Una sola llamada real a la API por estudiante. Tus puntos van al podio.</p>
    <div class="tabs"><button data-m="ingresar" class="${modo === "ingresar" ? "on" : ""}">Ingresar</button><button data-m="crear" class="${modo === "crear" ? "on" : ""}">Crear cuenta</button></div>
    <form id="f-login">
      ${modo === "crear" ? `<label>Nombre y apellido</label><input type="text" name="nombre" required autocomplete="name">` : ""}
      <label>Correo UNAL</label><input type="email" name="email" required pattern=".+@${esc(cfg.dominio).replace(/\./g, "\\.")}" title="Solo cuentas @${esc(cfg.dominio)}" placeholder="usuario@${esc(cfg.dominio)}" autocomplete="email">
      <label>Contraseña</label><input type="password" name="password" required minlength="6" autocomplete="${modo === "crear" ? "new-password" : "current-password"}">
      <div class="espacio"></div>
      <button class="btn ancho">${modo === "crear" ? "Crear cuenta" : "Ingresar"}</button>
      <div class="error" id="e-login"></div>
    </form>
    <p class="nota">Solo se aceptan direcciones terminadas en <code>@${esc(cfg.dominio)}</code>. ¿Olvidaste tu contraseña? Pídele al monitor que la restablezca.</p>
  </div></div>
  <div class="circulos" aria-hidden="true"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></div></section>`;
  $$(".tabs button").forEach((b) => (b.onclick = () => vistaLogin(b.dataset.m)));
  $("#f-login").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api(modo === "crear" ? "/api/registro" : "/api/login", f);
      token = r.token; localStorage.setItem("jevlab_token", token);
      await cargarYo(); location.hash = "#/"; render();
    } catch (er) { $("#e-login").textContent = er.message; }
  };
}

async function cargarYo() { yo = await api("/api/yo"); }

// ---------------- estructura ----------------
const LEMAS = { m1: "Las reglas leen palabras; no entienden contexto.", m2: "Lo que escribas en los criterios define la clase.", m3: "Jev evalúa · tu código decide." };
function cabecera(m, tag, titulo, intro) {
  const p = ptsM(m), mx = maxM(m);
  return `<section class="card cabecera">
    <div><span class="tag">${tag}</span><h1>${titulo}</h1><p style="max-width:720px">${intro}</p><p class="lema">${LEMAS[m]}</p></div>
    <div class="anillo" style="--p:${(p / mx) * 100}"><div><span><b>${p}</b><small>/ ${mx} pts</small></span></div></div>
  </section><div class="espacio"></div>`;
}
function reto(m, t, num, titulo, cuerpo) {
  const p = pts(m, t), mx = cfg.puntos[m][t];
  return `<div class="card reto ${p ? "hecho" : ""}" id="r-${m}-${t}">
    <div class="reto-cab"><h3>${num} · ${titulo}</h3><span class="reto-pts">${p ? `${p} / ` : ""}${mx} pts</span></div>${cuerpo}</div>`;
}
function mc(m, t, num, titulo, enunciado, opciones) {
  const clave = `${m}.${t}`, elegida = yo.estado.mc[clave];
  const ok = pts(m, t) > 0;
  const html = `<p>${enunciado}</p>` + Object.entries(opciones).map(([k, v]) =>
    `<button class="opcion ${elegida === k ? (ok ? "ok" : "mal") : ""}" data-mc="${clave}" data-op="${k}" ${ok || elegida === k ? "disabled" : ""}><b>${k.toUpperCase()}</b><span>${v}</span></button>`).join("")
    + (ok ? `<div class="resultado ok">Correcto.</div>` : elegida ? `<div class="resultado mal">Incorrecta: intenta de nuevo.</div>` : `<p class="nota">Puedes intentarlo las veces que necesites.</p>`);
  return reto(m, t, num, titulo, html);
}
function enlazarMC() {
  $$("[data-mc]").forEach((b) => (b.onclick = async () => {
    const [m, t] = b.dataset.mc.split(".");
    try {
      const r = await api(`/api/tarea/${m}/${t}`, { opcion: b.dataset.op });
      yo = r.usuario; toast((r.ok ? "✔ " : "✘ ") + r.explicacion, 6000); render();
    } catch (e) { toast(e.message); }
  }));
}
async function enviar(m, t, body, el) {
  try {
    const r = await api(`/api/tarea/${m}/${t}`, body);
    yo = r.usuario; render();
    const box = $(`#res-${m}-${t}`);
    if (box) { box.className = `resultado ${r.ok ? "ok" : "mal"}`; box.textContent = r.mensaje; box.hidden = false; }
  } catch (e) {
    const box = $(`#res-${m}-${t}`);
    if (box) { box.className = "resultado mal"; box.textContent = e.message; box.hidden = false; } else toast(e.message);
  }
}

// ---------------- inicio ----------------
function vistaInicio() {
  const tarj = [
    ["m1", "1", "Reglas que se rompen", "Escribe palabras clave para enrutar mensajes y mira cómo fallan con mensajes que nunca viste.", "Sin Jev · normalización"],
    ["m2", "2", "Pregúntale bien a Jev", "Diseña las preguntas tipadas (choice y noul) que se enviarán al modelo. Tus descripciones son el prompt.", "Sin Jev · diseño"],
    ["m3", "3", "Una sola llamada", "Envía 20 mensajes y 40 preguntas en una petición. Interpreta probabilidades, umbrales y generalización.", "Jev · 1 llamada"],
  ];
  return `<section><span class="tag">Procesamiento de lenguaje natural · UNAL 2026-2</span>
    <h1>Jev Lab</h1>
    <p style="max-width:760px">Una tienda en línea recibe mensajes de clientes y debe enviarlos al equipo correcto (<code>facturacion</code>, <code>envios</code>, <code>tecnico</code>, <code>cuenta</code>) y detectar los urgentes.
    Lo resolverás con <b>reglas</b> y con <b>Jev</b>, un modelo de decisión que no genera texto: devuelve probabilidades.</p>
    <p class="nota">Hola, <b>${esc(yo.nombre)}</b>. Llevas <b>${yo.total}</b> de ${cfg.maximo} puntos.</p></section>
    <div class="grid g3">${tarj.map(([m, n, t, d, s], i) => `<a class="card mision-card ${["", "tenue", "azul"][i]}" href="#/${m}"><span class="num">${n}</span><h3 style="margin-top:12px">${t}</h3><p style="margin:0">${d}</p>
      <div class="pie"><span>${s}</span><b>${ptsM(m)} / ${maxM(m)}</b></div></a>`).join("")}</div>
    <p class="lema">Jev evalúa · el código decide · el LLM genera</p>
    <p class="nota">¿Primera vez con Jev? Lee la <a href="#/guia">guía de una página</a>.</p>`;
}

function vistaGuia() {
  return `<section class="card"><span class="tag">Guía</span><h1>¿Qué es Jev?</h1>
  <p>Jev es el modelo de decisión de TypeSafe AI. En vez de generar texto, recibe un <code>state</code> (el texto a evaluar) y un mapa de <code>questions</code> tipadas, y devuelve <b>números</b>:</p>
  <ul class="limpia"><li><p><code>noul</code>: sí/no → la probabilidad de «sí».</p></li><li><p><code>choice</code>: una opción entre varias → la elegida, su <code>confidence</code> y las <code>probabilities</code> de todas.</p></li><li><p><code>score</code>: posición en una escala ordenada.</p></li></ul>
  <pre>POST https://api.typesafe.ai/v1/systemone
{ "model": "jev-latest",
  "state": { "m01": "Me cobraron dos veces…", "m02": "…" },
  "questions": {
    "m01_equipo":  { "type": "choice", "instructions": "…", "criteria": { "facturacion": "…", "envios": "…" } },
    "m01_urgente": { "type": "noul",   "instructions": "…", "criteria": { "true": "…", "false": "…" } } } }</pre>
  <p>Solo cobra los tokens de entrada (unos $0,042 por millón). Tu llamada se hace desde el servidor del lab, así que nunca ves ni necesitas la API key.</p>
  <h3>Cómo se califica</h3>
  <p>Todo se verifica en el servidor. Solo la llamada a Jev es de un único intento; todo lo demás lo puedes repetir hasta acertar. En la misión 3 los puntos dependen de qué tan bien funcionaron <b>tus</b> criterios.</p></section>`;
}

// ---------------- misión 1 ----------------
function vistaM1() {
  const e = yo.estado.m1;
  borrador.palabras ||= e.palabras || { facturacion: ["cobr", "factura"], envios: ["envio"], tecnico: ["app"], cuenta: ["sesion"] };
  const congelado = !!yo.jevStatus;
  return cabecera("m1", "Misión 1 · Sin Jev · ~10 min", "Reglas que se rompen",
    "Escribe hasta 6 palabras clave por equipo. El clasificador normaliza el texto, cuenta coincidencias y elige el equipo con más; si empata o no hay ninguna, responde <code>tecnico</code>. La tabla se actualiza mientras escribes.")
  + `<div class="grid g2">
    <div class="card"><h3>Tus palabras clave</h3><p class="nota">Separadas por comas. Se normalizan solas (minúsculas, sin tildes). Sirven raíces como <code>cobr</code> → cobro, cobraron.</p>
      ${cfg.equipos.map((q) => `<label>${q}</label><input type="text" data-kw="${q}" value="${esc((borrador.palabras[q] || []).join(", "))}" ${congelado ? "disabled" : ""}>`).join("")}
      <div class="stats" id="m1-stats"></div><div class="error" id="m1-err"></div></div>
    <div class="card"><h3>Los 12 mensajes que conoces</h3><div class="tabla-wrap"><table><thead><tr><th>Mensaje</th><th>Reglas</th><th>Verdad</th></tr></thead><tbody id="m1-tabla"></tbody></table></div></div>
  </div><div class="espacio"></div>
  <div class="grid g2">
    ${reto("m1", "t1", "1", "Reglas que funcionan", `<p>Consigue ≥ 75 % de exactitud en los 12 mensajes. Tus reglas quedan guardadas y luego se comparan con Jev.</p>
      <button class="btn" id="m1-t1" ${congelado ? "disabled" : ""}>Verificar reglas</button><div id="res-m1-t1" class="resultado" hidden></div>`)}
    ${mc("m1", "t2", "2", "Normalización", "¿Qué devuelve <code>normalizar(«¡Contraseña INCORRECTA!»)</code>?", {
      a: "<code>contrasena incorrecta</code>", b: "<code>contraseña incorrecta</code>", c: "<code>contrasena incorrecta!</code>", d: "<code>Contrasena Incorrecta</code>" })}
    ${reto("m1", "t3", "3", "Mensajes que nunca viste", `<p>Probamos tus reglas guardadas en <b>${cfg.nOcultos} mensajes ocultos</b> escritos con otras palabras. Ganas puntos proporcionales a la exactitud. Puedes repetirlo y cuenta el mejor resultado. Se cierra cuando llames a Jev.</p>
      <div class="fila"><button class="btn sec" id="m1-t3" ${!pts("m1", "t1") || congelado ? "disabled" : ""}>Probar en ocultos</button><span class="nota">${e.accOcultos != null ? `Mejor resultado: ${pct(e.accOcultos)}` : ""}</span></div>
      <div id="res-m1-t3" class="resultado" hidden></div>`)}
    ${mc("m1", "t4", "4", "El límite de las reglas", "Mensaje: «No tengo ningún problema con la app, solo quiero saber cuándo llega mi pedido». ¿Cuál es el riesgo de un clasificador por conteo de palabras clave?", {
      a: "Ninguno: «pedido» siempre gana", b: "Falla porque el mensaje es demasiado largo",
      c: "Cuenta «app» como evidencia de técnico aunque la frase la niega: no entiende negación ni contexto", d: "No puede procesar signos de puntuación" })}
  </div>`;
}
function enlazarM1() {
  const actualizar = () => {
    for (const i of $$("[data-kw]")) borrador.palabras[i.dataset.kw] = i.value.split(",").map((s) => s.trim()).filter(Boolean);
    const p = limpiarPalabras(borrador.palabras, cfg.equipos);
    const errores = validarPalabras(p);
    let ok = 0, sin = 0;
    $("#m1-tabla").innerHTML = cfg.visibles.map((m) => {
      const r = clasificarReglas(m.texto, p); const bien = r.equipo === m.equipo; ok += bien;
      if (Math.max(...Object.values(r.conteo)) === 0) sin++;
      return `<tr><td>${esc(m.texto)}</td><td class="eq ${bien ? "si" : "no"}">${r.equipo}</td><td class="eq">${m.equipo}</td></tr>`;
    }).join("");
    $("#m1-stats").innerHTML = `<div class="stat"><small>Aciertos</small><b>${ok}/12</b></div><div class="stat"><small>Exactitud</small><b>${pct(ok / 12)}</b></div>
      <div class="stat"><small>Sin coincidencia</small><b>${sin}</b></div><div class="stat"><small>Palabras</small><b>${Object.values(p).flat().length}</b></div>`;
    $("#m1-err").textContent = errores.join(" · ");
  };
  $$("[data-kw]").forEach((i) => (i.oninput = actualizar));
  actualizar();
  $("#m1-t1").onclick = () => enviar("m1", "t1", { palabras: borrador.palabras });
  $("#m1-t3").onclick = () => enviar("m1", "t3", {});
}

// ---------------- misión 2 ----------------
function vistaM2() {
  borrador.criterios ||= yo.estado.m2.criterios || { equipo: Object.fromEntries(cfg.equipos.map((q) => [q, ""])), urgente: { true: "", false: "" } };
  const c = borrador.criterios, congelado = !!yo.jevStatus;
  return cabecera("m2", "Misión 2 · Sin Jev · ~10 min", "Pregúntale bien a Jev",
    "Jev no lee un prompt libre: lee <b>preguntas tipadas</b>. Para cada mensaje enviaremos una pregunta <code>choice</code> (¿qué equipo?) y una <code>noul</code> (¿es urgente?). Lo que escribas aquí es lo único que guía al modelo, y de eso dependen tus puntos en la misión 3.")
  + `<div class="grid g2">
    <div class="card"><h3>Criterios</h3><p class="nota">Entre 4 y 40 palabras cada uno, todos distintos. Describe <b>tipos de casos</b>, no copies mensajes.</p>
      ${cfg.equipos.map((q) => `<label>choice · ${q}</label><textarea data-ce="${q}" rows="2" ${congelado ? "disabled" : ""}>${esc(c.equipo[q])}</textarea>`).join("")}
      <label>noul · urgente = true</label><textarea data-cu="true" rows="2" ${congelado ? "disabled" : ""}>${esc(c.urgente.true)}</textarea>
      <label>noul · urgente = false</label><textarea data-cu="false" rows="2" ${congelado ? "disabled" : ""}>${esc(c.urgente.false)}</textarea>
      <div class="error" id="m2-err"></div></div>
    <div class="card"><h3>Vista previa de la petición</h3><p class="nota">Así se verán las dos preguntas del mensaje <code>m01</code>. La petición real lleva 20 mensajes y 40 preguntas.</p>
      <pre id="m2-pre"></pre><div class="stats" id="m2-stats" style="grid-template-columns:repeat(3,1fr)"></div></div>
  </div><div class="espacio"></div>
  <div class="grid g2">
    ${reto("m2", "t1", "1", "Guardar criterios", `<p>Se validan y se guardan en el servidor. Puedes cambiarlos hasta que llames a Jev.</p>
      <button class="btn" id="m2-t1" ${congelado ? "disabled" : ""}>Guardar criterios</button><div id="res-m2-t1" class="resultado" hidden></div>`)}
    ${mc("m2", "t2", "2", "¿Qué devuelve noul?", "En una pregunta de tipo <code>noul</code>, ¿qué devuelve Jev?", {
      a: "El texto «sí» o «no»", b: "Un número entre 0 y 1: la probabilidad de que la respuesta sea «sí»", c: "Un puntaje entero de 1 a 10", d: "La opción elegida y una explicación en texto" })}
    ${reto("m2", "t3", "3", "Calcula el costo", `<p>La respuesta de Jev reporta <code>usage.input_tokens = ${cfg.costo.tokens.toLocaleString("es-CO")}</code> y el precio es <b>$${cfg.costo.precioPorMillon}</b> por millón de tokens de entrada (la salida no se cobra). ¿Cuántos <b>USD</b> cuesta esa llamada?</p>
      <div class="fila"><input type="text" id="m2-costo" placeholder="p. ej. 0.0001" style="max-width:200px"><button class="btn sec" id="m2-t3" ${pts("m2", "t3") ? "disabled" : ""}>Comprobar</button></div>
      <p class="nota">Puedes intentarlo las veces que necesites.</p><div id="res-m2-t3" class="resultado" hidden></div>`)}
    ${mc("m2", "t4", "4", "Una petición, muchas preguntas", "¿Por qué enviamos los 20 mensajes en un solo <code>state</code> con 40 preguntas, en vez de hacer 20 llamadas?", {
      a: "Porque Jev no acepta textos cortos", b: "Porque así Jev puede ver las etiquetas verdaderas",
      c: "Porque el modelo siempre es más exacto con más texto", d: "Porque las preguntas comparten el mismo state: una petición es más barata y rápida, y en este lab solo hay una llamada" })}
  </div>`;
}
function enlazarM2() {
  const actualizar = () => {
    $$("[data-ce]").forEach((t) => (borrador.criterios.equipo[t.dataset.ce] = t.value));
    $$("[data-cu]").forEach((t) => (borrador.criterios.urgente[t.dataset.cu] = t.value));
    const errores = validarCriterios(borrador.criterios, cfg.equipos);
    $("#m2-err").textContent = errores.join(" · ");
    const una = construirPeticion([cfg.visibles[0]], borrador.criterios);
    $("#m2-pre").textContent = JSON.stringify(una.questions, null, 2);
    const doce = construirPeticion(cfg.visibles, borrador.criterios);
    const tokens = (JSON.stringify(doce).length / 4) * (20 / 12);
    $("#m2-stats").innerHTML = `<div class="stat"><small>Preguntas</small><b>40</b></div><div class="stat"><small>Tokens aprox.</small><b>${Math.round(tokens).toLocaleString("es-CO")}</b></div>
      <div class="stat"><small>Costo aprox.</small><b>$${((tokens * 0.042) / 1e6).toFixed(5)}</b></div>`;
  };
  $$("[data-ce],[data-cu]").forEach((t) => (t.oninput = actualizar));
  actualizar();
  $("#m2-t1").onclick = () => enviar("m2", "t1", { criterios: borrador.criterios });
  $("#m2-t3").onclick = () => enviar("m2", "t3", { valor: $("#m2-costo").value });
}

// ---------------- misión 3 ----------------
function vistaM3() {
  const intro = "Una sola petición con 20 mensajes (los 12 que conoces y 8 ocultos) y 40 preguntas, usando <b>tus</b> criterios. La respuesta queda guardada: puedes analizarla todas las veces que quieras sin gastar saldo.";
  if (!yo.jev) {
    const listo1 = pts("m1", "t1") > 0, listo2 = pts("m2", "t1") > 0;
    return cabecera("m3", "Misión 3 · Jev · 1 llamada", "Una sola llamada", intro) + `
    <div class="card tenue"><h3>Antes de enviar</h3>
      <p>${listo1 ? "✅" : "⬜"} Reglas guardadas (misión 1, reto 1): se comparan con Jev.<br>${listo2 ? "✅" : "⬜"} Criterios guardados (misión 2, reto 1): son los que lee Jev.</p>
      <p class="nota">Al enviar se congelan tus reglas y tus criterios. Asegúrate de que sean los definitivos.</p>
      <button class="btn" id="m3-jev" ${listo1 && listo2 ? "" : "disabled"}>${borrador.confirmar ? "Sí, enviar ahora (no se puede repetir)" : "Enviar a Jev"}</button>
      ${borrador.confirmar ? `<button class="btn sec" id="m3-cancel">Cancelar</button>` : ""}
      <div id="res-jev" class="resultado" hidden></div></div>`;
  }
  const r = yo.jev.resultados;
  const acc = (f, filtro) => { const s = r.filter(filtro); return s.filter(f).length / s.length; };
  const jV = acc((x) => x.equipoJev === x.equipoReal, (x) => !x.oculto), jO = acc((x) => x.equipoJev === x.equipoReal, (x) => x.oculto);
  const rV = acc((x) => x.equipoReglas === x.equipoReal, (x) => !x.oculto), rO = acc((x) => x.equipoReglas === x.equipoReal, (x) => x.oculto);
  borrador.umbral = yo.estado.m3.umbral ?? borrador.umbral;
  return cabecera("m3", "Misión 3 · Jev · 1 llamada", "Una sola llamada", intro) + `
  <div class="card"><div class="fila" style="justify-content:space-between"><h3>Resultados</h3><span class="nota">modelo <code>${esc(yo.jev.modelo)}</code> · ${yo.jev.uso?.input_tokens ?? "?"} tokens de entrada</span></div>
    <div class="stats"><div class="stat azul"><small>Jev · conocidos</small><b>${pct(jV)}</b></div><div class="stat azul"><small>Jev · ocultos</small><b>${pct(jO)}</b></div>
      <div class="stat"><small>Reglas · conocidos</small><b>${pct(rV)}</b></div><div class="stat"><small>Reglas · ocultos</small><b>${pct(rO)}</b></div></div>
    <p class="nota">Haz clic en una fila para seleccionarla (reto 2).</p>
    <div class="tabla-wrap"><table><thead><tr><th>Id</th><th>Mensaje</th><th>Reglas</th><th>Jev</th><th>Confianza</th><th>P(urgente)</th><th>Verdad</th></tr></thead><tbody>
    ${r.map((x) => `<tr class="clic ${borrador.sel === x.id ? "sel" : ""}" data-id="${x.id}"><td class="eq">${x.id}${x.oculto ? '<br><span class="oculto-tag">oculto</span>' : ""}</td><td>${esc(x.texto)}</td>
      <td class="eq ${x.equipoReglas === x.equipoReal ? "si" : "no"}">${x.equipoReglas ?? "—"}</td>
      <td class="eq ${x.equipoJev === x.equipoReal ? "si" : "no"}">${x.equipoJev}</td>
      <td class="eq">${(x.confianza ?? 0).toFixed(2)}<div class="barra-p"><i style="width:${(x.confianza || 0) * 100}%"></i></div></td>
      <td class="eq">${(x.urgenteP ?? 0).toFixed(2)}</td><td class="eq">${x.equipoReal}<br>${x.urgenteReal ? "urgente" : "—"}</td></tr>`).join("")}
    </tbody></table></div></div><div class="espacio"></div>
  <div class="grid g2">
    ${reto("m3", "t1", "1", "Calidad de tus criterios", `<p>Automático: proporcional a la exactitud de Jev en el equipo de los 20 mensajes con <b>tus</b> descripciones.</p>`)}
    ${reto("m3", "t2", "2", "¿Dónde dudó Jev?", `<p>Selecciona en la tabla el mensaje con <b>menor confianza</b> en el equipo. Puedes intentarlo varias veces.</p>
      <div class="fila"><span class="nota">Seleccionado: <b id="m3-sel">${borrador.sel || "ninguno"}</b></span><button class="btn sec" id="m3-t2" ${pts("m3", "t2") ? "disabled" : ""}>Comprobar</button></div>
      <div id="res-m3-t2" class="resultado" hidden></div>`)}
    ${reto("m3", "t3", "3", "Elige el umbral de urgencia", `<p>Jev da <code>P(urgente)</code>. Tú decides a partir de qué valor un mensaje es urgente. Encuentra el umbral que <b>maximiza</b> la exactitud en los 20 mensajes.</p>
      <div class="fila" style="justify-content:space-between"><span class="nota">umbral</span><b class="eq" id="m3-u">${borrador.umbral.toFixed(2)}</b></div>
      <input type="range" min="0.05" max="0.95" step="0.05" value="${borrador.umbral}" id="m3-rango">
      <div class="stats" style="grid-template-columns:repeat(2,1fr)"><div class="stat"><small>Exactitud urgencia</small><b id="m3-acc"></b></div><div class="stat"><small>Marcados urgentes</small><b id="m3-n"></b></div></div>
      <button class="btn sec" id="m3-t3">Verificar umbral</button><div id="res-m3-t3" class="resultado" hidden></div>`)}
    ${reto("m3", "t4", "4", "¿Quién generalizó mejor?", `<p>Mira solo los <b>8 mensajes ocultos</b>. ¿Quién acertó más veces el equipo?</p>
      ${[["jev", "Jev"], ["reglas", "Mis reglas"], ["empate", "Empate"]].map(([k, v]) => `<button class="opcion" data-gen="${k}" ${pts("m3", "t4") ? "disabled" : ""}><span>${v}</span></button>`).join("")}
      <div id="res-m3-t4" class="resultado ok" ${pts("m3", "t4") ? "" : "hidden"}>${pts("m3", "t4") ? "Correcto." : ""}</div>`)}
  </div>`;
}
function enlazarM3() {
  if (!yo.jev) {
    const b = $("#m3-jev");
    b.onclick = async () => {
      if (!borrador.confirmar) { borrador.confirmar = true; return render(); }
      b.disabled = true; b.textContent = "Consultando a Jev…";
      try { const r = await api("/api/jev", {}); yo = r.usuario; borrador.confirmar = false; toast(r.mensaje, 5000); render(); }
      catch (e) { borrador.confirmar = false; render(); const box = $("#res-jev"); box.hidden = false; box.className = "resultado mal"; box.textContent = e.message; }
    };
    const c = $("#m3-cancel"); if (c) c.onclick = () => { borrador.confirmar = false; render(); };
    return;
  }
  $$("tr[data-id]").forEach((tr) => (tr.onclick = () => {
    borrador.sel = tr.dataset.id; $$("tr[data-id]").forEach((x) => x.classList.toggle("sel", x === tr)); $("#m3-sel").textContent = borrador.sel;
  }));
  $("#m3-t2").onclick = () => borrador.sel ? enviar("m3", "t2", { id: borrador.sel }) : toast("Selecciona una fila de la tabla");
  const rango = $("#m3-rango");
  const upd = () => {
    borrador.umbral = Number(rango.value);
    $("#m3-u").textContent = borrador.umbral.toFixed(2);
    $("#m3-acc").textContent = pct(exactitudUmbral(yo.jev.resultados, borrador.umbral));
    $("#m3-n").textContent = yo.jev.resultados.filter((x) => x.urgenteP >= borrador.umbral).length + " / 20";
  };
  rango.oninput = upd; upd();
  $("#m3-t3").onclick = () => enviar("m3", "t3", { umbral: borrador.umbral });
  $$("[data-gen]").forEach((b) => (b.onclick = () => enviar("m3", "t4", { opcion: b.dataset.gen })));
}

// ---------------- podio ----------------
async function vistaPodio() {
  const filas = await api("/api/podio");
  const top = filas.slice(0, 3);
  const orden = [top[1], top[0], top[2]];
  $("#app").innerHTML = `<section class="card"><span class="tag">En vivo</span><h1>Podio</h1>
    <p>${filas.length} participantes · máximo ${cfg.maximo} pts</p>
    <div class="podio">${orden.map((f, i) => f ? `<div class="${["p2", "p1", "p3"][i]}" style="height:${[70, 100, 55][i]}%"><b>${f.total}</b><span>${esc(f.nombre)}</span><small class="nota">#${[2, 1, 3][i]}</small></div>` : "").join("")}</div>
    <div class="tabla-wrap"><table><thead><tr><th>#</th><th>Nombre</th><th>M1</th><th>M2</th><th>M3</th><th>Total</th></tr></thead><tbody>
    ${filas.map((f, i) => `<tr ${f.nombre === yo.nombre ? 'class="sel"' : ""}><td class="eq">${i + 1}</td><td>${esc(f.nombre)}</td><td class="eq">${f.m1}</td><td class="eq">${f.m2}</td><td class="eq">${f.m3}</td><td class="eq"><b>${f.total}</b></td></tr>`).join("")}
    </tbody></table></div></section>`;
}

// ---------------- router ----------------
async function render() {
  if (!cfg) cfg = await api("/api/config");
  if (!token) return vistaLogin();
  if (!yo) { try { await cargarYo(); } catch { return; } }
  $("#barra").hidden = false;
  $("#yo-nombre").textContent = yo.nombre;
  $("#yo-total").textContent = yo.total;
  const ruta = (location.hash.replace(/^#\/?/, "") || "inicio");
  $$("nav a").forEach((a) => a.classList.toggle("activo", a.dataset.r === ruta));
  const y = window.scrollY;
  try {
    if (ruta === "m1") { $("#app").innerHTML = vistaM1(); enlazarM1(); }
    else if (ruta === "m2") { $("#app").innerHTML = vistaM2(); enlazarM2(); }
    else if (ruta === "m3") { $("#app").innerHTML = vistaM3(); enlazarM3(); }
    else if (ruta === "podio") await vistaPodio();
    else if (ruta === "guia") $("#app").innerHTML = vistaGuia();
    else $("#app").innerHTML = vistaInicio();
    enlazarMC();
  } catch (e) { $("#app").innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p></div>`; }
  render.ultima === ruta ? window.scrollTo(0, y) : window.scrollTo(0, 0);
  render.ultima = ruta;
}
window.addEventListener("hashchange", render);
$("#salir").onclick = salir;
render();
