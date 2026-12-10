# 🥋 TatamiPay — SaaS Multi-Dojo de Conciliación Bancaria (Argentina)

Sistema SaaS diseñado exclusivamente para academias de artes marciales en Argentina (**BJJ, MMA, Karate, Taekwondo, Judo, Boxeo**) que automatiza el control de cuotas en **ARS** y la conciliación de transferencias bancarias y billeteras virtuales (**Mercado Pago, Banco Galicia, Santander, BBVA, Banco Macro, Brubank, Ualá**).

---

## 📁 Estructura del Proyecto

```text
TatamiPay/
├── docker-compose.yml                      # PostgreSQL 16 listo para desarrollo local
├── frontend/                               # Frontend React 19 + Vite + Tailwind CSS + Lucide Icons
│   ├── .env.example                        # VITE_API_URL=http://localhost:4000
│   └── src/
│       ├── services/api.js                 # Cliente API centralizado hacia Express
│       ├── utils/formatters.js             # Formato estricto ARS ($ 35.000,00), DNI y fechas AR
│       ├── context/ToastContext.jsx        # Notificaciones Toast en tiempo real
│       ├── components/                     # NavbarDemoSwitcher + Modales y Pestañas Sensei
│       └── pages/                          # AdminDojoPage (/admin/tauro) y PortalAlumnoPage (/pagar/tauro)
└── backend/
    ├── package.json
    ├── .env.example
    ├── prisma/
    │   ├── schema.prisma                   # Modelo Multi-Dojo 100% Argentina
    │   └── seed.js                         # Seed inicial "Dojo Tauro" + 8 alumnos argentinos
    ├── src/
    │   ├── app.js                          # Configuración Express + CORS + Middlewares
    │   ├── server.js                       # Punto de entrada HTTP (puerto 4000)
    │   ├── lib/
    │   │   └── prisma.js                   # Singleton PrismaClient
    │   ├── middlewares/
    │   │   ├── dojo.middleware.js          # Aislamiento multi-dojo por :slugDojo + Error Handler
    │   │   └── upload.middleware.js        # Subida de comprobantes PDF/JPG/PNG con Multer
    │   ├── services/
    │   │   └── conciliacion.service.js     # Parser de emails bancarios AR + Reglas A y B
    │   ├── controllers/
    │   │   ├── webhooks.controller.js      # Webhook entrante de notificaciones bancarias
    │   │   ├── public.controller.js        # Portal público de alumnos (búsqueda y comprobantes)
    │   │   ├── dojos.controller.js         # Dashboard financiero ARS y movimientos/alertas
    │   │   └── alumnos.controller.js       # CRUD de alumnos y titularesAlternativos
    │   └── routes/
    │       ├── webhooks.routes.js
    │       ├── public.routes.js
    │       └── dojos.routes.js
    └── tests/
        └── conciliacion.test.js            # Tests unitarios del motor de parseo e identidad AR
```

---

## 🚀 Puesta en Marcha Paso a Paso

### 1. Levantar la Base de Datos PostgreSQL
Si utilizás Docker, desde la raíz del repositorio:

```bash
docker compose up -d
```

*(Si ya contás con un PostgreSQL local propio, editá `DATABASE_URL` en `backend/.env`).*

### 2. Instalar dependencias, migrar esquema y cargar el Seed ("Dojo Tauro")

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name init
npx prisma db seed
```

> 💡 **Nota Windows PowerShell:** Si la política de ejecución bloquea `npm.ps1`, usá `npm.cmd` y `npx.cmd` (ej. `npm.cmd run dev`).

### 3. Iniciar el Servidor Backend

```bash
npm.cmd run dev
```

El servidor quedará escuchando en `http://localhost:4000`.

### 4. Instalar y Levantar el Frontend (`React 19 + Vite + Tailwind CSS`)

En una nueva terminal:

```bash
cd frontend
npm.cmd install
npm.cmd run dev
```

