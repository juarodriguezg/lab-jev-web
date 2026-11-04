import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "./db.js";
import { hashPassword, checkPassword, makeToken, readToken } from "./auth.js";
import { EQUIPOS, VISIBLES, OCULTOS, TODOS, MC, COSTO, PUNTOS, MAXIMO } from "./data.js";
import { llamarJev, MODELO } from "./jev.js";
import {
  clasificarReglas, limpiarPalabras, validarPalabras, validarCriterios,
  construirPeticion, exactitudUmbral,
} from "../public/shared.js";

// Solo cuentas institucionales: no se puede cambiar por variable de entorno.
const DOMINIO = "unal.edu.co";
const esInstitucional = (email) => /^[^@\s]+@unal\.edu\.co$/.test(email);
const MAX_JEV = Number(process.env.MAX_JEV_CALLS || 200);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";

export const app = express();
app.use(express.json({ limit: "50kb" }));
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
app.use(express.static(raiz));

const err = (res, code, msg) => res.status(code).json({ error: msg });
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error(e); err(res, 500, e.message || "Error interno"); });

// ---------- helpers ----------
async function cargar(uid) {
  const { rows } = await (await db()).query("SELECT * FROM usuarios WHERE id=$1", [uid]);
  return rows[0];
}
async function guardar(u) {
  const total = Object.values(u.puntos).flatMap((m) => Object.values(m)).reduce((a, b) => a + b, 0);
  await (await db()).query(
    "UPDATE usuarios SET estado=$2, puntos=$3, total=$4, actualizado=now() WHERE id=$1",
    [u.id, JSON.stringify(u.estado), JSON.stringify(u.puntos), total],
  );
  u.total = total;
}
const setP = (u, m, t, v) => { (u.puntos[m] ||= {})[t] = Math.max(u.puntos[m]?.[t] || 0, Math.round(v)); };
const getE = (u, m) => (u.estado[m] ||= {});

function resultadosJev(u) {
  if (!u.jev) return null;
  const reglas = u.estado.m1?.palabras;
  return TODOS.map((m) => {
    const eq = u.jev.answers[`${m.id}_equipo`] || {};
    const ur = u.jev.answers[`${m.id}_urgente`] || {};
    return {
      id: m.id, texto: m.texto, oculto: m.id.startsWith("h"),
      equipoReal: m.equipo, urgenteReal: m.urgente,
      equipoJev: eq.choice, confianza: eq.confidence, probs: eq.probabilities || {},
      urgenteP: ur.noul,
      equipoReglas: reglas ? clasificarReglas(m.texto, reglas).equipo : null,
    };
  });
}

function vistaUsuario(u) {
  return {
    nombre: u.nombre, email: u.email, total: u.total, puntos: u.puntos,
    estado: {
      m1: { palabras: u.estado.m1?.palabras, intentosOcultos: u.estado.m1?.intentosOcultos || 0, accOcultos: u.estado.m1?.accOcultos },
      m2: { criterios: u.estado.m2?.criterios },
      m3: { umbral: u.estado.m3?.umbral },
      mc: u.estado.mc || {},
    },
    jev: u.jev ? { modelo: u.jev.model, uso: u.jev.usage, resultados: resultadosJev(u) } : null,
    jevStatus: u.jev_status,
  };
}

async function usuario(req, res) {
  let uid = null;
  try { uid = readToken((req.headers.authorization || "").replace(/^Bearer /, "")); } catch {}
  if (!uid) { err(res, 401, "Sesión inválida o vencida: vuelve a ingresar"); return null; }
  const u = await cargar(uid);
  if (!u) { err(res, 401, "Usuario no encontrado"); return null; }
  req.u = u;
  return u;
}

// ---------- públicas ----------
app.get("/api/config", (req, res) => res.json({
  dominio: DOMINIO, maximo: MAXIMO, puntos: PUNTOS, equipos: EQUIPOS,
  visibles: VISIBLES, costo: COSTO, nOcultos: OCULTOS.length, modelo: MODELO,
}));

app.post("/api/registro", wrap(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const nombre = String(req.body.nombre || "").trim().slice(0, 60);
  const pw = String(req.body.password || "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err(res, 400, "Correo inválido");
  if (!esInstitucional(email)) return err(res, 400, `Solo se aceptan correos @${DOMINIO}`);
  if (nombre.length < 3) return err(res, 400, "Escribe tu nombre y apellido");
  if (pw.length < 6) return err(res, 400, "La contraseña debe tener al menos 6 caracteres");
  const d = await db();
  const ya = await d.query("SELECT 1 FROM usuarios WHERE email=$1", [email]);
  if (ya.rows.length) return err(res, 409, "Ese correo ya tiene cuenta: ingresa");
  const { rows } = await d.query(
    "INSERT INTO usuarios (email, nombre, pass_hash) VALUES ($1,$2,$3) RETURNING id",
    [email, nombre, hashPassword(pw)],
  );
  res.json({ token: makeToken(rows[0].id) });
}));

