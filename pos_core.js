// ============================================================================
// POS_CORE.JS — Login/Numpad, Roles, Tasa BCV, Tobos Mixtos, Subgrupos y POS
// ============================================================================

function pinKey(d) { if (pinBuffer.length < 8) { pinBuffer += d; updatePinDots(); } }
function pinDel() { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); }
function updatePinDots() {
  const el = document.getElementById("pin-display");
  if (el) el.textContent = pinBuffer ? "● ".repeat(pinBuffer.length).trim() : "· · · ·";
  const msg = document.getElementById("login-msg");
  if (msg) msg.textContent = "";
}

function pinLogin() {
  const u = (state.users || DEFAULT_USERS).find(x => x.pin === pinBuffer);
  if (!u) {
    document.getElementById("login-msg").textContent = "PIN incorrecto. Verifica tu clave e intenta de nuevo.";
    pinBuffer = "";
    updatePinDots();
    return;
  }
  currentUser = u;
  pinBuffer = "";
  updatePinDots();
  document.getElementById("login-screen").style.display = "none";
  document.getElementById("user-pill").textContent = `👤 ${u.nombre} (${u.role})`;

  const esMesero = u.role === "MESERO";
  const esAdmin = u.role === "ADMIN";
  const esCajero = u.role === "CAJERO";

  document.querySelectorAll(".admin-only").forEach(el => el.style.display = esAdmin ? "flex" : "none");
  document.querySelectorAll(".role-inv").forEach(el => el.style.display = (esAdmin || esCajero) ? "flex" : "none");
  document.querySelectorAll(".no-mesero").forEach(el => el.style.display = esMesero ? "none" : "");

  initApp();
  switchTab(esMesero ? "mapa" : "inicio");
}

function logout() {
  currentUser = null;
  pinBuffer = "";
  updatePinDots();
  document.getElementById("login-screen").style.display = "flex";
}

function toggleTheme() { document.body.classList.toggle("dark"); }

