// ============================================================================
// DATA.JS — Catálogo, Tobos Mixtos, Recetas, Promos, Alquiler Lunes y Modales
// ============================================================================

const DEFAULT_USERS = [
  { id: 1, nombre: "Administrador", pin: "1234", role: "ADMIN" },
  { id: 2, nombre: "Caja Principal", pin: "2222", role: "CAJERO" },
  { id: 3, nombre: "Carlos (Mesero)", pin: "1111", role: "MESERO" },
  { id: 4, nombre: "Elena (Mesera)", pin: "3333", role: "MESERO" }
];

const SEED_PRODUCTS = [
  // CERVEZA
  { id: 1, category: "CERVEZA", name: "POLAR NEGRA", price: 1.5, cost: 0.85, mult: 1, stockBarra: 48, stockAlm: 120, minBarra: 12 },
  { id: 2, category: "CERVEZA", name: "POLAR LIGHT", price: 1.5, cost: 0.85, mult: 1, stockBarra: 60, stockAlm: 150, minBarra: 15 },
  { id: 3, category: "CERVEZA", name: "POLAR LIGHT LATA", price: 2.0, cost: 1.10, mult: 1, stockBarra: 24, stockAlm: 48, minBarra: 6 },
  { id: 4, category: "CERVEZA", name: "ZULIA", price: 1.5, cost: 0.85, mult: 1, stockBarra: 36, stockAlm: 96, minBarra: 10 },
  { id: 5, category: "CERVEZA", name: "SOLERA AZUL", price: 2.0, cost: 1.15, mult: 1, stockBarra: 30, stockAlm: 72, minBarra: 10 },
  { id: 6, category: "CERVEZA", name: "SOLERA AZUL LATA", price: 2.0, cost: 1.15, mult: 1, stockBarra: 24, stockAlm: 48, minBarra: 6 },
  { id: 7, category: "CERVEZA", name: "SOLERA VERDE", price: 2.0, cost: 1.15, mult: 1, stockBarra: 24, stockAlm: 72, minBarra: 10 },
  { id: 8, category: "CERVEZA", name: "CAROREÑA VERANO TINTO", price: 3.0, cost: 1.60, mult: 1, stockBarra: 18, stockAlm: 36, minBarra: 6 },
  { id: 9, category: "CERVEZA", name: "CAROREÑA TINTO BLANCA", price: 3.0, cost: 1.60, mult: 1, stockBarra: 18, stockAlm: 36, minBarra: 6 },
  { id: 10, category: "CERVEZA", name: "SIFÓN", price: 1.5, cost: 0.85, mult: 1, stockBarra: 24, stockAlm: 48, minBarra: 6 },
  { id: 11, category: "CERVEZA", name: "TOBO POLAR NEGRA", price: 12.0, mult: 10, baseId: 1 },
  { id: 12, category: "CERVEZA", name: "TOBO POLAR LIGHT", price: 12.0, mult: 10, baseId: 2 },
  { id: 13, category: "CERVEZA", name: "TOBO ZULIA", price: 12.0, mult: 10, baseId: 4 },
  { id: 14, category: "CERVEZA", name: "TOBO SOLERA AZUL", price: 15.0, mult: 10, baseId: 5 },
  { id: 15, category: "CERVEZA", name: "TOBO SOLERA VERDE", price: 15.0, mult: 10, baseId: 7 },
  { id: 20, category: "CERVEZA", name: "TOBO MIXTO POLAR", price: 15.0, mult: 1, comboItems: [{ pid: 1, qty: 5 }, { pid: 2, qty: 5 }] },
  { id: 21, category: "CERVEZA", name: "TOBO MIXTO SOLERA", price: 18.0, mult: 1, comboItems: [{ pid: 5, qty: 5 }, { pid: 7, qty: 5 }] },
  { id: 16, category: "CERVEZA", name: "MICHELADA PILSEN", price: 3.0, mult: 1, baseId: 1 },
  { id: 17, category: "CERVEZA", name: "MICHELADA LIGHT", price: 3.0, mult: 1, baseId: 2 },
  { id: 18, category: "CERVEZA", name: "MICHELADA SOLERA AZUL", price: 3.0, mult: 1, baseId: 5 },
  { id: 19, category: "CERVEZA", name: "MICHELADA SOLERA VERDE", price: 3.0, mult: 1, baseId: 7 },

  // BEBIDAS Y SNACKS
  { id: 200, category: "BEBIDAS Y SNACKS", name: "PEPSI LATA", price: 2.5, cost: 1.10, mult: 1, stockBarra: 30, stockAlm: 48, minBarra: 8 },
  { id: 210, category: "BEBIDAS Y SNACKS", name: "PEPSI LATA LIGHT", price: 2.5, cost: 1.10, mult: 1, stockBarra: 18, stockAlm: 24, minBarra: 6 },
  { id: 22, category: "BEBIDAS Y SNACKS", name: "7UP LATA", price: 2.5, cost: 1.10, mult: 1, stockBarra: 20, stockAlm: 24, minBarra: 6 },
  { id: 23, category: "BEBIDAS Y SNACKS", name: "KOLITA LATA", price: 2.5, cost: 1.10, mult: 1, stockBarra: 18, stockAlm: 24, minBarra: 6 },
  { id: 24, category: "BEBIDAS Y SNACKS", name: "AGUA 355ML", price: 1.5, cost: 0.50, mult: 1, stockBarra: 40, stockAlm: 96, minBarra: 12 },
  { id: 25, category: "BEBIDAS Y SNACKS", name: "AGUA 600ML", price: 2.5, cost: 0.80, mult: 1, stockBarra: 24, stockAlm: 48, minBarra: 8 },
  { id: 26, category: "BEBIDAS Y SNACKS", name: "ROCKSTAR LATA", price: 3.0, cost: 1.50, mult: 1, stockBarra: 15, stockAlm: 24, minBarra: 5 },
  { id: 27, category: "BEBIDAS Y SNACKS", name: "PLATANITOS PEQUEÑOS", price: 2.5, cost: 1.10, mult: 1, stockBarra: 20, stockAlm: 30, minBarra: 6 },
  { id: 28, category: "BEBIDAS Y SNACKS", name: "PRETZEL", price: 2.5, cost: 1.10, mult: 1, stockBarra: 15, stockAlm: 24, minBarra: 5 },
  { id: 29, category: "BEBIDAS Y SNACKS", name: "PLATANITO GRANDE", price: 4.0, cost: 1.80, mult: 1, stockBarra: 12, stockAlm: 20, minBarra: 4 },
  { id: 30, category: "BEBIDAS Y SNACKS", name: "PAPAS DE QUESO", price: 4.0, cost: 1.80, mult: 1, stockBarra: 12, stockAlm: 20, minBarra: 4 },
  { id: 31, category: "BEBIDAS Y SNACKS", name: "SODA LATA", price: 2.0, cost: 0.90, mult: 1, stockBarra: 25, stockAlm: 48, minBarra: 8 },
  { id: 32, category: "BEBIDAS Y SNACKS", name: "LIPTON LIMON", price: 3.0, cost: 1.40, mult: 1, stockBarra: 18, stockAlm: 24, minBarra: 6 },
  { id: 33, category: "BEBIDAS Y SNACKS", name: "LIPTON DURAZNO", price: 3.0, cost: 1.40, mult: 1, stockBarra: 18, stockAlm: 24, minBarra: 6 },
  { id: 34, category: "BEBIDAS Y SNACKS", name: "GATORADE", price: 3.0, cost: 1.50, mult: 1, stockBarra: 15, stockAlm: 24, minBarra: 5 },
  { id: 35, category: "BEBIDAS Y SNACKS", name: "AGUA SPARKLING ORIGINAL", price: 3.0, cost: 1.40, mult: 1, stockBarra: 18, stockAlm: 24, minBarra: 6 },
  { id: 36, category: "BEBIDAS Y SNACKS", name: "AGUA SPARKLING JENGIBRE", price: 3.0, cost: 1.40, mult: 1, stockBarra: 18, stockAlm: 24, minBarra: 6 },
  { id: 37, category: "BEBIDAS Y SNACKS", name: "AGUA SPARKLING TORONJA", price: 3.0, cost: 1.40, mult: 1, stockBarra: 18, stockAlm: 24, minBarra: 6 },
  { id: 38, category: "BEBIDAS Y SNACKS", name: "PEPSI LITRO", price: 2.0, cost: 1.10, mult: 1, stockBarra: 12, stockAlm: 24, minBarra: 4 },
  { id: 39, category: "BEBIDAS Y SNACKS", name: "7UP LITRO", price: 2.0, cost: 1.10, mult: 1, stockBarra: 12, stockAlm: 24, minBarra: 4 },
  { id: 101, category: "BEBIDAS Y SNACKS", name: "STELLA ROSE", price: 3.0, cost: 1.60, mult: 1, stockBarra: 15, stockAlm: 24, minBarra: 5 },
  { id: 102, category: "BEBIDAS Y SNACKS", name: "STELLA BLANCO", price: 3.0, cost: 1.60, mult: 1, stockBarra: 15, stockAlm: 24, minBarra: 5 },
  { id: 103, category: "BEBIDAS Y SNACKS", name: "LEMON SPRITZ", price: 3.0, cost: 1.60, mult: 1, stockBarra: 15, stockAlm: 24, minBarra: 5 },

  // CÓCTELES
  { id: 40, category: "CÓCTELES", name: "COCTELES", price: 5.0, mult: 1, noStock: true },
  { id: 41, category: "CÓCTELES", name: "BATIDOS", price: 3.0, mult: 1, noStock: true },
  { id: 42, category: "CÓCTELES", name: "PALOMA", price: 5.0, mult: 1, noStock: true },
  { id: 43, category: "CÓCTELES", name: "MOSCOW MULE", price: 5.0, mult: 1, noStock: true },
  { id: 44, category: "CÓCTELES", name: "MOJITO BIANCA", price: 3.0, mult: 1, noStock: true },
  { id: 45, category: "CÓCTELES", name: "PIE DE PARCHITA", price: 6.0, mult: 1, noStock: true },
  { id: 46, category: "CÓCTELES", name: "MICHELADA", price: 3.0, mult: 1, noStock: true },
  { id: 47, category: "CÓCTELES", name: "SHOT DE LIMON", price: 0.5, mult: 1, noStock: true },
  { id: 48, category: "CÓCTELES", name: "MOJITO", price: 4.0, mult: 1, noStock: true },

  // SERVICIOS DE WHISKY Y RON
  { id: 50, category: "SERVICIOS DE WHISKY Y RON", name: "SERVICIO OLD PARR", price: 50.0, cost: 28.0, mult: 1, stockBarra: 4, stockAlm: 12, minBarra: 2, acomp: 2 },
  { id: 51, category: "SERVICIOS DE WHISKY Y RON", name: "SERVICIO BUCHANAN'S", price: 60.0, cost: 34.0, mult: 1, stockBarra: 3, stockAlm: 10, minBarra: 2, acomp: 2 },
  { id: 52, category: "SERVICIOS DE WHISKY Y RON", name: "TRAGOS OLD PARR", price: 5.0, mult: 1, stockBarra: 26, stockAlm: 0, minBarra: 5, esTrago: true, servicioId: 50, acomp: 1 },
  { id: 53, category: "SERVICIOS DE WHISKY Y RON", name: "TRAGO BUCHANNA'S", price: 5.0, mult: 1, stockBarra: 13, stockAlm: 0, minBarra: 5, esTrago: true, servicioId: 51, acomp: 1 },
  { id: 54, category: "SERVICIOS DE WHISKY Y RON", name: "BOTELLA RON CACIQUE", price: 25.0, cost: 12.0, mult: 1, stockBarra: 6, stockAlm: 18, minBarra: 3, acomp: 2 },
  { id: 55, category: "SERVICIOS DE WHISKY Y RON", name: "BOTELLA CACIQUE 500", price: 35.0, cost: 18.0, mult: 1, stockBarra: 4, stockAlm: 12, minBarra: 2, acomp: 2 },
  { id: 56, category: "SERVICIOS DE WHISKY Y RON", name: "DESCORCHE", price: 15.0, mult: 1, noStock: true },
  { id: 57, category: "SERVICIOS DE WHISKY Y RON", name: "DESCORCHE BOT WHISKY", price: 30.0, mult: 1, noStock: true },

  // CIGARROS Y ARGUILE
  { id: 60, category: "CIGARROS Y ARGUILE", name: "BOHEM UVA", price: 3.0, cost: 1.70, mult: 1, stockBarra: 15, stockAlm: 30, minBarra: 5 },
  { id: 61, category: "CIGARROS Y ARGUILE", name: "BOHEM SANDIA", price: 3.0, cost: 1.70, mult: 1, stockBarra: 15, stockAlm: 30, minBarra: 5 },
  { id: 62, category: "CIGARROS Y ARGUILE", name: "CONSUL", price: 3.0, cost: 1.70, mult: 1, stockBarra: 20, stockAlm: 40, minBarra: 5 },
  { id: 63, category: "CIGARROS Y ARGUILE", name: "BELMONT", price: 3.0, cost: 1.80, mult: 1, stockBarra: 25, stockAlm: 50, minBarra: 5 },
  { id: 64, category: "CIGARROS Y ARGUILE", name: "CAPI", price: 3.0, cost: 1.70, mult: 1, stockBarra: 15, stockAlm: 30, minBarra: 5 },
  { id: 65, category: "CIGARROS Y ARGUILE", name: "LUCKY NOVA", price: 5.0, cost: 2.80, mult: 1, stockBarra: 20, stockAlm: 40, minBarra: 5 },
  { id: 66, category: "CIGARROS Y ARGUILE", name: "LUCKY ECLIPSE", price: 5.0, cost: 2.80, mult: 1, stockBarra: 20, stockAlm: 40, minBarra: 5 },
  { id: 67, category: "CIGARROS Y ARGUILE", name: "ARGUILE", price: 10.0, mult: 1, noStock: true },
  { id: 68, category: "CIGARROS Y ARGUILE", name: "BOHEM MANGO", price: 3.0, cost: 1.70, mult: 1, stockBarra: 15, stockAlm: 30, minBarra: 5 },

  // COMIDA
  { id: 70, category: "COMIDA", name: "ALITAS BBQ", price: 10.0, cost: 4.50, mult: 1, stockBarra: 15, stockAlm: 20, minBarra: 5 },
  { id: 71, category: "COMIDA", name: "TEQUEÑOS", price: 10.0, cost: 4.00, mult: 1, stockBarra: 20, stockAlm: 30, minBarra: 5 },
  { id: 72, category: "COMIDA", name: "HAMBURGUESA", price: 10.0, cost: 4.20, mult: 1, esReceta: true },
  { id: 73, category: "COMIDA", name: "PEPITO DE CARNE", price: 12.0, cost: 5.20, mult: 1, esReceta: true },
  { id: 74, category: "COMIDA", name: "PEPITO DE POLLO", price: 12.0, cost: 5.00, mult: 1, esReceta: true },
  { id: 75, category: "COMIDA", name: "PEPITO MIXTO", price: 15.0, cost: 6.50, mult: 1, esReceta: true },
  { id: 76, category: "COMIDA", name: "PARRILLA", price: 18.0, cost: 8.00, mult: 1, esReceta: true },
  { id: 77, category: "COMIDA", name: "COUNTRY MIXTO", price: 16.0, cost: 7.00, mult: 1, esReceta: true },
  { id: 78, category: "COMIDA", name: "NACHO", price: 8.0, cost: 3.20, mult: 1, esReceta: true },

  // INSUMOS DE COCINA
  { id: 201, category: "COCINA", name: "PAN HAMBURGUESA", price: 0, cost: 0.40, mult: 1, stockBarra: 30, stockAlm: 0, minBarra: 8 },
  { id: 202, category: "COCINA", name: "CARNE HAMBURGUESA", price: 0, cost: 1.50, mult: 1, stockBarra: 30, stockAlm: 0, minBarra: 8 },
  { id: 203, category: "COCINA", name: "PAN PEPITO", price: 0, cost: 0.50, mult: 1, stockBarra: 25, stockAlm: 0, minBarra: 6 },
  { id: 204, category: "COCINA", name: "CARNE PICADA (GR)", price: 0, cost: 0.01, mult: 1, stockBarra: 5000, stockAlm: 0, minBarra: 1000 },
  { id: 205, category: "COCINA", name: "POLLO PICADO (GR)", price: 0, cost: 0.01, mult: 1, stockBarra: 5000, stockAlm: 0, minBarra: 1000 },
  { id: 206, category: "COCINA", name: "PAPAS FRITAS (GR)", price: 0, cost: 0.005, mult: 1, stockBarra: 6000, stockAlm: 0, minBarra: 1000 },
  { id: 207, category: "COCINA", name: "TORTILLA NACHO (GR)", price: 0, cost: 0.006, mult: 1, stockBarra: 3000, stockAlm: 0, minBarra: 500 },

  // BILLAR
  { id: 90, category: "BILLAR", name: "30 MIN", price: 5.0, mult: 1, noStock: true },
  { id: 91, category: "BILLAR", name: "HORA", price: 10.0, mult: 1, noStock: true },
  { id: 92, category: "BILLAR", name: "alquiler de guante", price: 1.0, mult: 1, noStock: true },
  { id: 93, category: "BILLAR", name: "compra de guante", price: 3.0, mult: 1, noStock: true }
];