app.post("/api/login", wrap(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!esInstitucional(email)) return err(res, 400, `Solo se aceptan correos @${DOMINIO}`);
  const { rows } = await (await db()).query("SELECT id, pass_hash FROM usuarios WHERE email=$1", [email]);
  if (!rows[0] || !checkPassword(String(req.body.password || ""), rows[0].pass_hash)) return err(res, 401, "Correo o contraseña incorrectos");
  res.json({ token: makeToken(rows[0].id) });
}));

app.get("/api/podio", wrap(async (req, res) => {
  const { rows } = await (await db()).query("SELECT nombre, puntos, total FROM usuarios ORDER BY total DESC, actualizado ASC LIMIT 200");
  res.json(rows.map((r) => ({
    nombre: r.nombre, total: r.total,
    m1: sum(r.puntos.m1), m2: sum(r.puntos.m2), m3: sum(r.puntos.m3),
  })));
}));
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);

// ---------- con sesión ----------
app.get("/api/yo", wrap(async (req, res) => { if (await usuario(req, res)) res.json(vistaUsuario(req.u)); }));

app.post("/api/tarea/:mision/:tarea", wrap(async (req, res) => { if (await usuario(req, res)) await calificar(req, res); }));

async function calificar(req, res) {
  const u = req.u;
  const { mision, tarea } = req.params;
  const clave = `${mision}.${tarea}`;
  const b = req.body || {};
  if (!PUNTOS[mision]?.[tarea]) return err(res, 404, "Tarea inexistente");
  const max = PUNTOS[mision][tarea];

  // Opción múltiple: intentos ilimitados (no usa Jev); la explicación solo se muestra al acertar
  if (MC[clave]) {
    const mc = (u.estado.mc ||= {});
    if (u.puntos[mision]?.[tarea]) return err(res, 409, "Ya respondiste esta pregunta correctamente");
    const elegida = String(b.opcion || "");
    if (!/^[a-d]$/.test(elegida)) return err(res, 400, "Elige una opción");
    const ok = elegida === MC[clave].correcta;
    mc[clave] = elegida;
    if (ok) setP(u, mision, tarea, max);
    await guardar(u);
    return res.json({ ok, explicacion: ok ? MC[clave].explicacion : "Incorrecta: vuelve a intentarlo.", usuario: vistaUsuario(u) });
  }

  let resp = {};
  switch (clave) {
    case "m1.t1": { // reglas sobre los 12 visibles
      const palabras = limpiarPalabras(b.palabras, EQUIPOS);
      const errores = validarPalabras(palabras);
      if (errores.length) return err(res, 400, errores.join(" · "));
      if (u.jev_status) return err(res, 409, "Ya llamaste a Jev: tus reglas quedaron congeladas para comparar");
      const acc = VISIBLES.filter((m) => clasificarReglas(m.texto, palabras).equipo === m.equipo).length / VISIBLES.length;
      getE(u, "m1").palabras = palabras;
      const ok = acc >= 0.75;
      if (ok) setP(u, "m1", "t1", max);
      resp = { ok, acc, mensaje: ok ? "¡Reglas aceptadas!" : `Exactitud ${(acc * 100).toFixed(0)} %: necesitas ≥ 75 %` };
      break;
    }
    case "m1.t3": { // generalización: reglas guardadas sobre 8 ocultos (intentos ilimitados, cuenta el mejor)
      const e = getE(u, "m1");
      if (!u.puntos.m1?.t1) return err(res, 400, "Primero completa el reto 1 (reglas con ≥ 75 %)");
      if (u.jev_status) return err(res, 409, "Ya llamaste a Jev: este reto quedó cerrado");
      const acc = OCULTOS.filter((m) => clasificarReglas(m.texto, e.palabras).equipo === m.equipo).length / OCULTOS.length;
      e.intentosOcultos = (e.intentosOcultos || 0) + 1;
      e.accOcultos = Math.max(e.accOcultos || 0, acc);
      setP(u, "m1", "t3", max * acc);
      resp = { ok: acc >= 0.75, acc, mensaje: `Tus reglas aciertan ${Math.round(acc * 8)} de 8 mensajes que nunca viste (${(acc * 100).toFixed(0)} %)` };
      break;
    }
    case "m2.t1": { // criterios para Jev
      const c = {
        equipo: Object.fromEntries(EQUIPOS.map((q) => [q, String(b.criterios?.equipo?.[q] || "").trim()])),
        urgente: { true: String(b.criterios?.urgente?.true || "").trim(), false: String(b.criterios?.urgente?.false || "").trim() },
      };
      const errores = validarCriterios(c, EQUIPOS);
      if (errores.length) return err(res, 400, errores.join(" · "));
      if (u.jev_status) return err(res, 409, "Ya llamaste a Jev: tus criterios quedaron congelados");
      getE(u, "m2").criterios = c;
      setP(u, "m2", "t1", max);
      resp = { ok: true, mensaje: "Criterios guardados: son los que se enviarán a Jev" };
      break;
    }
    case "m2.t3": { // costo
      const correcto = (COSTO.tokens * COSTO.precioPorMillon) / 1e6;
      const v = Number(String(b.valor || "").replace(",", "."));
      const ok = Number.isFinite(v) && Math.abs(v - correcto) / correcto < 0.02;
      if (ok) setP(u, "m2", "t3", max);
      resp = { ok, mensaje: ok ? "Correcto" : "No es correcto: revisa las unidades (tokens → millones) e inténtalo de nuevo" };
      break;
    }
    case "m3.t2": { // mensaje con menor confianza (intentos ilimitados: se calcula sobre la respuesta ya guardada)
      const r = resultadosJev(u);
      if (!r) return err(res, 400, "Primero llama a Jev");
      const menor = r.reduce((a, x) => (x.confianza < a.confianza ? x : a)).id;
      const ok = b.id === menor;
      if (ok) setP(u, "m3", "t2", max);
      resp = { ok, mensaje: ok ? `Sí: ${menor} es donde Jev dudó más` : "No es ese: busca la fila con la confianza más baja" };
      break;
    }
    case "m3.t3": { // umbral óptimo de urgencia
      const r = resultadosJev(u);
      if (!r) return err(res, 400, "Primero llama a Jev");
      const umbral = Number(b.umbral);
      if (!(umbral > 0 && umbral < 1)) return err(res, 400, "Umbral inválido");
      const grid = Array.from({ length: 19 }, (_, i) => (i + 1) / 20);
      const mejor = Math.max(...grid.map((g) => exactitudUmbral(r, g)));
      const acc = exactitudUmbral(r, umbral);
      getE(u, "m3").umbral = umbral;
      const ok = acc >= mejor - 1e-9;
      setP(u, "m3", "t3", ok ? max : max * 0.5 * (acc / mejor));
      resp = { ok, acc, mensaje: ok ? `Umbral óptimo: ${(acc * 100).toFixed(0)} % de exactitud en urgencia` : `Exactitud ${(acc * 100).toFixed(0)} %: existe un umbral mejor` };
      break;
    }
    case "m3.t4": { // ¿quién generalizó mejor? (intentos ilimitados; la respuesta depende de los datos del estudiante)
      const r = resultadosJev(u);
      if (!r) return err(res, 400, "Primero llama a Jev");
      if (u.puntos.m3?.t4) return err(res, 409, "Ya respondiste correctamente");
      const oc = r.filter((x) => x.oculto);
      const aR = oc.filter((x) => x.equipoReglas === x.equipoReal).length;
      const aJ = oc.filter((x) => x.equipoJev === x.equipoReal).length;
      const correcta = aJ > aR ? "jev" : aR > aJ ? "reglas" : "empate";
      const ok = String(b.opcion || "") === correcta;
      if (ok) setP(u, "m3", "t4", max);
      resp = { ok, mensaje: ok ? `Correcto. En los ocultos: reglas ${aR}/8, Jev ${aJ}/8` : "No es esa: cuenta los aciertos de cada uno solo en los mensajes ocultos" };
      break;
    }
    default:
      return err(res, 400, "Esta tarea se califica automáticamente");
  }
  await guardar(u);
  res.json({ ...resp, usuario: vistaUsuario(u) });
}