function switchTab(tabId) {
  if (currentUser && currentUser.role === "MESERO") {
    const permitidos = ["mapa", "crono", "pos", "promos"];
    if (!permitidos.includes(tabId)) return;
  }
  document.querySelectorAll(".tab-view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  document.getElementById(`view-${tabId}`).classList.add("active");
  const btn = document.querySelector(`.nav-btn[data-tab="${tabId}"]`);
  if (btn) btn.classList.add("active");

  if (tabId === "inicio") renderInicio();
  if (tabId === "crono") renderCronoTab();
  if (tabId === "mapa") renderMapa();
  if (tabId === "pos") renderPOS();
  if (tabId === "cuentas") { document.getElementById("cuentas-fecha").value = state.fecha; renderCuentasDia(); }
  if (tabId === "promos") renderPromos();
  if (tabId === "cobrar") renderPorCobrar();
  if (tabId === "inventario") renderInventario();
  if (tabId === "nomina") initNominaTab();
  if (tabId === "reportes") initReportesTab();
  if (tabId === "gastos") renderGastos();
  if (tabId === "cierre") renderCierre();
}

let billarInterval = null;
function initApp() {
  document.getElementById("pos-fecha").value = state.fecha;
  document.getElementById("pos-tasa-bcv").value = state.tasaBCV;
  document.getElementById("pos-tasa-eur").value = state.tasaEUR;
  document.getElementById("tarifa-billar").value = state.tarifaBillar || 10.0;

  const chkOcultar = document.getElementById("pos-ocultar-agotados");
  if (chkOcultar) chkOcultar.checked = Boolean(state.config?.ocultarAgotados);

  actualizarEtiquetaMediaHora();
  actualizarBannerTasaHabil();

  const selMesa = document.getElementById("pos-mesa");
  selMesa.innerHTML = `<option value="">-- Elegir --</option>` +
    [...MESAS_BILLAR, ...MESAS_NORMALES, ...BARRAS].map(m => `<option value="${m}">${m}</option>`).join("");

  const selMesero = document.getElementById("pos-mesero");
  selMesero.innerHTML = (state.users || DEFAULT_USERS).map(u => `<option value="${u.nombre}">${u.nombre}</option>`).join("");
  if (currentUser.role === "MESERO") {
    selMesero.value = currentUser.nombre;
    selMesero.disabled = true;
  } else {
    selMesero.disabled = false;
  }

  updateConnPill();
  if (billarInterval) clearInterval(billarInterval);
  billarInterval = setInterval(() => {
    if (document.getElementById("view-crono").classList.contains("active")) actualizarRelojesCrono();
    if (document.getElementById("view-mapa").classList.contains("active")) renderMapa();
    updateBillarAlertBadge();
  }, 1000);
}

// ============================================================================
// CONEXIÓN LOCAL / REMOTO Y TASA BANCARIA VENEZUELA (SUDEBAN)
// ============================================================================
function updateConnPill() {
  const pill = document.getElementById("conn-pill");
  if (!pill) return;
  if (state.config.apiUrl) { pill.className = "pill online"; pill.textContent = `🌐 ${state.config.modo}`; }
  else { pill.className = "pill local"; pill.textContent = `💾 Local`; }
}
function guardarConfigConexion() {
  state.config.apiUrl = document.getElementById("cfg-api-url").value.trim().replace(/\/$/, "");
  state.config.modo = document.getElementById("cfg-modo").value;
  saveState(); updateConnPill(); closeModal("modal-conexion");
  if (state.config.apiUrl) sincronizarConServidor();
}
function registrarOrdenRemota(tipo, resumen, args) {
  const op = {
    uuid: "op-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
    tipo, resumen, args, creada_en: new Date().toISOString(), origen: "WEB_CLIENT",
    usuario: { id: currentUser.id, nombre: currentUser.nombre },
    estado: state.config.modo === "REMOTO" ? "ENVIADA" : "APLICADA"
  };
  state.remotoOps.unshift(op); saveState();
}
async function sincronizarConServidor() {
  if (!state.config.apiUrl) {
    return mostrarAviso(
      "Falta la dirección del servidor",
      "No hay una URL de backend configurada en el sistema.",
      "Haz clic en la píldora '💾 Local' en la barra superior, escribe la URL del servidor (ej. http://192.168.1.50:8000) y guarda.",
      "warn"
    );
  }
  try {
    const res = await fetch(`${state.config.apiUrl}/api/estado?user_id=${currentUser.id}`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (data.fecha) state.fecha = data.fecha;
    if (data.tasa_bcv) state.tasaBCV = data.tasa_bcv;
    if (data.tasa_eur) state.tasaEUR = data.tasa_eur;
    saveState();
    mostrarAviso("Sincronización completada", "Los datos y tasas del servidor se actualizaron correctamente.", "", "ok");
  } catch (e) {
    mostrarAviso(
      "Sin conexión con el servidor",
      `No se pudo contactar a ${state.config.apiUrl}.`,
      "Verifica que ambos dispositivos estén en la misma red Wi-Fi y que el servidor esté encendido.",
      "err"
    );
  }
}

const FERIADOS_BANCARIOS_VE = new Set([
  "01-01", "01-06", "01-14", "02-16", "02-17", "03-19", "04-02", "04-03",
  "04-19", "05-01", "05-18", "06-08", "06-15", "06-24", "06-29", "07-05",
  "07-24", "08-17", "09-14", "10-12", "10-26", "11-02", "11-23", "12-07",
  "12-08", "12-24", "12-25", "12-31"
]);

function proximoDiaHabilBancario(fechaStr) {
  let d = new Date(fechaStr + "T12:00:00");
  const horaActual = new Date().getHours();
  if (d.getDay() === 5 && horaActual >= 16) d.setDate(d.getDate() + 1);
  else if (d.getDay() === 6 || d.getDay() === 0) d.setDate(d.getDate() + 1);

  while (true) {
    const dow = d.getDay();
    const mmdd = String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    if (dow !== 6 && dow !== 0 && !FERIADOS_BANCARIOS_VE.has(mmdd)) break;
    d.setDate(d.getDate() + 1);
  }
  const diasSemana = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  return {
    iso: d.toISOString().slice(0, 10),
    legible: `${diasSemana[d.getDay()]} ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`
  };
}

function actualizarBannerTasaHabil() {
  const banner = document.getElementById("pos-tasa-habil-banner");
  if (!banner || currentUser?.role === "MESERO") return;
  const habil = proximoDiaHabilBancario(document.getElementById("pos-fecha")?.value || state.fecha);
  banner.style.display = "block";
  banner.textContent = `📅 Vigencia Tasa BCV / EUR: ${habil.legible} (salta fines de semana y lunes bancarios · editable manualmente)`;
}

async function sincronizarTasaBCV() {
  const habil = proximoDiaHabilBancario(document.getElementById("pos-fecha")?.value || state.fecha);
  try {
    const [resUsd, resEur] = await Promise.all([
      fetch("https://ve.dolarapi.com/v1/dolares/oficial"),
      fetch("https://ve.dolarapi.com/v1/euros/oficial").catch(() => null)
    ]);
    const dataUsd = await resUsd.json();
    let msg = "";
    if (dataUsd && dataUsd.promedio) {
      state.tasaBCV = parseFloat(dataUsd.promedio.toFixed(2));
      document.getElementById("pos-tasa-bcv").value = state.tasaBCV;
      msg += `Tasa BCV ($): Bs ${state.tasaBCV.toFixed(2)} · `;
    }
    if (resEur && resEur.ok) {
      const dataEur = await resEur.json();
      if (dataEur && dataEur.promedio) {
        state.tasaEUR = parseFloat(dataEur.promedio.toFixed(2));
        document.getElementById("pos-tasa-eur").value = state.tasaEUR;
        msg += `Tasa EUR (€): Bs ${state.tasaEUR.toFixed(2)}`;
      }
    }
    actualizarTasas(); actualizarBannerTasaHabil();
    mostrarAviso(
      "Tasas BCV / EUR sincronizadas",
      `${msg} — Vigencia bancaria: ${habil.legible}.`,
      "Si el BCV publicó una tasa especial, puedes editar ambos campos manualmente.",
      "ok"
    );
  } catch (e) {
    actualizarBannerTasaHabil();
    mostrarAviso(
      "No se pudo consultar la tasa BCV en línea",
      `Sin conexión a internet o el servicio no respondió (día hábil: ${habil.legible}).`,
      "Escribe la tasa BCV y EUR manualmente en los recuadros superiores y presiona Enter.",
      "warn"
    );
    document.getElementById("pos-tasa-bcv").focus();
  }
}

// ============================================================================
// "¿ES LA MISMA PERSONA?" Y SUGERIDOS EN MESAS
// ============================================================================
let mismaPersonaContexto = null;
function normalizarTxt(t) { return (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase(); }

function cuentasVisiblesPorRol() {
  const abiertas = state.orders.filter(o => o.status === "ABIERTA" && !o.esCredito);
  if (currentUser && currentUser.role === "MESERO") {
    return abiertas.filter(o => o.mesero === currentUser.nombre);
  }
  return abiertas;
}

function cuentasAbiertasOtrasMesas(excluirMesas = []) {
  const excl = new Set(excluirMesas);
  return cuentasVisiblesPorRol().filter(o => !excl.has(o.mesa));
}

function buscarCuentaMismoCliente(nombre, excluirMesas = []) {
  const q = normalizarTxt(nombre);
  if (!q) return null;
  return cuentasAbiertasOtrasMesas(excluirMesas).find(o => {
    const c = normalizarTxt(o.cliente);
    return c && (c === q || c.includes(q) || q.includes(c));
  }) || null;
}

function preguntarMismaPersona(ordenPrevia, mesaDestino, onResolver) {
  mismaPersonaContexto = { ordenPrevia, mesaDestino, onResolver };
  document.getElementById("misma-persona-texto").innerHTML =
    `El cliente <strong>${ordenPrevia.cliente || "(sin nombre)"}</strong> ya tiene una cuenta abierta (#${ordenPrevia.id}) en <strong>${ordenPrevia.mesa || 'Barra'}</strong> por <strong>$${calcOrderTotal(ordenPrevia).toFixed(2)}</strong>.<br><br>` +
    `¿Es la misma persona que se está cambiando a <strong>${mesaDestino}</strong>?`;
  openModal("modal-misma-persona");
}

function resolverMismaPersona(decision) {
  closeModal("modal-misma-persona");
  if (!mismaPersonaContexto) return;
  const { ordenPrevia, mesaDestino, onResolver } = mismaPersonaContexto;
  mismaPersonaContexto = null;
  if (decision === "cancelar") return;
  if (decision === "mover") {
    const mesaAnterior = ordenPrevia.mesa;
    ordenPrevia.mesa = mesaDestino;
    if (MESAS_BILLAR.includes(mesaDestino) && state.billar[mesaDestino]) state.billar[mesaDestino].cliente = ordenPrevia.cliente || "";
    if (mesaAnterior && state.billar[mesaAnterior]) delete state.billar[mesaAnterior];
    saveState();
    onResolver("mover", ordenPrevia);
  } else {
    onResolver("nueva", null);
  }
}

// ============================================================================
// CONTROL DE MESAS / CRONÓMETRO DE BILLAR & MAPA
// ============================================================================
function actualizarEtiquetaMediaHora() {
  const t = parseFloat(document.getElementById("tarifa-billar").value) || 0;
  document.getElementById("tarifa-media-lbl").textContent = `= $${(t / 2).toFixed(2)} / 30m`;
}
function actualizarTarifaBillar() {
  const t = parseFloat(document.getElementById("tarifa-billar").value);
  if (isNaN(t) || t < 0) return;
  state.tarifaBillar = t; saveState(); actualizarEtiquetaMediaHora(); renderCronoTab();
}
function fmtDuracionOpcion(mins) {
  const t = state.tarifaBillar || 10;
  if (mins === 0) return `Tiempo abierto — $${(t / 2).toFixed(2)} cada 30 min`;
  const h = Math.floor(mins / 60), r = mins % 60;
  const txt = h === 0 ? `${r} min` : (r === 0 ? `${h} h` : `${h} h ${r} min`);
  return `${txt} — $${((mins / 60) * t).toFixed(2)}`;
}
function getBillarInfo(mesa) {
  const b = state.billar[mesa] || { estado: "Disponible", modo: "bloque", minutos: 60, acumuladoSeg: 0, inicio: null, cliente: "", selMin: 60, promoCubiertos: 0, ultimoCobrado: 0 };
  let seg = b.acumuladoSeg || 0;
  if (b.estado === "En Juego" && b.inicio) seg += Math.max(0, (Date.now() - b.inicio) / 1000);
  const tarifa = state.tarifaBillar || 10;
  let restante = 0, agotado = false, monto = 0;
  if (b.estado !== "Disponible") {
    if (b.modo === "abierto") {
      const minsEnteros = Math.floor(seg / 60);
      const bloques = minsEnteros <= 0 ? 1 : Math.floor((minsEnteros - 1) / 30) + 1;
      monto = +(bloques * (tarifa / 2)).toFixed(2);
    } else {
      restante = (b.minutos * 60) - seg;
      agotado = restante <= 0 && b.estado === "En Juego";
      monto = +((Math.max(0, b.minutos - (b.promoCubiertos || 0)) / 60) * tarifa).toFixed(2);
    }
  }
  return { ...b, seg, restante, agotado, monto };
}
function fmtHHMMSS(sec) {
  const s = Math.max(0, Math.floor(Math.abs(sec)));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}`;
}
function updateBillarAlertBadge() {
  const b = document.getElementById("badge-billar");
  if (b) b.style.display = MESAS_BILLAR.some(m => getBillarInfo(m).agotado) ? "inline-block" : "none";
}

function renderCronoTab() {
  const esMesero = currentUser?.role === "MESERO";
  document.getElementById("grid-crono-mesas").innerHTML = MESAS_BILLAR.map(mesa => {
    const info = getBillarInfo(mesa), idKey = mesa.replace(' ', '');
    const est = info.agotado ? "TIEMPO AGOTADO" : info.estado;
    const activa = ["En Juego", "TIEMPO AGOTADO", "PAUSADO"].includes(est);
    const pausada = est === "PAUSADO", cobrado = est === "COBRADO", ocupada = activa || cobrado, esBloque = info.modo !== "abierto";

    const cardCls = est === "TIEMPO AGOTADO" ? "agotado" : (est === "En Juego" ? "en-juego" : (pausada ? "pausado" : ""));
    const badgeCls = est === "Disponible" ? "tag-ok" : (est === "TIEMPO AGOTADO" ? "tag-bad" : "tag-warn");
    const relojTxt = est === "Disponible" ? "00:00:00" : (info.modo === "abierto" ? fmtHHMMSS(info.seg) : (pausada ? "⏸ " + fmtHHMMSS(info.restante) : (info.restante >= 0 ? fmtHHMMSS(info.restante) : "⏰ +" + fmtHHMMSS(info.restante))));
    const detalleTxt = est === "Disponible" ? "Mesa libre · elige cliente/tiempo y pulsa Iniciar" : (cobrado ? `Cobrado: $${info.ultimoCobrado.toFixed(2)}` : `${info.modo === 'abierto' ? 'Abierto' : info.minutos + ' min'} · Monto: $${info.monto.toFixed(2)}`);
    const opcionesHtml = [...DURACIONES_BILLAR, 0].map(m => `<option value="${m}" ${(info.selMin ?? 60) === m ? 'selected' : ''}>${fmtDuracionOpcion(m)}</option>`).join("");

    return `
      <div class="crono-card ${cardCls}" id="crono-card-${idKey}">
        <div class="crono-stripe"></div>
        <div class="crono-body">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:16px;">🎱 ${mesa}</strong>
            <span class="tag ${badgeCls}" id="crono-est-${idKey}">● ${est}</span>
          </div>
          <div class="crono-clock" id="crono-clk-${idKey}">${relojTxt}</div>
          <div id="crono-det-${idKey}" style="font-size:11px; color:var(--muted); text-align:center; font-weight:700;">${detalleTxt}</div>
          <div class="field-grp cliente-sug-wrap">
            <label>Cliente / Nota</label>
            <input type="text" id="inp-cli-${idKey}" value="${info.cliente || ''}" placeholder="Nombre o elige cliente abierto..."
                   onfocus="mostrarSugeridosBillar('${mesa}')" oninput="filtrarSugeridosBillar('${mesa}', this.value)"
                   onblur="setTimeout(()=>ocultarSugeridosBillar('${mesa}'), 200)" onchange="cambiarClienteBillar('${mesa}', this.value)">
            <div class="cliente-sug-list" id="sug-${idKey}"></div>
          </div>
          <div class="field-grp"><label>Tiempo / Modalidad</label><select ${activa ? 'disabled' : ''} onchange="cambiarSelTiempoBillar('${mesa}', this.value)">${opcionesHtml}</select></div>
          <div class="crono-btns">
            ${!activa ? `<button class="btn btn-green" style="grid-column: span 4; padding:9px;" onclick="iniciarCronoMesa('${mesa}')">▶ ${cobrado ? 'Iniciar otro' : 'Iniciar'}</button>` : ''}
            ${activa ? `<button class="btn" style="grid-column: span 4; padding:9px;" onclick="togglePausaBillar('${mesa}')">${pausada ? '▶ Reanudar' : '⏸ Pausar'}</button>` : ''}
            ${(ocupada && esBloque) ? `<button class="btn btn-sm" style="grid-column: span ${cobrado ? 4 : 2};" onclick="sumarMinutosBillar('${mesa}', 30)">➕ 30 min</button>` : ''}
            ${(activa && esBloque) ? `<button class="btn btn-sm" style="grid-column: span 2;" onclick="sumarMinutosBillar('${mesa}', -30)">➖ 30 min</button>` : ''}
            ${ocupada ? `<button class="btn btn-sm" style="grid-column: span ${esMesero ? 4 : 2};" onclick="abrirModalTrasladar('${mesa}')">🔀 Mover</button>` : ''}
            ${(ocupada && !esMesero) ? `<button class="btn btn-sm btn-red" style="grid-column: span 2;" onclick="reiniciarBillar('${mesa}')">🔄 Reiniciar</button>` : ''}
            ${(ocupada && !esMesero) ? `<button class="btn btn-gold" style="grid-column: span 4; padding:9px;" onclick="cobrarBillar('${mesa}')">💳 Cobrar Tiempo</button>` : ''}
            ${ocupada ? `<button class="btn btn-sm" style="grid-column: span 4;" onclick="precuentaMesaBillar('${mesa}')">🧾 Pre-cuenta</button>` : ''}
          </div>
        </div>
      </div>`;
  }).join("");
}

function mostrarSugeridosBillar(mesa) {
  if (["En Juego", "PAUSADO", "TIEMPO AGOTADO"].includes(getBillarInfo(mesa).estado)) return;
  filtrarSugeridosBillar(mesa, document.getElementById(`inp-cli-${mesa.replace(' ', '')}`).value);
}
function filtrarSugeridosBillar(mesa, texto) {
  const box = document.getElementById(`sug-${mesa.replace(' ', '')}`);
  if (!box) return;
  const q = normalizarTxt(texto);
  const abiertos = cuentasAbiertasOtrasMesas([...MESAS_BILLAR, mesa]).filter(o => !q || normalizarTxt(o.cliente).includes(q) || normalizarTxt(o.mesa).includes(q));
  if (!abiertos.length) { box.classList.remove("open"); return; }
  box.innerHTML = `<div style="padding:4px 8px; font-size:10px; font-weight:800; background:var(--card-2); color:var(--muted);">CLIENTES EN OTRAS MESAS:</div>` +
    abiertos.map(o => `<div class="cliente-sug-item" onmousedown="seleccionarClienteSugerido('${mesa}', ${o.id})"><div><strong>${o.cliente || '(Sin nombre)'}</strong> · ${o.mesa || 'Barra'}</div><strong style="color:var(--gold-hi);">$${calcOrderTotal(o).toFixed(2)}</strong></div>`).join("");
  box.classList.add("open");
}
function ocultarSugeridosBillar(mesa) { document.getElementById(`sug-${mesa.replace(' ', '')}`)?.classList.remove("open"); }
function seleccionarClienteSugerido(mesa, orderId) {
  const ord = state.orders.find(o => o.id === orderId); if (!ord) return;
  ocultarSugeridosBillar(mesa);
  if (!state.billar[mesa]) state.billar[mesa] = { estado: "Disponible", modo: "bloque", minutos: 60, acumuladoSeg: 0, inicio: null, selMin: 60 };
  state.billar[mesa].cliente = ord.cliente || "";
  document.getElementById(`inp-cli-${mesa.replace(' ', '')}`).value = ord.cliente || "";
  preguntarMismaPersona(ord, mesa, (decision) => {
    if (decision === "mover") { arrancarCronoDirecto(mesa, ord.id); mostrarAviso("Cuenta trasladada", `La cuenta #${ord.id} se movió a ${mesa}.`, "", "ok"); }
    else if (decision === "nueva") arrancarCronoDirecto(mesa, null);
  });
}

