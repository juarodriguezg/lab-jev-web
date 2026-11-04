// Prueba la API real de Jev con la petición completa del lab (20 mensajes, 40 preguntas). Cuesta ~$0.00015.
// Uso:  TYPESAFE_API_KEY=... npm run probar-jev
import { TODOS } from "../src/data.js";
import { llamarJev, MODELO } from "../src/jev.js";
import { construirPeticion } from "../public/shared.js";

const criterios = {
  equipo: {
    facturacion: "cobros, cobros duplicados, reembolsos, facturas o medios de pago",
    envios: "despachos, tiempos de entrega, paquetes perdidos, dañados o no recibidos",
    tecnico: "fallas de la app o la página web: cierres, botones o pantallas que no cargan",
    cuenta: "inicio de sesión, contraseñas, datos del perfil o accesos no autorizados",
  },
  urgente: {
    true: "el cliente perdió dinero, no recibió lo que pagó, no puede usar el servicio o hay riesgo de seguridad",
    false: "consultas informativas, cambios opcionales o fallas menores que no bloquean al cliente",
  },
};

const r = await llamarJev(construirPeticion(TODOS, criterios, MODELO));
let ok = 0;
for (const m of TODOS) {
  const eq = r.answers[`${m.id}_equipo`], ur = r.answers[`${m.id}_urgente`];
  ok += eq?.choice === m.equipo;
  console.log(m.id, (eq?.choice ?? "¿?").padEnd(12), eq?.confidence?.toFixed(2), "urg", ur?.noul?.toFixed(2), eq?.choice === m.equipo ? "✔" : `✘ (${m.equipo})`);
}
console.log(`\nModelo ${r.model} · exactitud ${ok}/20 · tokens`, r.usage);