const RECETAS_COCINA = {
  72: [{ pid: 201, qty: 1 }, { pid: 202, qty: 1 }, { pid: 206, qty: 150 }],
  73: [{ pid: 203, qty: 1 }, { pid: 204, qty: 200 }, { pid: 206, qty: 150 }],
  74: [{ pid: 203, qty: 1 }, { pid: 205, qty: 200 }, { pid: 206, qty: 150 }],
  75: [{ pid: 203, qty: 1 }, { pid: 204, qty: 120 }, { pid: 205, qty: 120 }, { pid: 206, qty: 150 }],
  76: [{ pid: 204, qty: 250 }, { pid: 205, qty: 200 }, { pid: 206, qty: 200 }],
  77: [{ pid: 204, qty: 200 }, { pid: 205, qty: 200 }, { pid: 206, qty: 200 }],
  78: [{ pid: 207, qty: 180 }, { pid: 204, qty: 100 }]
};

const PROMOS_DEF = [
  { id: 1, num: 1, nombre: "PROMO 1", desc: "1 Tobo de Cerveza (10 unid, a elegir) + 1 Hora de Pool", precio: 15.0, minutos: 60, prodId: 2, cant: 10, elegirCerveza: true, activa: true },
  { id: 2, num: 2, nombre: "PROMO 2", desc: "1 Ración de Tequeños + 1 Hora de Pool", precio: 15.0, minutos: 60, prodId: 71, cant: 1, activa: true },
  { id: 3, num: 3, nombre: "PROMO 3", desc: "1 Ración de Alitas BBQ + 1 Hora de Pool", precio: 15.0, minutos: 60, prodId: 70, cant: 1, activa: true },
  { id: 4, num: 4, nombre: "PROMO 4", desc: "1 Hamburguesa + 1 Hora de Pool", precio: 15.0, minutos: 60, prodId: 72, cant: 1, activa: true },
  { id: 5, num: 5, nombre: "PROMO 5", desc: "1 Ración de Nachos + 1 Hora de Pool", precio: 15.0, minutos: 60, prodId: 78, cant: 1, activa: true }
];