function actualizarRelojesCrono() {
  MESAS_BILLAR.forEach(mesa => {
    const info = getBillarInfo(mesa), idKey = mesa.replace(' ', '');
    const clk = document.getElementById(`crono-clk-${idKey}`), det = document.getElementById(`crono-det-${idKey}`), estEl = document.getElementById(`crono-est-${idKey}`);
    if (!clk || info.estado === "Disponible" || info.estado === "COBRADO") return;
    const est = info.agotado ? "TIEMPO AGOTADO" : info.estado;
    if (estEl) { estEl.textContent = `● ${est}`; if (info.agotado) estEl.className = "tag tag-bad"; }
    if (info.modo === "abierto") { clk.textContent = fmtHHMMSS(info.seg); if (det) det.textContent = `Abierto · Monto: $${info.monto.toFixed(2)}`; }
    else if (info.estado !== "PAUSADO") { clk.textContent = info.restante >= 0 ? fmtHHMMSS(info.restante) : "⏰ +" + fmtHHMMSS(info.restante); if (det) det.textContent = `${info.minutos} min · Monto: $${info.monto.toFixed(2)}`; }
  });
}
function cambiarClienteBillar(mesa, nombre) {
  if (!state.billar[mesa]) state.billar[mesa] = { estado: "Disponible", modo: "bloque", minutos: 60, acumuladoSeg: 0, inicio: null, selMin: 60 };
  state.billar[mesa].cliente = nombre.trim();
  const abierta = state.orders.find(o => o.status === "ABIERTA" && o.mesa === mesa && !o.esCredito);
  if (abierta && ["En Juego", "PAUSADO", "TIEMPO AGOTADO"].includes(state.billar[mesa].estado)) abierta.cliente = nombre.trim();
  saveState();
}
function cambiarSelTiempoBillar(mesa, val) {
  const m = parseInt(val);
  if (!state.billar[mesa]) state.billar[mesa] = { estado: "Disponible", modo: "bloque", minutos: 60, acumuladoSeg: 0, inicio: null, cliente: "" };
  state.billar[mesa].selMin = m; state.billar[mesa].modo = m === 0 ? "abierto" : "bloque"; state.billar[mesa].minutos = m === 0 ? 0 : m;
  saveState();
}
function iniciarCronoMesa(mesa) {
  const prev = state.billar[mesa] || { selMin: 60, cliente: "" };
  const coincidencia = buscarCuentaMismoCliente((prev.cliente || "").trim(), [mesa]);
  if (coincidencia) {
    preguntarMismaPersona(coincidencia, mesa, (decision) => {
      if (decision === "mover") arrancarCronoDirecto(mesa, coincidencia.id);
      else if (decision === "nueva") arrancarCronoDirecto(mesa, null);
    });
    return;
  }
  arrancarCronoDirecto(mesa, null);
}
function arrancarCronoDirecto(mesa, orderIdExistente) {
  const prev = state.billar[mesa] || { selMin: 60, cliente: "" };
  const selMin = prev.selMin !== undefined ? prev.selMin : 60;
  state.billar[mesa] = { estado: "En Juego", modo: selMin === 0 ? "abierto" : "bloque", minutos: selMin === 0 ? 0 : selMin, selMin, acumuladoSeg: 0, inicio: Date.now(), cliente: prev.cliente || "", promoCubiertos: 0, ultimoCobrado: 0 };
  if (!orderIdExistente) {
    let abierta = state.orders.find(o => o.status === "ABIERTA" && o.mesa === mesa && !o.esCredito);
    if (!abierta) {
      const newId = state.orders.length ? Math.max(...state.orders.map(o => o.id)) + 1 : 101;
      state.orders.push({ id: newId, fecha: state.fecha, cliente: prev.cliente || "", mesa, mesero: currentUser.nombre, status: "ABIERTA", payments: [], servicioPct: 10, items: [] });
    }
  }
  saveState(); renderCronoTab();
}
function togglePausaBillar(mesa) {
  const b = state.billar[mesa]; if (!b) return;
  if (b.estado === "En Juego") { b.acumuladoSeg += (Date.now() - b.inicio) / 1000; b.inicio = null; b.estado = "PAUSADO"; }
  else if (b.estado === "PAUSADO") { b.inicio = Date.now(); b.estado = "En Juego"; }
  saveState(); renderCronoTab(); if (document.getElementById("view-mapa").classList.contains("active")) renderMapa();
}
function sumarMinutosBillar(mesa, delta) {
  const b = state.billar[mesa]; if (!b || b.modo === "abierto") return;
  const nuevo = (b.minutos || 60) + delta;
  if (nuevo < 30) {
    return mostrarAviso(
      "Tiempo mínimo alcanzado",
      "No puedes reducir el tiempo por debajo de 30 minutos.",
      "Si deseas cancelar el tiempo de la mesa, utiliza el botón 'Reiniciar'.",
      "warn"
    );
  }
  b.minutos = nuevo; if (b.estado === "COBRADO") b.estado = "En Juego"; saveState(); renderCronoTab();
}
function cobrarBillar(mesa) {
  if (currentUser?.role === "MESERO") {
    return mostrarAviso("Acceso restringido", "El rol Mesero no tiene permisos para cobrar mesas.", "Solicita a Caja o Administrador que procese el cobro.", "err");
  }
  const info = getBillarInfo(mesa);
  if (state.billar[mesa]) {
    if (state.billar[mesa].estado === "En Juego" && state.billar[mesa].inicio) { state.billar[mesa].acumuladoSeg += (Date.now() - state.billar[mesa].inicio) / 1000; state.billar[mesa].inicio = null; }
    state.billar[mesa].estado = "COBRADO"; state.billar[mesa].ultimoCobrado = info.monto;
  }
  abrirMesaEnPOS(mesa);
  const desc = `Control de tiempo - ${mesa} (${info.modo === 'abierto' ? fmtHHMMSS(info.seg) : info.minutos + ' min'})`;
  const ex = draftItems.find(x => x.pid === 999);
  if (ex) { ex.price = info.monto; ex.name = desc; } else draftItems.push({ pid: 999, name: desc, qty: 1, price: info.monto });
  renderCarritoPOS(); guardarCuentaPOS(false, true, true); iniciarCobroPOS();
}
function precuentaMesaBillar(mesa) {
  const info = getBillarInfo(mesa);
  const abierta = state.orders.find(o => o.status === "ABIERTA" && o.mesa === mesa && !o.esCredito);
  const items = abierta ? [...abierta.items] : [];
  if (info.monto > 0 && !items.some(i => i.pid === 999)) {
    items.push({ pid: 999, name: `Control de tiempo - ${mesa}`, qty: 1, price: info.monto });
  }
  if (typeof construirTextoTicketOpcionE === "function") {
    const moneda = localStorage.getItem("cp_precuenta_moneda") || "AMBOS";
    mostrarTicketEnModal(construirTextoTicketOpcionE({
      items,
      mesa,
      cliente: abierta?.cliente || info.cliente || "General",
      mesero: abierta?.mesero || currentUser?.nombre || "",
      orderId: abierta?.id || null,
      sinServicio10: Boolean(abierta?.sinServicio10),
      pagadoUsd: abierta ? calcOrderPaid(abierta) : 0,
      esPrecuenta: true,
      moneda
    }), true);
    return;
  }
  const consumo = items.reduce((a, i) => a + i.qty * i.price, 0);
  const baseImp = +(consumo / 1.16).toFixed(2);
  const iva16 = +(consumo - baseImp).toFixed(2);
  const sinServ = Boolean(abierta?.sinServicio10);
  const serv = sinServ ? 0 : +(baseImp * 0.10).toFixed(2);
  const totalFinal = +(consumo + serv).toFixed(2);
  document.getElementById("ticket-contenido").textContent = [
    "       COUNTRY POOL",
    `    PRE-CUENTA · ${mesa}`,
    "--------------------------------",
    ...items.map(i => `${i.qty}x ${i.name.slice(0,18).padEnd(18)} $${(i.qty*i.price).toFixed(2)}`),
    "--------------------------------",
    `BASE IMPONIBLE:       $${baseImp.toFixed(2)}`,
    `IVA (16%):            $${iva16.toFixed(2)}`,
    sinServ ? `SERVICIO 10%:         $0.00 (Exento)` : `SERVICIO 10%:         $${serv.toFixed(2)}`,
    `TOTAL USD:            $${totalFinal.toFixed(2)}`,
    `TOTAL BS (BCV):   Bs ${(totalFinal * state.tasaBCV).toFixed(2)}`
  ].join("\n");
  openModal("modal-ticket");
}
function reiniciarBillar(mesa) {
  confirmarAccionModal({
    titulo: `🔄 Reiniciar ${mesa}`,
    descripcion: `¿Seguro que deseas reiniciar el cronómetro de ${mesa} a 00:00:00?`,
    textoBoton: "Sí, reiniciar mesa",
    claseBoton: "btn-red",
    onConfirmar: () => {
      delete state.billar[mesa];
      saveState();
      renderCronoTab();
      if (document.getElementById("view-mapa").classList.contains("active")) renderMapa();
    }
  });
}