// La única llamada a Jev por estudiante
app.post("/api/jev", wrap(async (req, res) => {
  const u = await usuario(req, res);
  if (!u) return;
  try {
    if (u.jev) return res.json({ usuario: vistaUsuario(u), mensaje: "Ya tenías tu respuesta guardada" });
    const criterios = u.estado.m2?.criterios;
    if (!criterios || !u.puntos.m2?.t1) return err(res, 400, "Primero guarda tus criterios en la misión 2");
    if (!u.puntos.m1?.t1) return err(res, 400, "Primero completa el reto 1 de la misión 1 (tus reglas se comparan con Jev)");
    const d = await db();
    const { rows: [{ n }] } = await d.query("SELECT count(*)::int AS n FROM usuarios WHERE jev_status IS NOT NULL");
    if (n >= MAX_JEV) return err(res, 429, "Se alcanzó el límite de llamadas del curso. Avísale al docente.");
    const lock = await d.query("UPDATE usuarios SET jev_status='pendiente' WHERE id=$1 AND jev_status IS NULL RETURNING id", [u.id]);
    if (!lock.rows.length) return err(res, 409, "Tu llamada ya está en curso o se hizo");

    const cuerpo = construirPeticion(TODOS, criterios, MODELO);
    if (process.env.JEV_MOCK === "1") {
      cuerpo._oro = Object.fromEntries(TODOS.map((m) => [m.id, m.equipo]));
      cuerpo._oroUrg = Object.fromEntries(TODOS.map((m) => [m.id, m.urgente]));
    }
    let r;
    try {
      r = await llamarJev(cuerpo);
    } catch (e) {
      await d.query("UPDATE usuarios SET jev_status=NULL WHERE id=$1", [u.id]); // permite reintentar
      throw e;
    }
    const faltan = TODOS.filter((m) => !r.answers?.[`${m.id}_equipo`] || !r.answers?.[`${m.id}_urgente`]);
    if (faltan.length) {
      await d.query("UPDATE usuarios SET jev_status=NULL WHERE id=$1", [u.id]);
      throw new Error("Respuesta de Jev incompleta");
    }
    u.jev = { model: r.model, usage: r.usage, answers: r.answers };
    u.jev_status = "ok";
    await d.query("UPDATE usuarios SET jev=$2, jev_status='ok' WHERE id=$1", [u.id, JSON.stringify(u.jev)]);
    const res3 = resultadosJev(u);
    const acc = res3.filter((x) => x.equipoJev === x.equipoReal).length / res3.length;
    setP(u, "m3", "t1", PUNTOS.m3.t1 * acc);
    await guardar(u);
    res.json({ usuario: vistaUsuario(u), mensaje: `Jev acertó el equipo en ${Math.round(acc * 20)} de 20 mensajes` });
  } catch (e) {
    console.error(e);
    err(res, 502, `No se pudo completar la llamada a Jev: ${e.message}`);
  }
}));