const PAYMENT_METHODS = [
  { code: "PAGO_MOVIL_BS", label: "📱 Pago Móvil (Bs)", cur: "BS", ref: true },
  { code: "PUNTO_VENTA_BS", label: "💳 Punto de Venta (Bs)", cur: "BS", ref: true },
  { code: "EFECTIVO_BS", label: "💴 Efectivo (Bs)", cur: "BS", ref: false },
  { code: "EFECTIVO_USD", label: "💵 Efectivo ($)", cur: "USD", ref: false },
  { code: "USDT_ZELLE_USD", label: "🪙 USDT / Zelle ($)", cur: "USD", ref: true },
  { code: "TARJETA_CREDITO_BS", label: "💳 Tarjeta Crédito (+5%)", cur: "BS", ref: true }
];

const MESAS_BILLAR = ["BILLAR 1", "BILLAR 2", "BILLAR 3", "BILLAR 4"];
const MESAS_NORMALES = ["MESA VIP", ...Array.from({ length: 30 }, (_, i) => `MESA ${i + 1}`)];
const BARRAS = ["BARRA 1", "BARRA 2", "BARRA 3", "BARRA 4"];
const DURACIONES_BILLAR = [30, 60, 90, 120, 150, 180];

let state = JSON.parse(localStorage.getItem("countrypool_modular_v1") || "null") || {
  fecha: new Date().toISOString().slice(0, 10),
  tasaBCV: 46.50,
  tasaEUR: 50.20,
  tarifaBillar: 10.0,
  users: DEFAULT_USERS,
  products: SEED_PRODUCTS,
  promos: PROMOS_DEF,
  orders: [],
  gastos: [],
  billar: {},
  invMovimientos: [],
  reaperturas: [],
  propinasInd: [],
  remotoOps: [],
  cupos: [
    { clave: "juan ponce", nombre: "Juan Ponce", cupo: 500.0, alias: "JUAN PONCE|JUAN CARLOS PONCE" },
    { clave: "eric yepez", nombre: "Eric Yepez", cupo: 20.0, alias: "ERIC YEPEZ|ERIC" }
  ],
  empleados: [
    { id: 1, nombre: "Carlos Pérez", area: "Sala", sueldo: 60.0, alias: "CARLOS (MESERO), CARLOS" },
    { id: 2, nombre: "Elena Gómez", area: "Sala", sueldo: 60.0, alias: "ELENA (MESERA), ELENA" },
    { id: 3, nombre: "Luis Barra", area: "Barra", sueldo: 70.0, alias: "LUIS" }
  ],
  vales: [],
  nominaPagos: [],
  propinasPagos: [],
  clientesFiscales: {},
  facturas: [],
  auditorias: [],
  config: { apiUrl: "", modo: "LOCAL", ocultarAgotados: false }
};