function renderMapa() {
  document.getElementById("grid-billar").innerHTML = MESAS_BILLAR.map(m => {
    const info = getBillarInfo(m), orden = state.orders.find(o => o.status === "ABIERTA" && o.mesa === m);
    const cls = info.estado === "Disponible" ? "libre" : (info.agotado ? "agotado" : (info.estado === "PAUSADO" ? "pausado" : ""));
    const tiempoTxt = info.estado === "Disponible" ? "LIBRE" : (info.modo === "abierto" ? `▲ ${fmtHHMMSS(info.seg)}` : (info.agotado ? `⏰ +${fmtHHMMSS(info.restante)}` : `⏳ ${fmtHHMMSS(info.restante)}`));
    return `<div class="billar-table ${cls}" onclick="clickMesaBillarMapa('${m}')"><div class="pocket p-tl"></div><div class="pocket p-tr"></div><div class="pocket p-bl"></div><div class="pocket p-br"></div><div style="display:flex; justify-content:space-between; font-weight:800; font-size:12px; padding:0 8px;"><span>🎱 ${m}</span><span>${info.agotado ? "AGOTADO" : info.estado.toUpperCase()}</span></div><div style="font-size:24px; font-weight:900; text-align:center; margin:8px 0;">${tiempoTxt}</div><div style="display:flex; justify-content:space-between; font-size:11px; padding:0 6px;"><span>${orden ? `👤 ${orden.cliente || 'Cliente'} ($${calcOrderTotal(orden).toFixed(2)})` : 'Toca para iniciar'}</span>${info.estado !== "Disponible" ? `<strong>$${info.monto.toFixed(2)}</strong>` : ""}</div></div>`;
  }).join("");

  const renderNormalCard = (m, icon) => {
    const abierta = state.orders.find(o => o.status === "ABIERTA" && o.mesa === m && !o.esCredito);
    const cerradaHoy = state.orders.some(o => o.status === "PAGADA" && o.fecha === state.fecha && o.mesa === m);
    const ajena = abierta && currentUser?.role === "MESERO" && abierta.mesero !== currentUser.nombre;
    return `<div class="mesa-card ${abierta ? 'ocupada' : (cerradaHoy ? 'cerrada' : '')}" style="${ajena ? 'opacity:0.55; cursor:not-allowed;' : ''}" onclick="${ajena ? `mostrarAviso('Mesa ocupada por otro mesero','Esta mesa está siendo atendida actualmente por ${abierta.mesero}.','Consulta con ${abierta.mesero} o con Caja si necesitas trasladar productos.','warn')` : `abrirMesaEnPOS('${m}')`}"><div style="display:flex; justify-content:space-between; font-weight:800; font-size:12px;"><span>${icon} ${m}</span><span style="font-size:10px; color:${abierta ? 'var(--gold-hi)' : 'var(--felt)'};">${abierta ? '● ABIERTA' : (cerradaHoy ? 'Cerrada' : 'Libre')}</span></div><div style="font-size:11px; color:var(--muted); margin-top:4px;">${abierta ? `<strong>$${calcOrderTotal(abierta).toFixed(2)}</strong> · ${abierta.cliente || abierta.mesero}` : 'Toca para abrir'}</div></div>`;
  };
  document.getElementById("grid-mesas").innerHTML = MESAS_NORMALES.map(m => renderNormalCard(m, "🪑")).join("");
  document.getElementById("grid-barra").innerHTML = BARRAS.map(m => renderNormalCard(m, "🧾")).join("");
}
function clickMesaBillarMapa(mesa) { if (getBillarInfo(mesa).estado === "Disponible") iniciarCronoMesa(mesa); abrirMesaEnPOS(mesa); }

