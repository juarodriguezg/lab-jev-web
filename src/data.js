// Datos del laboratorio. Los mensajes "ocultos" nunca se envían al navegador antes de la llamada a Jev.
export const EQUIPOS = ["facturacion", "envios", "tecnico", "cuenta"];

export const VISIBLES = [
  { id: "m01", texto: "Me cobraron dos veces la misma compra en la tarjeta, necesito el reembolso ya.", equipo: "facturacion", urgente: true },
  { id: "m02", texto: "¿Cuánto tarda normalmente un envío a Medellín?", equipo: "envios", urgente: false },
  { id: "m03", texto: "La app se cierra sola cada vez que intento abrir el carrito.", equipo: "tecnico", urgente: true },
  { id: "m04", texto: "No puedo iniciar sesión, dice que mi contraseña es incorrecta pero la acabo de cambiar.", equipo: "cuenta", urgente: true },
  { id: "m05", texto: "Quisiera saber si puedo pedir factura electrónica a nombre de mi empresa.", equipo: "facturacion", urgente: false },
  { id: "m06", texto: "El paquete figura como entregado pero nunca llegó a mi casa.", equipo: "envios", urgente: true },
  { id: "m07", texto: "Quiero cambiar el correo asociado a mi perfil.", equipo: "cuenta", urgente: false },
  { id: "m08", texto: "Cuando pago con PSE la página se queda cargando y no pasa nada.", equipo: "tecnico", urgente: true },
  { id: "m09", texto: "Hola, ¿hacen despachos los domingos?", equipo: "envios", urgente: false },
  { id: "m10", texto: "Alguien entró a mi cuenta y compró cosas que yo no pedí!!", equipo: "cuenta", urgente: true },
  { id: "m11", texto: "El botón de modo oscuro no cambia nada en la versión web.", equipo: "tecnico", urgente: false },
  { id: "m12", texto: "Me llegó la caja aplastada y el producto roto, ¿me devuelven la plata?", equipo: "envios", urgente: true },
];

export const OCULTOS = [
  { id: "h01", texto: "Me descontaron el valor dos veces del banco, ¿cuándo me lo regresan?", equipo: "facturacion", urgente: true },
  { id: "h02", texto: "Llevo una semana esperando el pedido y la transportadora no responde.", equipo: "envios", urgente: true },
  { id: "h03", texto: "No me deja entrar con mi usuario desde ayer.", equipo: "cuenta", urgente: true },
  { id: "h04", texto: "Las fotos de los productos se ven borrosas en el celular.", equipo: "tecnico", urgente: false },
  { id: "h05", texto: "¿Puedo pagar en cuotas con mi tarjeta de crédito?", equipo: "facturacion", urgente: false },
  { id: "h06", texto: "Quiero borrar mi número de teléfono de mis datos personales.", equipo: "cuenta", urgente: false },
  { id: "h07", texto: "¿Pueden cambiar la dirección de entrega de mi próximo pedido?", equipo: "envios", urgente: false },
  { id: "h08", texto: "Cada vez que le doy a pagar sale un error 500 y no puedo comprar.", equipo: "tecnico", urgente: true },
];

export const TODOS = [...VISIBLES, ...OCULTOS];

// Preguntas de opción múltiple: la respuesta correcta solo vive en el servidor.
export const MC = {
  "m1.t2": {
    correcta: "a",
    explicacion: "Minúsculas, sin tildes (ñ→n) y la puntuación pasa a espacio: así «contrasena» coincide sin importar cómo escriba el cliente.",
  },
  "m1.t4": {
    correcta: "c",
    explicacion: "Contar palabras clave ignora la negación y el contexto: «app» suma a técnico aunque la frase diga que la app no falla.",
  },
  "m2.t2": {
    correcta: "b",
    explicacion: "Una pregunta noul devuelve un único número: la probabilidad de que la respuesta sea «sí». Tú eliges el umbral.",
  },
  "m2.t4": {
    correcta: "d",
    explicacion: "Todas las preguntas comparten el mismo state, así que una petición con 40 preguntas cuesta mucho menos que 20 peticiones y respeta el límite de una llamada.",
  },
};

// Pregunta numérica de la misión 2
export const COSTO = { tokens: 5000, precioPorMillon: 0.042 }; // respuesta: 0.00021 USD

export const PUNTOS = {
  m1: { t1: 300, t2: 200, t3: 300, t4: 200 },
  m2: { t1: 400, t2: 200, t3: 200, t4: 200 },
  m3: { t1: 500, t2: 400, t3: 400, t4: 300 },
};
export const MAXIMO = Object.values(PUNTOS).flatMap(Object.values).reduce((a, b) => a + b, 0);