function normalizarReglasProductos(lista) {
  const sinStockCats = new Set(["CÓCTELES", "COCTELES", "BILLAR", "DESCORCHE"]);
  const findByName = (kw) => (lista || []).find(x => (x.name || "").toUpperCase() === kw) ||
    (lista || []).find(x => (x.name || "").toUpperCase().includes(kw) && !(x.name || "").toUpperCase().includes("TOBO") && !(x.name || "").toUpperCase().includes("LATA"));

  const pNegra = findByName("POLAR NEGRA");
  const pLight = findByName("POLAR LIGHT");
  const pSolAzul = findByName("SOLERA AZUL");
  const pSolVerde = findByName("SOLERA VERDE");

  const servicios = (lista || []).filter(x => {
    const n = (x.name || "").toUpperCase();
    return n.startsWith("SERVICIO") || n.startsWith("BOTELLA");
  });

  const buscarServicioDeTrago = (nomTrago) => {
    const limpio = nomTrago
      .replace(/^TRAGOS?\s+(DE\s+)?(RON\s+)?/i, "")
      .replace(/BUCHANNA'S/i, "BUCHANAN'S")
      .trim();
    if (!limpio) return null;
    return servicios.find(s => (s.name || "").toUpperCase().includes(limpio)) || null;
  };

  return (lista || []).map(p => {
    const cat = (p.category || "").toUpperCase();
    let nom = (p.name || "").trim().toUpperCase();

    if (cat === "CERVEZA" && nom.includes("TOBO") && !nom.startsWith("TOBO ")) {
      nom = "TOBO " + nom.replace(/\s*TOBO\s*/g, " ").replace(/\s+/g, " ").trim();
    }

    let comboItems = p.comboItems || null;
    if (nom === "TOBO MIXTO POLAR" && pNegra && pLight) {
      comboItems = [{ pid: pNegra.id, qty: 5 }, { pid: pLight.id, qty: 5 }];
    } else if (nom === "TOBO MIXTO SOLERA" && pSolAzul && pSolVerde) {
      comboItems = [{ pid: pSolAzul.id, qty: 5 }, { pid: pSolVerde.id, qty: 5 }];
    }

    const esCoctelODescorche = sinStockCats.has(cat) || nom.includes("DESCORCHE") || nom.includes("ARGUILE");
    const esServicio = cat.includes("WHISKY") && (nom.startsWith("SERVICIO") || nom.startsWith("BOTELLA"));
    const esTrago = nom.startsWith("TRAGO");
    const servVinculado = esTrago ? buscarServicioDeTrago(nom) : null;

    return {
      ...p,
      name: nom,
      comboItems,
      noStock: Boolean(p.noStock || esCoctelODescorche),
      esTrago: Boolean(p.esTrago || esTrago),
      servicioId: servVinculado ? servVinculado.id : (p.servicioId || null),
      acomp: p.acomp !== undefined ? p.acomp : (esServicio ? 2 : (esTrago ? 1 : 0))
    };
  });
}

function saveState() {
  localStorage.setItem("countrypool_modular_v1", JSON.stringify(state));
}

function verificarAlquilerLunes(fechaStr) {
  const f = fechaStr || state.fecha;
  if (!f) return false;
  const d = new Date(f + "T12:00:00");
  if (d.getDay() !== 1) return false;
  const yaExiste = (state.gastos || []).some(g =>
    g.fecha === f && ((g.cat || g.categoria || "").toUpperCase().includes("ALQUILER"))
  );
  if (yaExiste) return false;
  const tasaUsdt = state.tasaEUR || state.tasaBCV || 1;
  state.gastos.unshift({
    id: Date.now(),
    fecha: f,
    cat: "ALQUILER",
    desc: `Alquiler Semanal Automático ($500 USDT @ Bs ${tasaUsdt.toFixed(2)})`,
    monto: 500.0,
    tasa: tasaUsdt,
    estado: "PENDIENTE",
    esAutomatico: true
  });
  saveState();
  return true;
}

function asegurarModalesSistema() {
  if (!document.getElementById("modal-input-sistema")) {
    document.body.insertAdjacentHTML("beforeend", `
      <div class="modal-backdrop" id="modal-input-sistema" style="z-index:9998;">
        <div class="modal" style="max-width:430px;">
          <h3 id="input-sys-titulo" style="color:var(--gold-hi); margin-bottom:6px;">Ingresar dato</h3>
          <p id="input-sys-desc" style="font-size:13px; line-height:1.45; margin-bottom:12px; white-space:pre-line;"></p>
          <div class="field-grp" style="margin-bottom:14px;">
            <input type="text" id="input-sys-valor" style="font-size:15px; font-weight:700; width:100%;">
          </div>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button class="btn" onclick="closeModal('modal-input-sistema')">Cancelar</button>
            <button class="btn btn-gold" id="input-sys-btn-ok">Aceptar</button>
          </div>
        </div>
      </div>
      <div class="modal-backdrop" id="modal-confirm-sistema" style="z-index:9998;">
        <div class="modal" style="max-width:430px;">
          <h3 id="confirm-sys-titulo" style="color:var(--gold-hi); margin-bottom:6px;">Confirmar acción</h3>
          <p id="confirm-sys-desc" style="font-size:13px; line-height:1.45; margin-bottom:14px; white-space:pre-line;"></p>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button class="btn" onclick="closeModal('modal-confirm-sistema')">Cancelar</button>
            <button class="btn btn-gold" id="confirm-sys-btn-ok">Sí, confirmar</button>
          </div>
        </div>
      </div>
    `);
  }
}

function pedirDatoModal({ titulo, descripcion, placeholder = "", valorInicial = "", tipo = "text", textoBoton = "Aceptar", onConfirmar }) {
  asegurarModalesSistema();
  document.getElementById("input-sys-titulo").textContent = titulo;
  document.getElementById("input-sys-desc").textContent = descripcion;
  const inp = document.getElementById("input-sys-valor");
  inp.type = tipo;
  inp.placeholder = placeholder;
  inp.value = valorInicial;

  const btnOk = document.getElementById("input-sys-btn-ok");
  btnOk.textContent = textoBoton;

  const ejecutar = () => {
    const val = inp.value;
    closeModal("modal-input-sistema");
    onConfirmar(val);
  };

  btnOk.onclick = ejecutar;
  inp.onkeydown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); ejecutar(); }
  };

  openModal("modal-input-sistema");
  setTimeout(() => { inp.focus(); inp.select(); }, 60);
}

