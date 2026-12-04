# Plan premium: cobros con tarjeta y otros medios

Borrador para cuando se haga la versión paga. Hoy la app solo recibe **donaciones** (link de Mercado Pago en
`data/donar.json`, sin claves en la página).

## 1. Hace falta un servidor (la página sola no alcanza)
GitHub Pages solo sirve archivos: no puede guardar la clave secreta de un cobrador ni recibir los avisos de pago.
Propuesta: **Firebase Cloud Functions** (ya usamos Firebase para cuentas y Firestore). Requiere pasar el proyecto
al plan **Blaze** (pago por uso; con pocos usuarios suele quedar dentro de la cuota gratis, conviene poner un tope
de gasto en Google Cloud).

Funciones mínimas:
- `crearSuscripcion` (la llama la app con la sesión iniciada): pide al cobrador el link de pago y lo devuelve.
- `webhookPagos` (la llama el cobrador): valida la firma, consulta el pago a la API y escribe
  `premium/{uid}` = { plan, hasta, estado, medio }.
- `cancelar`: botón de baja dentro de la app.

Firestore: `premium/{uid}` **solo lo escribe el servidor**; el usuario solo lo lee. Las claves (token de Mercado Pago,
secreto del webhook) van en **Secret Manager** de Firebase, nunca en el repositorio ni en la página.

## 2. Medios de pago
| Para quién | Opción | Qué acepta | Notas |
|---|---|---|---|
| Argentina | **Mercado Pago Suscripciones** (preapproval) | tarjeta de crédito, débito (según banco), dinero en cuenta | cobro automático cada mes en pesos. Plugin oficial ya activado: `mp-integrate` (suscripciones), `mp-webhooks`, `mp-review`, `mp-test-setup` |
| Exterior | un "merchant of record" (Lemon Squeezy, Paddle) o dLocal Go | tarjetas internacionales, PayPal, Apple/Google Pay | se encargan de impuestos de otros países. **Verificar** que acepten vendedores de Argentina y cómo pagan (banco o PayPal) antes de elegir |

Stripe no abre cuentas a personas o empresas de Argentina (salvo con una sociedad en EE. UU.).

## 3. Restringir lo gratis de verdad
Hoy todos los datos están en `data/*.json`, públicos. Ocultar un botón no alcanza: cualquiera podría leer el archivo.
Lo premium tiene que salir de **Firestore o de una Function que revise `premium/{uid}`**, con reglas que lo exijan.
Definir antes qué queda gratis y qué es premium (skills `pricing-strategy` y `paywall-upgrade-cro`).

## 4. Requisitos legales en Argentina (confirmar con un contador)
- Facturar cada cobro (monotributo, factura C desde ARCA).
- **Botón de arrepentimiento** y **botón de baja** visibles y online: dar de baja tiene que ser tan fácil como suscribirse.
- Precio final con impuestos a la vista; avisar antes de renovar y de cualquier aumento.
- Términos y condiciones y política de privacidad actualizados.

## 5. Orden sugerido
1. Definir planes y precio (qué es gratis, qué es premium, precio en pesos y en dólares).
2. Pasar Firebase a Blaze con tope de gasto; crear las Functions y `premium/{uid}`.
3. Mercado Pago Suscripciones con cuentas de prueba (`mp-test-setup`), revisión con `mp-review`.
4. Mover los datos premium detrás de la cuenta.
5. Pantalla de planes, botón de baja y arrepentimiento, facturación.
6. Después, el cobro internacional.