Abrí `http://localhost:5173` en el navegador:
- **Portada Comercial SaaS:** `http://localhost:5173/`
- **Inicio de Sesión (JWT):** `http://localhost:5173/login`
  - **Dueña Dojo Tauro (`ADMIN_DOJO`):** `tauro@tatamipay.com` / `Tauro123!` → `/admin/tauro`
  - **SuperAdmin SaaS (`SUPERADMIN`):** `admin@tatamipay.com` / `Admin123!` → `/superadmin`
- **Portal Público del Alumno (link WhatsApp):** `http://localhost:5173/pagar/tauro`

---

## 🧪 Guía Rápida para Probar los Endpoints (con el Seed de Dojo Tauro)

### 1. Consultar Dashboard Financiero del Dojo (`GET /api/dojos/tauro/dashboard`)
```bash
curl http://localhost:4000/api/dojos/tauro/dashboard
```

### 2. Probar Conciliación Automática — Regla A (Exacta por ID de Operación)
En el seed, el alumno **Lucas Ezequiel Sosa** (`DNI 36901245`) ya subió un comprobante con operación `#89451203948` y su cuota está `EN_REVISION`. Simulá la llegada del email de Mercado Pago:

```bash
curl -X POST http://localhost:4000/api/webhooks/email-banco/tauro \
  -H "Content-Type: application/json" \
  -d '{
    "asunto": "Recibiste una transferencia",
    "textoCorreo": "¡Hola Dojo Tauro! Recibiste una transferencia de Lucas Ezequiel Sosa por $ 35.000,00 en tu cuenta de Mercado Pago. Número de operación: 89451203948. CUIT: 20-36901245-1."
  }'
```
➡️ **Resultado:** Concilia por `REGLA_A_ID_OPERACION`, marca el movimiento `conciliado = true`, el comprobante `CONCILIADO_AUTO` y la cuota de Lucas pasa a `PAGADA`.

### 3. Probar Conciliación Automática — Regla B (Monto + Titular Alternativo Familiar sin comprobante)
En el seed, el alumno juvenil **Bautista Joaquín Gómez** tiene cuota `PENDIENTE` por `$35.000`, olvidó subir comprobante, pero tiene registrada a su madre **`Marta Susana Quiroga`** (`27-21458930-4`) en `titularesAlternativos`. Simulá un aviso del Banco Galicia donde transfiere su madre:

```bash
curl -X POST http://localhost:4000/api/webhooks/email-banco/tauro \
  -H "Content-Type: application/json" \
  -d '{
    "textoCorreo": "Banco Galicia - Aviso de transferencia recibida. Importe acreditado: $ 35.000,00. Ordenante: QUIROGA MARTA SUSANA. CUIT del ordenante: 27-21458930-4. Nro. de comprobante: GAL-55910234."
  }'
```
➡️ **Resultado:** Concilia automáticamente por `REGLA_B_MONTO_IDENTIDAD_72H` aunque el alumno nunca haya subido el comprobante, pasando su cuota a `PAGADA`.

### 4. Subir Comprobante desde el Portal Público del Alumno (`POST /api/public/tauro/subir-comprobante`)
```bash
curl -X POST http://localhost:4000/api/public/tauro/subir-comprobante \
  -H "Content-Type: application/json" \
  -d '{
    "dni": "39765412",
    "montoDetectado": "$ 35.000,00",
    "numeroOperacionDetectado": "MP-992018442",
    "remitenteDetectado": "Camila Agustina Ledesma"
  }'
```

### 5. Ver Movimientos Bancarios y Alertas de Discrepancias (`GET /api/dojos/tauro/movimientos`)
```bash
curl http://localhost:4000/api/dojos/tauro/movimientos
```

### 6. CRUD de Alumnos (`GET | POST | PUT | PATCH | DELETE /api/dojos/tauro/alumnos`)
```bash
curl -X POST http://localhost:4000/api/dojos/tauro/alumnos \
  -H "Content-Type: application/json" \
  -d '{
    "nombreCompleto": "Tomás Ignacio Cabrera",
    "dni": "44123987",
    "telefono": "+54 9 11 6789-4321",
    "email": "tomas.cabrera@gmail.com",
    "titularesAlternativos": ["Silvia Beatriz Romero", "27-20345678-1"],
    "diaVencimientoPersonal": 10
  }'
```