function confirmarAccionModal({ titulo, descripcion, textoBoton = "Sí, confirmar", claseBoton = "btn-gold", onConfirmar }) {
  asegurarModalesSistema();
  document.getElementById("confirm-sys-titulo").textContent = titulo;
  document.getElementById("confirm-sys-desc").textContent = descripcion;
  const btnOk = document.getElementById("confirm-sys-btn-ok");
  btnOk.textContent = textoBoton;
  btnOk.className = `btn ${claseBoton}`;
  btnOk.onclick = () => {
    closeModal("modal-confirm-sistema");
    onConfirmar();
  };
  openModal("modal-confirm-sistema");
}

function mostrarAviso(titulo, detalle, sugerencia = "", tipo = "warn") {
  const modal = document.getElementById("modal-aviso-sistema");
  if (modal) {
    const colores = {
      err: { bg: "var(--bad-bg)", fg: "var(--danger)", icon: "⛔" },
      warn: { bg: "var(--warn-bg)", fg: "var(--gold-hi)", icon: "⚠️" },
      ok: { bg: "var(--ok-bg)", fg: "var(--felt)", icon: "✅" },
      info: { bg: "var(--blue-bg)", fg: "var(--blue)", icon: "ℹ️" }
    };
    const c = colores[tipo] || colores.warn;
    document.getElementById("aviso-icono").textContent = c.icon;
    document.getElementById("aviso-titulo").textContent = titulo;
    document.getElementById("aviso-titulo").style.color = c.fg;
    document.getElementById("aviso-detalle").textContent = detalle;
    const sugBox = document.getElementById("aviso-sugerencia");
    if (sugerencia) {
      sugBox.style.display = "block";
      sugBox.style.background = c.bg;
      sugBox.style.color = c.fg;
      sugBox.innerHTML = `<strong>💡 Sugerencia:</strong> ${sugerencia}`;
    } else {
      sugBox.style.display = "none";
    }
    modal.classList.add("open");
  }
}