// ============================================================================
// PUNTO DE VENTA (POS) + TOBOS MIXTOS + SUBGRUPOS WHISKY/RON + ACOMPAÑANTES
// ============================================================================
function toggleOcultarAgotados(checked) {
  state.config.ocultarAgotados = Boolean(checked);
  saveState();
  renderCatalogo();
}

function esProductoAgotado(p) {
  if (p.noStock || p.esReceta) return false;
  if (p.comboItems && p.comboItems.length) {
    return p.comboItems.some(c => {
      const comp = state.products.find(x => x.id === c.pid);
      return !comp || (comp.stockBarra || 0) < c.qty;
    });
  }
  const stockReal = p.baseId ? (state.products.find(x => x.id === p.baseId)?.stockBarra || 0) : (p.stockBarra || 0);
  const req = p.baseId ? (p.mult || 1) : 1;
  return stockReal < req;
}

function renderPOS() {
  const cats = [...new Set(state.products.filter(p => p.category !== "COCINA").map(p => p.category))];
  document.getElementById("pos-cats").innerHTML = cats.map(c => {
    const count = draftItems.filter(it => state.products.find(p => p.id === it.pid)?.category === c).length;
    return `<button class="cat-chip ${c === activeCat ? 'active' : ''}" onclick="activeCat='${c}'; renderPOS();">${c}${count ? ` (${count})` : ''}</button>`;
  }).join("");

  const ocultarAg = Boolean(state.config?.ocultarAgotados);
  const favIds = [1, 2, 11, 12, 24, 71, 72, 50];
  document.getElementById("pos-favoritos").innerHTML = `<span style="font-size:10px; font-weight:800; color:var(--gold-hi); white-space:nowrap;">⭐ Más vendidos:</span>` +
    favIds.map(id => state.products.find(p => p.id === id))
      .filter(p => p && (!ocultarAg || !esProductoAgotado(p)))
      .map(p => `<button class="btn btn-sm" style="white-space:nowrap;" onclick="addProductoPOS(${p.id})">${p.name} $${p.price.toFixed(2)}</button>`).join("");

  renderCatalogo(); renderCarritoPOS(); actualizarAvisoCupoPOS(); actualizarBannerTasaHabil();
  document.getElementById("count-abiertas").textContent = cuentasVisiblesPorRol().length;
}

function renderBtnProducto(p) {
  const agotado = esProductoAgotado(p);
  const inCart = draftItems.find(x => x.pid === p.id);
  return `<div class="prod-btn ${inCart ? 'in-cart' : ''} ${agotado ? 'agotado' : ''}" onclick="${agotado ? `mostrarAviso('Producto agotado','${p.name} no tiene unidades suficientes disponibles en barra.','Repón o despacha mercancía en el módulo Inventario para habilitarlo automáticamente.','warn')` : `addProductoPOS(${p.id})`}" oncontextmenu="event.preventDefault(); subProductoPOS(${p.id})">${agotado ? `<span class="agotado-tag">AGOTADO</span>` : ""}${inCart ? `<span class="prod-badge">${inCart.qty}</span>` : ""}<div style="font-weight:800; font-size:11px; margin-bottom:3px;">${p.name}</div><div style="font-weight:900; color:var(--gold-hi); font-size:13px;">$${p.price.toFixed(2)}</div></div>`;
}

function renderCatalogo() {
  const q = document.getElementById("pos-buscar").value.trim().toLowerCase();
  const ocultarAg = Boolean(state.config?.ocultarAgotados);
  const area = document.getElementById("pos-productos");
  const visibles = state.products.filter(p => p.category !== "COCINA" && (!ocultarAg || !esProductoAgotado(p)));

  if (q) {
    const filtrados = visibles.filter(p => p.name.toLowerCase().includes(q));
    area.innerHTML = filtrados.length
      ? `<div class="prod-grid">${filtrados.map(renderBtnProducto).join("")}</div>`
      : `<p style="padding:16px; color:var(--muted); font-size:12px;">No se encontraron productos disponibles con "${q}".</p>`;
    return;
  }

  const list = visibles.filter(p => p.category === activeCat);
  if (!list.length) {
    area.innerHTML = `<p style="padding:16px; color:var(--muted); font-size:12px;">No hay productos con existencia en esta categoría (desmarca "Ocultar agotados" para verlos).</p>`;
    return;
  }

  if (activeCat === "CERVEZA") {
    const grupos = [
      { titulo: "UNIDADES", items: list.filter(p => !p.name.startsWith("TOBO") && !p.name.includes("LATA") && !p.name.startsWith("MICHELADA")) },
      { titulo: "TOBOS", items: list.filter(p => p.name.startsWith("TOBO")) },
      { titulo: "MICHELADA", items: list.filter(p => p.name.startsWith("MICHELADA")) },
      { titulo: "LATA", items: list.filter(p => p.name.includes("LATA") && !p.name.startsWith("TOBO")) }
    ];
    area.innerHTML = grupos.filter(g => g.items.length).map(g => `<div class="sub-header-lbl">${g.titulo}</div><div class="prod-grid">${g.items.map(renderBtnProducto).join("")}</div>`).join("");
  } else if (activeCat === "SERVICIOS DE WHISKY Y RON") {
    const esTrago = (p) => p.name.startsWith("TRAGO");
    const esDescorche = (p) => p.name.includes("DESCORCHE") || p.name.includes("ESPUMANTE");
    const esRon = (p) => !esTrago(p) && !esDescorche(p) && (
      p.name.includes("RON") || p.name.includes("CACIQUE") ||
      p.name.includes("SANTA TERESA") || p.name.includes("STA TERESA") || p.name.includes("STA. TERESA") ||
      p.name.includes("TEPUY") || p.name.includes("DIPLOMATICO") || p.name.includes("DIPLOMÁTICO") ||
      p.name.includes("CARUPANO") || p.name.includes("CARÚPANO") || p.name.includes("PAMPERO") || p.name.includes("LINCE")
    );
    const esWhisky = (p) => !esTrago(p) && !esDescorche(p) && !esRon(p);

    const grupos = [
      { titulo: "🥃 WHISKY (SERVICIOS / BOTELLAS)", items: list.filter(esWhisky) },
      { titulo: "🍾 RON (SERVICIOS / BOTELLAS)", items: list.filter(esRon) },
      { titulo: "🍸 TRAGOS", items: list.filter(esTrago) },
      { titulo: "🥂 ESPUMANTES, DESCORCHES Y OTROS", items: list.filter(esDescorche) }
    ];
    area.innerHTML = grupos.filter(g => g.items.length).map(g => `<div class="sub-header-lbl">${g.titulo}</div><div class="prod-grid">${g.items.map(renderBtnProducto).join("")}</div>`).join("");
  } else {
    area.innerHTML = `<div class="prod-grid">${list.map(renderBtnProducto).join("")}</div>`;
  }
}

function addProductoPOS(pid) {
  const p = state.products.find(x => x.id === pid); if (!p) return;
  const cat = (p.category || "").toUpperCase();
  const nom = (p.name || "").toUpperCase();
  const requiereAcomp = (p.acomp && p.acomp > 0) || (cat.includes("WHISKY") && (nom.startsWith("SERVICIO") || nom.startsWith("BOTELLA") || nom.startsWith("TRAGO")));
  if (requiereAcomp) {
    const cantAcomp = p.acomp > 0 ? p.acomp : (nom.startsWith("TRAGO") ? 1 : 2);
    return abrirModalAcompanante(p, cantAcomp);
  }
  const ex = draftItems.find(x => x.pid === pid && x.price === p.price);
  if (ex) ex.qty += 1; else draftItems.push({ pid: p.id, name: p.name, qty: 1, price: p.price });
  renderPOS();
}
function subProductoPOS(pid) {
  const idx = draftItems.findIndex(x => x.pid === pid); if (idx === -1) return;
  draftItems[idx].qty -= 1; if (draftItems[idx].qty <= 0) draftItems.splice(idx, 1);
  renderPOS();
}