// ---------- docente ----------
function admin(req, res, next) {
  const t = req.query.token || (req.headers.authorization || "").replace(/^Bearer /, "");
  if (!ADMIN_TOKEN || t !== ADMIN_TOKEN) return err(res, 403, "Token de docente inválido");
  next();
}
app.get("/api/admin/export.csv", admin, wrap(async (req, res) => {
  const { rows } = await (await db()).query("SELECT * FROM usuarios ORDER BY total DESC");
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const cols = ["nombre", "email", "total", "m1", "m2", "m3", "llamo_jev", "tokens_jev", "actualizado"];
  const lineas = rows.map((r) => [
    r.nombre, r.email, r.total, sum(r.puntos.m1), sum(r.puntos.m2), sum(r.puntos.m3),
    r.jev_status || "", r.jev?.usage?.input_tokens || "", r.actualizado?.toISOString?.() || r.actualizado,
  ].map(esc).join(","));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=calificaciones_lab_jev.csv");
  res.send("﻿" + [cols.join(","), ...lineas].join("\n"));
}));
app.post("/api/admin/reset-password", admin, wrap(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const pw = String(req.body.password || "");
  if (pw.length < 6) return err(res, 400, "Contraseña muy corta");
  const r = await (await db()).query("UPDATE usuarios SET pass_hash=$2 WHERE email=$1 RETURNING id", [email, hashPassword(pw)]);
  res.json({ ok: r.rows.length > 0 });
}));
app.get("/api/admin/resumen", admin, wrap(async (req, res) => {
  const { rows: [r] } = await (await db()).query(
    "SELECT count(*)::int AS usuarios, count(jev)::int AS llamadas, coalesce(sum((jev->'usage'->>'input_tokens')::int),0)::int AS tokens FROM usuarios");
  res.json({ ...r, costoUSD: (r.tokens * 0.042) / 1e6, limiteLlamadas: MAX_JEV });
}));

app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(raiz, "index.html")));