let currentUser = null;
let pinBuffer = "";
let activeCat = "CERVEZA";
let currentOrderId = null;
let draftItems = [];

if (window.RESPALDO_DB && !localStorage.getItem("countrypool_respaldo_aplicado")) {
  const r = window.RESPALDO_DB;
  if (r.fecha) state.fecha = r.fecha;
  if (r.tasaBCV) state.tasaBCV = r.tasaBCV;
  if (r.tasaEUR) state.tasaEUR = r.tasaEUR;
  if (r.users && r.users.length) state.users = r.users;
  if (r.empleados && r.empleados.length) state.empleados = r.empleados;
  if (r.vales && r.vales.length) state.vales = r.vales;
  if (r.products && r.products.length) state.products = r.products;
  if (r.orders && r.orders.length) state.orders = r.orders;
  if (r.cupos && r.cupos.length) state.cupos = r.cupos;
  if (r.gastos && r.gastos.length) {
    state.gastos = r.gastos.map(g => ({
      ...g,
      cat: g.cat || g.categoria || "OTROS",
      desc: g.desc || g.descripcion || ""
    }));
  }
  if (r.nominaPagos && r.nominaPagos.length) state.nominaPagos = r.nominaPagos;
  if (r.clientesFiscales) state.clientesFiscales = r.clientesFiscales;
  localStorage.setItem("countrypool_respaldo_aplicado", "1");
}

state.products = normalizarReglasProductos(state.products);
if (!state.promos || !state.promos.length) state.promos = PROMOS_DEF;
if (!state.config) state.config = { apiUrl: "", modo: "LOCAL", ocultarAgotados: false };
verificarAlquilerLunes(state.fecha);
saveState();