let acompPending = null;
function abrirModalAcompanante(prod, totalAcomp) {
  acompPending = { prod, elegidos: [], total: totalAcomp || 1 };
  renderPasoAcompanante();
  openModal("modal-acomp");
}
function renderPasoAcompanante() {
  const { prod, elegidos, total } = acompPending;
  document.getElementById("acomp-titulo").textContent = `🥃 ${prod.name}`;
  document.getElementById("acomp-sub").textContent = `Selecciona el acompañante incluido sin costo adicional (${elegidos.length + 1} de ${total}):`;

  const buscarBebida = (kw) => state.products.find(x => (x.name || "").toUpperCase().includes(kw) && x.price > 0);
  const candidatos = [
    { kw: "AGUA 355", fallbackId: 24, fallbackName: "AGUA 355ML", icon: "💧" },
    { kw: "SODA", fallbackId: 31, fallbackName: "SODA LATA", icon: "🥤" },
    { kw: "JENGIBRE", fallbackId: 36, fallbackName: "AGUA SPARKLING JENGIBRE", icon: "🫚" },
    { kw: "PEPSI LATA", fallbackId: 200, fallbackName: "PEPSI LATA", icon: "🥤" },
    { kw: "PEPSI LITRO", fallbackId: 38, fallbackName: "PEPSI LITRO", icon: "🍾" },
    { kw: "7UP", fallbackId: 22, fallbackName: "7UP LATA", icon: "🍋" }
  ];

  const botonesHtml = candidatos.map(c => {
    const found = buscarBebida(c.kw);
    const pid = found ? found.id : c.fallbackId;
    const nom = found ? found.name : c.fallbackName;
    const stock = found ? (found.stockBarra || 0) : 0;
    return `<button class="btn btn-gold" style="justify-content:space-between;" onclick="elegirAcomp(${pid}, '${nom.replace(/'/g, "\\'")}')">
      <span>${c.icon} ${nom} ($0.00)</span>
      <span style="font-size:11px; opacity:0.85;">Stock: ${stock}</span>
    </button>`;
  }).join("");

  document.getElementById("acomp-opciones").innerHTML = botonesHtml +
    `<button class="btn" style="justify-content:flex-start;" onclick="elegirAcomp(null, '')">🚫 Sin acompañante / Seco</button>`;
}
function elegirAcomp(pid, name) {
  acompPending.elegidos.push({ pid, name });
  if (acompPending.elegidos.length < acompPending.total) return renderPasoAcompanante();
  const prod = acompPending.prod;
  const ex = draftItems.find(x => x.pid === prod.id && x.price === prod.price);
  if (ex) ex.qty += 1; else draftItems.push({ pid: prod.id, name: prod.name, qty: 1, price: prod.price });
  acompPending.elegidos.forEach(a => {
    if (a.pid) {
      const labelAcomp = `Acomp: ${a.name}`;
      const exA = draftItems.find(x => x.pid === a.pid && x.price === 0);
      if (exA) exA.qty += 1; else draftItems.push({ pid: a.pid, name: labelAcomp, qty: 1, price: 0 });
    }
  });
  closeModal("modal-acomp");
  renderPOS();
}

function calcOrderTotal(o) {
  return (o.items || []).reduce((acc, it) => acc + (it.qty * it.price), 0);
}

function calcOrderGrandTotal(o) {
  const consumo = calcOrderTotal(o);
  if (o.sinServicio10 || o.servicioPct === 0) return consumo;
  const baseImp = +(consumo / 1.16).toFixed(2);
  const serv = o.servicioCobradoUsd !== undefined ? Number(o.servicioCobradoUsd) : +(baseImp * 0.10).toFixed(2);
  return +(consumo + serv).toFixed(2);
}

function calcOrderPaid(o) {
  return (o.payments || []).reduce((acc, p) => {
    const tasaUsar = p.tasaPropia || p.tasa || state.tasaBCV || 1;
    if (p.cur === "BS") return acc + ((p.amount / tasaUsar) - (p.comisionUsd || 0));
    return acc + (p.amount - (p.comisionUsd || 0));
  }, 0);
}

function renderCarritoPOS() {
  const box = document.getElementById("pos-carrito");
  const consumo = draftItems.reduce((a, it) => a + (it.qty * it.price), 0);
  const baseImp = +(consumo / 1.16).toFixed(2);
  const iva16 = +(consumo - baseImp).toFixed(2);
  const ord = currentOrderId ? state.orders.find(o => o.id === currentOrderId) : null;
  const sinServ = Boolean(ord?.sinServicio10 || ord?.servicioPct === 0);
  const serv10 = sinServ ? 0 : +(baseImp * 0.10).toFixed(2);
  const total = +(consumo + serv10).toFixed(2);

  if (!draftItems.length) {
    box.innerHTML = `<div style="text-align:center; color:var(--muted); padding:24px 0; font-size:12px;">Sin productos cargados</div>`;
  } else {
    box.innerHTML = draftItems.map((it, idx) => `
      <div class="cart-item">
        <div><strong>${it.qty}x ${it.name}</strong> <span style="color:var(--muted); font-size:11px;">($${it.price.toFixed(2)})</span></div>
        <div style="display:flex; align-items:center; gap:6px;">
          <strong>$${(it.qty * it.price).toFixed(2)}</strong>
          <button class="btn btn-sm btn-red" style="padding:2px 6px;" onclick="quitarItemBorrador(${idx})">✕</button>
        </div>
      </div>`).join("");
  }

  document.getElementById("pos-total-usd").textContent = `$${total.toFixed(2)}`;
  const desgEl = document.getElementById("pos-total-desglose");
  if (desgEl) {
    desgEl.textContent = consumo > 0
      ? (sinServ
          ? `Base: $${baseImp.toFixed(2)} + IVA 16%: $${iva16.toFixed(2)} (Sin serv. 10%)`
          : `Base: $${baseImp.toFixed(2)} + IVA 16%: $${iva16.toFixed(2)} + Serv. 10% s/base: $${serv10.toFixed(2)}`)
      : "";
  }
  document.getElementById("pos-total-bcv").textContent = `Bs ${(total * state.tasaBCV).toFixed(2)} BCV`;
  document.getElementById("pos-total-eur").textContent = `Bs ${(total * state.tasaEUR).toFixed(2)} EUR`;

  const banner = document.getElementById("pos-estado-pago");
  if (!ord) {
    banner.style.background = "var(--card-2)";
    banner.style.color = "var(--muted)";
    banner.textContent = "Cuenta sin guardar";
  } else {
    const pagado = calcOrderPaid(ord);
    const diff = +(pagado - total).toFixed(2);
    if (diff < -0.01) {
      banner.style.background = "var(--bad-bg)";
      banner.style.color = "var(--danger)";
      const abonoTxt = pagado > 0.005 ? ` (Abonó $${pagado.toFixed(2)})` : "";
      banner.textContent = `⚠️ FALTAN $${(-diff).toFixed(2)} (Bs ${(-diff * state.tasaBCV).toFixed(2)})${abonoTxt}`;
    } else if (diff > 0.01) {
      banner.style.background = "var(--warn-bg)";
      banner.style.color = "var(--gold-hi)";
      banner.textContent = `⚠️ SOBRAN $${diff.toFixed(2)} (Bs ${(diff * state.tasaBCV).toFixed(2)})`;
    } else {
      banner.style.background = "var(--ok-bg)";
      banner.style.color = "var(--felt)";
      banner.textContent = "✓ CUADRADO: nada por cobrar";
    }
  }
  const count = draftItems.reduce((a, it) => a + it.qty, 0);
  if (document.getElementById("fab-count")) document.getElementById("fab-count").textContent = count;
  if (document.getElementById("fab-total")) document.getElementById("fab-total").textContent = `$${total.toFixed(2)}`;
  if (document.getElementById("pos-cuenta-titulo")) document.getElementById("pos-cuenta-titulo").textContent = ord ? `Cuenta #${ord.id} — ${ord.mesa || 'Barra'}` : "Cuenta nueva (sin guardar)";
  if (typeof actualizarContadorMisCuentas === "function") actualizarContadorMisCuentas();
}

function toggleMobileTicket(open) {
  const el = document.getElementById("pos-ticket-drawer");
  if (open) el.classList.add("mobile-open"); else el.classList.remove("mobile-open");
}

function descontarInventario(items, factor = -1, motivo = "VENTA", orderId = null) {
  items.forEach(it => {
    const p = state.products.find(x => x.id === it.pid); if (!p || p.noStock) return;

    if (p.comboItems && p.comboItems.length) {
      p.comboItems.forEach(comp => {
        const target = state.products.find(x => x.id === comp.pid);
        if (target) {
          const delta = factor * it.qty * comp.qty;
          target.stockBarra = Math.max(0, target.stockBarra + delta);
          state.invMovimientos.unshift({
            id: Date.now() + Math.random(), fecha: new Date().toLocaleString(),
            pid: target.id, prod: target.name, ubic: "BARRA",
            motivo: `${motivo} (${p.name})`, delta, usuario: currentUser.nombre, orderId, revertido: false
          });
        }
      });
      return;
    }

    if (p.esReceta && RECETAS_COCINA[p.id]) {
      RECETAS_COCINA[p.id].forEach(ing => {
        const insumo = state.products.find(x => x.id === ing.pid);
        if (insumo) {
          const delta = factor * it.qty * ing.qty;
          insumo.stockBarra = Math.max(0, insumo.stockBarra + delta);
          state.invMovimientos.unshift({ id: Date.now() + Math.random(), fecha: new Date().toLocaleString(), pid: insumo.id, prod: insumo.name, ubic: "BARRA", motivo: `${motivo} (${p.name})`, delta, usuario: currentUser.nombre, orderId, revertido: false });
        }
      });
      return;
    }

    const target = p.baseId ? state.products.find(x => x.id === p.baseId) : p;
    if (target) {
      const delta = factor * it.qty * (p.mult || 1);
      target.stockBarra = Math.max(0, target.stockBarra + delta);
      state.invMovimientos.unshift({ id: Date.now() + Math.random(), fecha: new Date().toLocaleString(), pid: target.id, prod: target.name, ubic: "BARRA", motivo, delta, usuario: currentUser.nombre, orderId, revertido: false });
    }
  });
}

