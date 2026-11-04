# Jev Lab · PLN UNAL 2026-2

Práctica web: clasificar mensajes de clientes con **reglas** vs. **Jev** (modelo de decisión de TypeSafe AI).
3 misiones (2 sin Jev, 1 con **una sola** llamada por estudiante), podio en vivo y exportación de notas.

```
server.js          → arranca el servidor (Railway / local)
api/index.js       → entrada para Vercel
src/app.js         → API: registro, login, calificación, llamada a Jev, podio, admin
src/data.js        → mensajes, respuestas correctas y puntajes (solo servidor)
src/jev.js         → cliente de Jev (+ modo simulado)
src/db.js          → Postgres (DATABASE_URL) o PGlite local
public/            → la página (HTML + JS sin frameworks)
```

**¿Por qué hace falta backend?** La API key de Jev no puede ir en el navegador (cualquiera la copiaría y gastaría tus $5).
El servidor guarda la key, hace la llamada, impide que alguien llame dos veces y califica todo, para que el podio no se pueda falsear.

## 1. Probar en tu computador

```bash
npm install
JEV_MOCK=1 npm start            # http://localhost:3000, sin gastar saldo, base de datos local en ./data
```

Antes de la clase, prueba la key real una vez (cuesta menos de $0.001):

```bash
TYPESAFE_API_KEY=tu_key npm run probar-jev
```

## 2. Desplegar en Railway (recomendado: servidor + Postgres en un mismo proyecto)

1. Sube esta carpeta a un repositorio de GitHub (el `.gitignore` ya excluye `.env` y `node_modules`).
2. En [railway.com](https://railway.com): **New Project → Deploy from GitHub repo** → elige el repo.
3. En el proyecto: **+ Create → Database → PostgreSQL**.
4. En el servicio web → **Variables**:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (referencia a la base creada)
   - `TYPESAFE_API_KEY`, `SESSION_SECRET`, `ADMIN_TOKEN` (ver `.env.example`)
5. **Settings → Networking → Generate Domain**. Railway detecta Node y ejecuta `npm start`.

La tabla se crea sola al arrancar.

## 3. Alternativa: Vercel (como el lab de ejemplo)

1. Importa el repo en [vercel.com/new](https://vercel.com/new) (Framework: *Other*).
2. Vercel no guarda archivos entre llamadas, así que necesitas Postgres externo:
   **Storage → Create → Neon (Postgres)** y conéctalo al proyecto (crea `DATABASE_URL`).
3. Agrega `TYPESAFE_API_KEY`, `SESSION_SECRET`, `ADMIN_TOKEN` en **Settings → Environment Variables** y vuelve a desplegar.

`vercel.json` envía `/api/*` a la función `api/index.js` y sirve `public/` como estáticos.

## 4. Durante y después del lab (docente)

| Qué | Cómo |
|---|---|
| Descargar notas (CSV, abre en Excel) | `https://TU-DOMINIO/api/admin/export.csv?token=ADMIN_TOKEN` |
| Ver llamadas y gasto | `https://TU-DOMINIO/api/admin/resumen?token=ADMIN_TOKEN` |
| Restablecer contraseña | `curl -X POST https://TU-DOMINIO/api/admin/reset-password -H "Authorization: Bearer ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"email":"x@unal.edu.co","password":"nueva123"}'` |

Costo: cada estudiante usa ~3.500 tokens de entrada ≈ **$0.00015**. `MAX_JEV_CALLS` (200 por defecto) es un tope adicional.
Al terminar el curso, revoca la key en console.typesafe.ai.

## Puntaje (3600)

| Misión | Retos | Pts |
|---|---|---|
| 1 · Reglas que se rompen (sin Jev) | reglas ≥ 75 % · normalización (OM) · generalización en 8 ocultos · límite de las reglas (OM) | 1000 |
| 2 · Pregúntale bien a Jev (sin Jev) | criterios choice/noul · qué devuelve noul (OM) · cálculo de costo · por qué una sola petición (OM) | 1000 |
| 3 · Una sola llamada (Jev) | exactitud de Jev con tus criterios · menor confianza · umbral óptimo · quién generalizó mejor | 1600 |

Para pasarlo a nota de 0 a 5: `nota = total / 3600 * 5`.

**Reglas del lab:** solo la llamada a Jev tiene un único intento (el servidor la bloquea). Todo lo demás (opción múltiple,
costo, reglas, ocultos, menor confianza, umbral, generalización) se puede repetir hasta acertar. El registro y el login
solo aceptan correos `@unal.edu.co`; el dominio está fijo en `src/app.js`.