function guardarCuentaPOS(mostrarVelo = true, saltarCheckDuplicado = false, silencioso = false) {
  if (!draftItems.length && !currentOrderId) {
    mostrarAviso(
      "La comanda está vacía",
      "Aún no has agregado productos o tiempos de billar a esta cuenta.",
      "Selecciona al menos un producto del catálogo antes de guardar o cobrar.",
      "warn"
    );
    return false;
  }
  const esCredito = document.getElementById("pos-credito").checked, responsable = document.getElementById("pos-responsable").value.trim();
  if (esCredito && !responsable) {
    mostrarAviso(
      "Falta el Responsable del crédito",
      "Marcaste esta cuenta como Crédito pero el campo 'Responsable' está vacío.",
      "Escribe el nombre de quien autoriza el crédito (ej. Juan Ponce, Eric Yepez) y asegúrate de anotar también el nombre del Cliente deudor.",
      "warn"
    );
    return false;
  }

  const cliente = document.getElementById("pos-cliente").value.trim(), mesa = document.getElementById("pos-mesa").value;
  if (!currentOrderId && !saltarCheckDuplicado && cliente) {
    const previa = buscarCuentaMismoCliente(cliente, [mesa]);
    if (previa) {
      preguntarMismaPersona(previa, mesa || "Barra", (decision) => {
        if (decision === "mover") {
          draftItems.forEach(it => { const ex = previa.items.find(x => x.pid === it.pid && x.price === it.price); if (ex) ex.qty += it.qty; else previa.items.push({ ...it }); });
          descontarInventario(draftItems, -1, "VENTA", previa.id);
          if (mesa) previa.mesa = mesa;
          saveState(); cargarOrdenEnPOS(previa.id);
          if (mostrarVelo) activarVeloPostGuardado(`Consumo sumado a Cuenta #${previa.id}`);
        } else if (decision === "nueva") guardarCuentaPOS(mostrarVelo, true, silencioso);
      });
      return false;
    }
  }

  const data = { fecha: document.getElementById("pos-fecha").value || state.fecha, cliente, mesa, mesero: document.getElementById("pos-mesero").value, esCredito, responsable, items: JSON.parse(JSON.stringify(draftItems)) };
  if (!currentOrderId) {
    const newId = state.orders.length ? Math.max(...state.orders.map(o => o.id)) + 1 : 101;
    state.orders.push({ id: newId, status: "ABIERTA", payments: [], servicioPct: 10, ...data });
    descontarInventario(data.items, -1, "VENTA", newId);
    currentOrderId = newId;
  } else {
    const ord = state.orders.find(o => o.id === currentOrderId);
    descontarInventario(ord.items, +1, "EDICIÓN CUENTA", ord.id);
    Object.assign(ord, data);
    descontarInventario(ord.items, -1, "VENTA", ord.id);
  }
  saveState(); renderPOS(); toggleMobileTicket(false);
  if (mostrarVelo && !silencioso) activarVeloPostGuardado(`✔ Cuenta #${currentOrderId} (${mesa || 'Barra'}) guardada`);
  return true;
}

function activarVeloPostGuardado(titulo) {
  document.getElementById("velo-titulo").textContent = titulo;
  document.getElementById("velo-post-guardado").classList.add("open");
}
function cerrarVeloYNueva() { document.getElementById("velo-post-guardado").classList.remove("open"); nuevaCuentaPOS(); }
function cerrarVeloYSeguir() { document.getElementById("velo-post-guardado").classList.remove("open"); }

function nuevaCuentaPOS() {
  currentOrderId = null; draftItems = [];
  document.getElementById("pos-cliente").value = ""; document.getElementById("pos-mesa").value = "";
  document.getElementById("pos-credito").checked = false; document.getElementById("pos-responsable").value = "";
  toggleCreditoInput(); renderPOS();
}
function abrirMesaEnPOS(mesa) {
  switchTab("pos");
  const abierta = state.orders.find(o => o.status === "ABIERTA" && o.mesa === mesa && !o.esCredito);
  if (abierta) cargarOrdenEnPOS(abierta.id);
  else { nuevaCuentaPOS(); document.getElementById("pos-mesa").value = mesa; }
}
function cargarOrdenEnPOS(oid) {
  const ord = state.orders.find(o => o.id === oid); if (!ord) return;
  currentOrderId = ord.id;
  document.getElementById("pos-fecha").value = ord.fecha; document.getElementById("pos-cliente").value = ord.cliente || "";
  document.getElementById("pos-mesa").value = ord.mesa || ""; document.getElementById("pos-mesero").value = ord.mesero || "";
  document.getElementById("pos-credito").checked = !!ord.esCredito; document.getElementById("pos-responsable").value = ord.responsable || "";
  toggleCreditoInput(); draftItems = JSON.parse(JSON.stringify(ord.items)); renderPOS();
}

function abrirOtrasCuentas() {
  const abiertas = cuentasVisiblesPorRol();
  document.getElementById("otras-modal-count").textContent = abiertas.length;
  const tbody = document.getElementById("otras-cuentas-tbody");
  tbody.innerHTML = abiertas.length ? abiertas.map(o => {
    const esActual = o.id === currentOrderId;
    return `<tr style="${esActual ? 'background:var(--gold); color:var(--on-accent); font-weight:800;' : 'cursor:pointer;'}" onclick="cargarOrdenEnPOS(${o.id}); closeModal('modal-otras-cuentas');"><td><strong>${o.mesa || 'Barra'}${esActual ? ' ★' : ''}</strong></td><td>${o.cliente || '(sin nombre)'}</td><td>${o.mesero || '—'}</td><td class="text-right"><strong>$${calcOrderTotal(o).toFixed(2)}</strong></td><td><button class="btn btn-sm ${esActual ? '' : 'btn-gold'}">${esActual ? 'Actual' : 'Abrir'}</button></td></tr>`;
  }).join("") : `<tr><td colspan="5" style="text-align:center; color:var(--muted); padding:16px;">No tienes cuentas abiertas hoy.</td></tr>`;
  openModal("modal-otras-cuentas");
}

let trasladarOrigenMesa = null;
function abrirModalTrasladar(mesaDesdeCrono = null) {
  trasladarOrigenMesa = mesaDesdeCrono || (currentOrderId ? state.orders.find(o => o.id === currentOrderId)?.mesa : null);
  if (!trasladarOrigenMesa && !currentOrderId) {
    return mostrarAviso("Cuenta sin guardar", "Debes guardar la cuenta antes de trasladarla a otra mesa.", "Pulsa '💾 Guardar' y luego vuelve a presionar '🔀 Trasladar'.", "warn");
  }
  const ocupadas = new Set(state.orders.filter(o => o.status === "ABIERTA" && !o.esCredito).map(o => o.mesa));
  const libres = [...MESAS_BILLAR, ...MESAS_NORMALES, ...BARRAS].filter(m => !ocupadas.has(m) && m !== trasladarOrigenMesa);
  document.getElementById("trasladar-sub").textContent = `Origen: ${trasladarOrigenMesa || 'Sin mesa'}`;
  document.getElementById("trasladar-mesa-sel").innerHTML = libres.map(m => `<option value="${m}">${m}</option>`).join("");
  openModal("modal-trasladar");
}
function confirmarTrasladarCuenta() {
  const mDest = document.getElementById("trasladar-mesa-sel").value; if (!mDest) return;
  const ord = currentOrderId ? state.orders.find(o => o.id === currentOrderId) : state.orders.find(o => o.status === "ABIERTA" && o.mesa === trasladarOrigenMesa);
  if (ord) { ord.mesa = mDest; if (ord.id === currentOrderId) document.getElementById("pos-mesa").value = mDest; }
  if (trasladarOrigenMesa && state.billar[trasladarOrigenMesa] && MESAS_BILLAR.includes(mDest)) { state.billar[mDest] = { ...state.billar[trasladarOrigenMesa] }; delete state.billar[trasladarOrigenMesa]; }
  saveState(); closeModal("modal-trasladar"); renderPOS(); if (document.getElementById("view-crono").classList.contains("active")) renderCronoTab();
}

function abrirModalCancelarCuenta() {
  if (!currentOrderId) {
    return mostrarAviso("Cuenta sin guardar", "Esta comanda aún no ha sido guardada en el sistema.", "Si deseas limpiar los productos cargados, presiona '➕ Nueva'.", "info");
  }
  document.getElementById("cancelar-pin-inp").value = "";
  openModal("modal-cancelar-cuenta");
}
function confirmarCancelarCuenta() {
  if (currentUser.role !== "ADMIN") {
    const pin = document.getElementById("cancelar-pin-inp").value.trim();
    if (!(state.users || DEFAULT_USERS).find(u => u.pin === pin && u.role === "ADMIN")) {
      return mostrarAviso("PIN de Administrador inválido", "Se requiere autorización de un Administrador para cancelar una cuenta.", "Pide al encargado que ingrese su PIN de Administrador.", "err");
    }
  }
  const motivo = document.getElementById("cancelar-motivo-sel").value;
  const ord = state.orders.find(o => o.id === currentOrderId);
  descontarInventario(ord.items, +1, `CANCELACIÓN (${motivo})`, ord.id);
  ord.status = "CANCELADA";
  state.reaperturas.unshift({ orderId: ord.id, fecha: new Date().toLocaleString(), usuario: currentUser.nombre, motivo: `CANCELADA: ${motivo}`, pagadoPrevio: 0 });
  saveState(); closeModal("modal-cancelar-cuenta"); nuevaCuentaPOS();
}

function abrirModalUnirCuentas() {
  if (!currentOrderId) return mostrarAviso("Guarda primero", "Guarda la cuenta principal antes de unirla con otra.", "Pulsa '💾 Guardar' y luego vuelve a intentar.", "warn");
  const candidatas = cuentasVisiblesPorRol().filter(o => o.id !== currentOrderId);
  if (!candidatas.length) return mostrarAviso("Sin cuentas disponibles", "No hay otras cuentas abiertas para unir en este momento.", "Abre o guarda otra mesa primero si deseas fusionar consumos.", "info");
  document.getElementById("unir-lista").innerHTML = candidatas.map(o => `<label style="display:flex; justify-content:space-between; padding:8px; border-bottom:1px solid var(--hairline); cursor:pointer;"><span><input type="checkbox" class="unir-chk" value="${o.id}"> <strong>#${o.id} · ${o.mesa || 'Barra'}</strong> (${o.cliente || 'Sin nombre'})</span><strong>$${calcOrderTotal(o).toFixed(2)}</strong></label>`).join("");
  openModal("modal-unir");
}
function confirmarUnirCuentas() {
  const ids = [...document.querySelectorAll(".unir-chk:checked")].map(x => parseInt(x.value)); if (!ids.length) return;
  const principal = state.orders.find(o => o.id === currentOrderId);
  ids.forEach(id => {
    const otra = state.orders.find(o => o.id === id);
    otra.items.forEach(it => { const ex = principal.items.find(x => x.pid === it.pid && x.price === it.price); if (ex) ex.qty += it.qty; else principal.items.push({...it}); });
    otra.status = "UNIDA";
  });
  saveState(); closeModal("modal-unir"); cargarOrdenEnPOS(currentOrderId);
}

function abrirModalDividirCuenta() {
  if (!currentOrderId) return mostrarAviso("Guarda primero", "Debes guardar la cuenta antes de dividir productos a otra mesa.", "Pulsa '💾 Guardar' y luego selecciona '✂ Dividir'.", "warn");
  const ord = state.orders.find(o => o.id === currentOrderId);
  document.getElementById("dividir-mesa-destino").innerHTML = [...MESAS_NORMALES, ...BARRAS].filter(m => m !== ord.mesa).map(m => `<option value="${m}">${m}</option>`).join("");
  document.getElementById("dividir-items-lista").innerHTML = ord.items.map((it, idx) => `<div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid var(--hairline);"><span>${it.name} (Hay ${it.qty})</span><input type="number" class="div-qty" data-idx="${idx}" min="0" max="${it.qty}" value="0" style="width:70px; text-align:right;"></div>`).join("");
  openModal("modal-dividir");
}
function confirmarDividirCuenta() {
  const ord = state.orders.find(o => o.id === currentOrderId), mesaDest = document.getElementById("dividir-mesa-destino").value;
  const nuevosItems = [];
  document.querySelectorAll(".div-qty").forEach(inp => { const idx = parseInt(inp.dataset.idx), mover = parseFloat(inp.value) || 0; if (mover > 0 && mover <= ord.items[idx].qty) { nuevosItems.push({ ...ord.items[idx], qty: mover }); ord.items[idx].qty -= mover; } });
  if (!nuevosItems.length) return mostrarAviso("Sin cantidades seleccionadas", "No indicaste cuántos productos mover a la nueva cuenta.", "Escribe una cantidad mayor a 0 en al menos un producto.", "warn");
  ord.items = ord.items.filter(i => i.qty > 0);
  const newId = Math.max(...state.orders.map(o => o.id)) + 1;
  state.orders.push({ id: newId, fecha: ord.fecha, cliente: ord.cliente, mesa: mesaDest, mesero: ord.mesero, status: "ABIERTA", payments: [], servicioPct: 10, items: nuevosItems });
  saveState(); closeModal("modal-dividir"); cargarOrdenEnPOS(currentOrderId);
}

function evaluarCupoResponsable(resp, montoEstaCuenta, excluirOid = null) {
  const norm = resp.trim().toUpperCase(); if (!norm) return null;
  const cupoObj = state.cupos.find(c => [c.nombre.toUpperCase(), ...(c.alias || "").split("|").map(x => x.trim().toUpperCase())].includes(norm));
  if (!cupoObj) return null;
  const consumido = state.orders.filter(o => o.esCredito && o.id !== excluirOid && (o.responsable || "").trim().toUpperCase() === norm && o.status === "ABIERTA").reduce((acc, o) => acc + (calcOrderTotal(o) - calcOrderPaid(o)), 0);
  const conEsta = consumido + montoEstaCuenta;
  return { ...cupoObj, consumido, conEsta, disponible: cupoObj.cupo - conEsta, excede: conEsta > cupoObj.cupo + 0.005 };
}
function actualizarAvisoCupoPOS() {
  const banner = document.getElementById("pos-cupo-banner"); if (!banner) return;
  const esCred = document.getElementById("pos-credito").checked, resp = document.getElementById("pos-responsable").value;
  if (!esCred || !resp.trim()) { banner.style.display = "none"; return; }
  const total = draftItems.reduce((a, it) => a + it.qty * it.price, 0);
  const ev = evaluarCupoResponsable(resp, total, currentOrderId); if (!ev) { banner.style.display = "none"; return; }
  banner.style.display = "block";
  banner.style.background = ev.excede ? "var(--bad-bg)" : "var(--ok-bg)";
  banner.style.color = ev.excede ? "var(--danger)" : "var(--felt)";
  banner.textContent = ev.excede ? `⚠ CUPO SUPERADO (${ev.nombre}): Consumido $${ev.consumido.toFixed(2)}/$${ev.cupo.toFixed(2)}` : `✔ Cupo ${ev.nombre}: Disponible tras cuenta $${ev.disponible.toFixed(2)}`;
}
function toggleCreditoInput() { document.getElementById("pos-responsable").disabled = !document.getElementById("pos-credito").checked; actualizarAvisoCupoPOS(); }
function actualizarTasas() { state.tasaBCV = parseFloat(document.getElementById("pos-tasa-bcv").value) || 0; state.tasaEUR = parseFloat(document.getElementById("pos-tasa-eur").value) || 0; saveState(); renderCarritoPOS(); }
function openModal(id) { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }

window.addEventListener("keydown", e => {
  let digito = null;
  if (e.key >= "0" && e.key <= "9") digito = e.key;
  else if (e.code && e.code.startsWith("Numpad") && e.code.length === 7) { const n = e.code.replace("Numpad", ""); if (n >= "0" && n <= "9") digito = n; }
  const esEnter = e.key === "Enter" || e.code === "NumpadEnter", esBackspace = e.key === "Backspace" || e.key === "Delete";
  const loginScreen = document.getElementById("login-screen");
  if (loginScreen && loginScreen.style.display !== "none") {
    if (digito !== null) { e.preventDefault(); pinKey(digito); }
    else if (esBackspace) { e.preventDefault(); pinDel(); }
    else if (esEnter) { e.preventDefault(); pinLogin(); }
    return;
  }
  if (e.key === "Escape") document.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
  if (e.key === "F2" && document.getElementById("view-pos").classList.contains("active") && currentUser?.role !== "MESERO") { e.preventDefault(); iniciarCobroPOS(); }
});
window.addEventListener("DOMContentLoaded", () => { updatePinDots(); });