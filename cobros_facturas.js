// ============================================================================
// COBROS_FACTURAS.JS — Cobros v18 (Servicio s/Base, Sobrantes, CxC y Ticket E)
// ============================================================================

function calcOrderTotal(ord) {
  return (ord.items || []).reduce((a, it) => a + it.qty * it.price, 0);
}

function calcServicioBase(consumo, sinServicio = false) {
  if (sinServicio || consumo <= 0) return 0;
  const baseImp = +(consumo / 1.16).toFixed(2);
  return +(baseImp * 0.10).toFixed(2);
}

function calcOrderGrandTotal(ord) {
  const consumo = calcOrderTotal(ord);
  if (ord.sinServicio10 || ord.servicioPct === 0) return consumo;
  const serv = ord.servicioCobradoUsd !== undefined
    ? Number(ord.servicioCobradoUsd)
    : calcServicioBase(consumo, false);
  return +(consumo + serv).toFixed(2);
}

function calcOrderPaid(ord) {
  return (ord.payments || []).reduce((a, p) => {
    const tasaUsar = p.tasaPropia || p.tasa || state.tasaBCV || 1;
    const usd = p.cur === "BS" ? (p.amount / tasaUsar) : p.amount;
    return a + (usd - (p.comisionUsd || 0));
  }, 0);
}

function iniciarCobroPOS() {
  if (currentUser?.role === "MESERO") {
    return mostrarAviso("Acceso restringido", "El rol Mesero no está autorizado para cobrar cuentas.", "Pide a Caja o Administrador que realice el cobro desde su estación.", "err");
  }
  if (!guardarCuentaPOS(false, false, true)) return;
  abrirCobroModal(currentOrderId);
}

let cobroOrderId = null;
let cobroMetodo = "PAGO_MOVIL_BS";
let cobroCalcRef = "BCV";
let cobroServicioPct = 10;
let cobroEurActivo = false;
let cobroCapturaCur = "BS";
let cobroTasaOtra = "";

function abrirCobroModal(oid) {
  cobroOrderId = oid;
  const ord = state.orders.find(o => o.id === oid);
  if (!ord) return;

  // Tasa EUR apagada por defecto en cada cobro nuevo
  cobroEurActivo = false;
  cobroCalcRef = "BCV";
  cobroServicioPct = (ord.sinServicio10 || ord.servicioPct === 0) ? 0 : 10;

  // Si es cuenta a crédito de una fecha anterior, precarga la tasa BCV de hoy en "Otra tasa"
  cobroTasaOtra = (ord.esCredito && ord.fecha !== state.fecha && state.tasaBCV > 0)
    ? String(state.tasaBCV)
    : "";

  const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo) || PAYMENT_METHODS[0];
  cobroCapturaCur = metObj.cur;

  document.getElementById("cobro-titulo").textContent = `Cobrar Cuenta #${ord.id} · ${ord.mesa || 'Barra'}`;
  document.getElementById("cobro-monto").value = "";
  document.getElementById("cobro-referencia").value = "";
  inyectarControlesCobroAvanzado();
  renderCobroModal();
  openModal("modal-cobro");
}

function inyectarControlesCobroAvanzado() {
  const refEurBtn = document.getElementById("ref-eur");
  if (refEurBtn && !document.getElementById("btn-toggle-eur-cobro")) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:6px; width:100%;";
    wrap.innerHTML = `
      <button type="button" id="btn-toggle-eur-cobro" class="btn btn-sm" onclick="toggleEurCobro()">🔒 Activar tasa EUR</button>
      <button type="button" id="btn-toggle-captura-cur" class="btn btn-sm btn-blue" onclick="toggleCapturaMonedaCobro()">$ ⇄ Bs</button>
      <div id="box-otra-tasa-cobro" style="display:none; align-items:center; gap:4px; margin-left:auto;">
        <span style="font-size:11px; font-weight:700; color:var(--muted);">Otra tasa Bs/$:</span>
        <input type="number" id="inp-otra-tasa-cobro" step="0.01" placeholder="${state.tasaBCV}" style="width:85px; padding:3px 6px; font-size:12px;" oninput="actualizarOtraTasaCobro(this.value)">
      </div>
    `;
    refEurBtn.parentElement.appendChild(wrap);
  }
}

function toggleEurCobro() {
  cobroEurActivo = !cobroEurActivo;
  if (!cobroEurActivo && cobroCalcRef === "EUR") cobroCalcRef = "BCV";
  renderCobroModal();
}

function toggleCapturaMonedaCobro() {
  cobroCapturaCur = cobroCapturaCur === "USD" ? "BS" : "USD";
  actualizarPreviewCobro();
}

function actualizarOtraTasaCobro(val) {
  cobroTasaOtra = val;
  if (parseFloat(val) > 0) cobroCalcRef = "OTRA";
  else if (cobroCalcRef === "OTRA") cobroCalcRef = "BCV";
  renderCobroModal();
}

function setServicioPct(pct) {
  cobroServicioPct = pct;
  const ord = state.orders.find(o => o.id === cobroOrderId);
  if (ord) {
    ord.servicioPct = pct;
    ord.sinServicio10 = (pct === 0);
  }
  saveState();
  renderCobroModal();
  if (typeof renderCarritoPOS === "function") renderCarritoPOS();
}

function setCalcRef(ref) {
  if (ref === "EUR") cobroEurActivo = true;
  cobroCalcRef = ref;
  renderCobroModal();
}

function getTasaCalculoCobro(ord) {
  if (cobroCalcRef === "OTRA") {
    const t = parseFloat(cobroTasaOtra);
    if (t > 0) return t;
  }
  if (cobroCalcRef === "EUR" && cobroEurActivo) {
    return state.tasaEUR || 0;
  }
  return state.tasaBCV || 1;
}

function renderCobroModal() {
  const ord = state.orders.find(o => o.id === cobroOrderId);
  if (!ord) return;

  const consumoUsd = calcOrderTotal(ord);
  const baseImpUsd = +(consumoUsd / 1.16).toFixed(2);
  const servicioUsd = cobroServicioPct ? +(baseImpUsd * (cobroServicioPct / 100)).toFixed(2) : 0;
  const totalConServ = +(consumoUsd + servicioUsd).toFixed(2);
  const pagadoUsd = calcOrderPaid(ord);
  const faltaUsd = Math.max(0, +(totalConServ - pagadoUsd).toFixed(2));

  document.getElementById("cobro-base-usd").textContent = `$${consumoUsd.toFixed(2)}`;
  document.getElementById("btn-serv-10").className = `btn btn-sm ${cobroServicioPct === 10 ? 'btn-gold' : ''}`;
  document.getElementById("btn-serv-0").className = `btn btn-sm ${cobroServicioPct === 0 ? 'btn-gold' : ''}`;

  const receptorServ = ord.mesero ? ord.mesero : "Billar / Casa";
  document.getElementById("cobro-servicio-info").textContent = cobroServicioPct
    ? `+ Servicio 10% s/base $${baseImpUsd.toFixed(2)} (${receptorServ}): $${servicioUsd.toFixed(2)}`
    : "Sin servicio adicional";

  document.getElementById("cobro-total-usd").textContent = `$${totalConServ.toFixed(2)}`;
  let bsTxt = `Bs ${(totalConServ * state.tasaBCV).toFixed(2)} (BCV ${state.tasaBCV.toFixed(2)})`;
  if (cobroEurActivo && state.tasaEUR > 0) {
    bsTxt += ` · Bs ${(totalConServ * state.tasaEUR).toFixed(2)} (EUR ${state.tasaEUR.toFixed(2)})`;
  }
  document.getElementById("cobro-total-bs").textContent = bsTxt;

  document.getElementById("cobro-chip-pagado").textContent = `Pagado: $${pagadoUsd.toFixed(2)}`;
  document.getElementById("cobro-chip-falta").textContent = faltaUsd > 0.01 ? `Falta: $${faltaUsd.toFixed(2)}` : "✓ CUADRADA";
  document.getElementById("cobro-chip-falta").style.background = faltaUsd > 0.01 ? "var(--bad-bg)" : "var(--ok-bg)";
  document.getElementById("cobro-chip-falta").style.color = faltaUsd > 0.01 ? "var(--danger)" : "var(--felt)";

  document.getElementById("cobro-metodos").innerHTML = PAYMENT_METHODS.map(m =>
    `<button class="metodo-btn ${m.code === cobroMetodo ? 'active' : ''}" onclick="seleccionarMetodoCobro('${m.code}')">${m.label}</button>`
  ).join("");

  document.getElementById("ref-bcv").className = `btn btn-sm ${cobroCalcRef === 'BCV' ? 'btn-blue' : ''}`;
  const btnEur = document.getElementById("ref-eur");
  if (btnEur) {
    btnEur.className = `btn btn-sm ${cobroCalcRef === 'EUR' ? 'btn-blue' : ''}`;
    btnEur.disabled = !cobroEurActivo;
    btnEur.textContent = cobroEurActivo ? `EUR (${state.tasaEUR.toFixed(2)})` : "EUR (apagada)";
  }

  const btnToggleEur = document.getElementById("btn-toggle-eur-cobro");
  if (btnToggleEur) {
    btnToggleEur.className = `btn btn-sm ${cobroEurActivo ? 'btn-green' : ''}`;
    btnToggleEur.textContent = cobroEurActivo ? "🔓 Tasa EUR activada" : "🔒 Activar tasa EUR";
  }

  const boxOtra = document.getElementById("box-otra-tasa-cobro");
  const inpOtra = document.getElementById("inp-otra-tasa-cobro");
  if (boxOtra && inpOtra) {
    boxOtra.style.display = ord.esCredito ? "flex" : "none";
    if (document.activeElement !== inpOtra) inpOtra.value = cobroTasaOtra;
  }

  const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo);
  document.getElementById("cobro-ref-box").style.display = metObj.ref ? "block" : "none";

  const tasa = getTasaCalculoCobro(ord);
  const faltaConsumo = Math.max(0, +(consumoUsd - pagadoUsd).toFixed(2));
  const faltaPropina = Math.max(0, +(faltaUsd - faltaConsumo).toFixed(2));

  let sugerido = 0;
  if (metObj.cur === "BS") {
    if (cobroMetodo === "TARJETA_CREDITO_BS") {
      // 5% de comisión solo sobre el consumo, no sobre el servicio 10%
      sugerido = ((faltaConsumo * 1.05) + faltaPropina) * tasa;
    } else {
      sugerido = faltaUsd * tasa;
    }
  } else {
    sugerido = faltaUsd;
  }
  document.getElementById("cobro-sugerido").textContent = `Pedir: ${metObj.cur === 'BS' ? 'Bs ' : '$'}${sugerido.toFixed(2)}`;

  document.getElementById("cobro-pagos-lista").innerHTML = ord.payments.length ? ord.payments.map((p, idx) => `
    <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; padding:4px 0; border-bottom:1px solid var(--hairline);">
      <span>
        ${p.label}
        ${p.ref ? `<strong style="color:var(--gold-hi);">(Ref: ${p.ref})</strong>` : ''}
        ${p.tasaPropia ? `<span class="tag tag-blue" style="font-size:10px;">Tasa ${p.tasaPropia}</span>` : ''}
      </span>
      <div style="display:flex; align-items:center; gap:6px;">
        <strong>${p.cur === 'BS' ? 'Bs ' : '$'}${p.amount.toFixed(2)}</strong>
        <button class="btn btn-sm btn-red" title="Anular pago" onclick="anularPagoIndividual(${idx})">✕</button>
      </div>
    </div>`).join("") : `<span style="font-size:11px; color:var(--muted);">Sin pagos registrados</span>`;

  actualizarPreviewCobro();
}

function seleccionarMetodoCobro(code) {
  cobroMetodo = code;
  const metObj = PAYMENT_METHODS.find(m => m.code === code);
  if (metObj) cobroCapturaCur = metObj.cur;
  renderCobroModal();
}

function anularPagoIndividual(idx) {
  if (currentUser?.role !== "ADMIN") {
    const pin = prompt("PIN de Administrador para anular el pago:");
    if (!(state.users || DEFAULT_USERS).find(u => u.pin === pin && u.role === "ADMIN")) {
      return mostrarAviso("PIN de Administrador incorrecto", "Solo un Administrador puede anular pagos ya registrados.", "Verifica el PIN con el encargado e intenta de nuevo.", "err");
    }
  }
  const motivo = prompt("Motivo de anulación del pago:");
  if (!motivo || !motivo.trim()) return;
  const ord = state.orders.find(o => o.id === cobroOrderId);
  const eliminado = ord.payments.splice(idx, 1)[0];
  if (!Array.isArray(state.reaperturas)) state.reaperturas = [];
  state.reaperturas.unshift({
    orderId: ord.id, fecha: new Date().toLocaleString(), usuario: currentUser.nombre,
    motivo: `PAGO ANULADO (${eliminado.label} ${eliminado.amount}${eliminado.ref ? ' Ref:' + eliminado.ref : ''}): ${motivo.trim()}`,
    pagadoPrevio: 0
  });
  saveState();
  renderCobroModal();
  renderCarritoPOS();
}

function pagarElResto() {
  const ord = state.orders.find(o => o.id === cobroOrderId);
  const consumoUsd = calcOrderTotal(ord);
  const baseImpUsd = +(consumoUsd / 1.16).toFixed(2);
  const servicioUsd = cobroServicioPct ? +(baseImpUsd * (cobroServicioPct / 100)).toFixed(2) : 0;
  const totalConServ = +(consumoUsd + servicioUsd).toFixed(2);
  const pagadoUsd = calcOrderPaid(ord);
  const faltaUsd = Math.max(0, +(totalConServ - pagadoUsd).toFixed(2));
  const faltaConsumo = Math.max(0, +(consumoUsd - pagadoUsd).toFixed(2));
  const faltaPropina = Math.max(0, +(faltaUsd - faltaConsumo).toFixed(2));

  const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo);
  cobroCapturaCur = metObj.cur;
  const tasa = getTasaCalculoCobro(ord);

  let monto = 0;
  if (metObj.cur === "BS") {
    monto = cobroMetodo === "TARJETA_CREDITO_BS"
      ? ((faltaConsumo * 1.05) + faltaPropina) * tasa
      : faltaUsd * tasa;
  } else {
    monto = faltaUsd;
  }
  document.getElementById("cobro-monto").value = monto.toFixed(2);
  actualizarPreviewCobro();
}

function actualizarPreviewCobro() {
  const ord = state.orders.find(o => o.id === cobroOrderId);
  const val = parseFloat(document.getElementById("cobro-monto").value) || 0;
  const prev = document.getElementById("cobro-preview");
  const btnCap = document.getElementById("btn-toggle-captura-cur");
  if (btnCap) {
    btnCap.textContent = cobroCapturaCur === "USD" ? "Capturando en $ (⇄ Bs)" : "Capturando en Bs (⇄ $)";
  }
  if (val <= 0 || !ord) { prev.textContent = ""; return; }

  const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo);
  const tasa = getTasaCalculoCobro(ord);

  // Convertir si el cajero tecleó en moneda distinta a la del método
  let montoEnMonedaMetodo = val;
  let convTxt = "";
  if (cobroCapturaCur !== metObj.cur && tasa > 0) {
    if (cobroCapturaCur === "USD" && metObj.cur === "BS") {
      montoEnMonedaMetodo = +(val * tasa).toFixed(2);
      convTxt = `$${val.toFixed(2)} = Bs ${montoEnMonedaMetodo.toFixed(2)} (tasa ${tasa.toFixed(2)}) · `;
    } else if (cobroCapturaCur === "BS" && metObj.cur === "USD") {
      montoEnMonedaMetodo = +(val / tasa).toFixed(2);
      convTxt = `Bs ${val.toFixed(2)} = $${montoEnMonedaMetodo.toFixed(2)} (tasa ${tasa.toFixed(2)}) · `;
    }
  }

  const tasaValoracion = (cobroCalcRef === "OTRA" && parseFloat(cobroTasaOtra) > 0)
    ? parseFloat(cobroTasaOtra)
    : state.tasaBCV;

  if (cobroMetodo === "TARJETA_CREDITO_BS") {
    const faltaConsumo = Math.max(0, +(calcOrderTotal(ord) - calcOrderPaid(ord)).toFixed(2));
    const baseUsd = Math.min(faltaConsumo, (montoEnMonedaMetodo / tasaValoracion) / 1.05);
    const comBs = +(baseUsd * 0.05 * tasaValoracion).toFixed(2);
    const abonoUsd = +((montoEnMonedaMetodo - comBs) / tasaValoracion).toFixed(2);
    prev.textContent = `${convTxt}Comisión 5% (s/consumo): Bs ${comBs.toFixed(2)} · Abona $${abonoUsd.toFixed(2)}`;
  } else {
    const abonoUsd = metObj.cur === "BS" ? (montoEnMonedaMetodo / tasaValoracion) : montoEnMonedaMetodo;
    prev.textContent = `${convTxt}Abona $${abonoUsd.toFixed(2)} a la cuenta`;
  }
}

function registrarPagoModal() {
  const ord = state.orders.find(o => o.id === cobroOrderId);
  if (!ord) return;
  let val = parseFloat(document.getElementById("cobro-monto").value) || 0;
  if (val <= 0) {
    return mostrarAviso(
      "Monto de pago inválido o vacío",
      "El campo de monto está en 0.00 o contiene un valor no válido.",
      "Escribe el monto recibido (ej. 15.00) o pulsa el botón verde 'Pagar el resto' para autocompletarlo.",
      "warn"
    );
  }
  const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo);
  const tasaCalc = getTasaCalculoCobro(ord);
  if (cobroCapturaCur !== metObj.cur) {
    if (tasaCalc <= 0) {
      return mostrarAviso("Falta la tasa", "Carga la tasa para convertir el monto entre $ y Bs.", "", "warn");
    }
    val = cobroCapturaCur === "USD" ? +(val * tasaCalc).toFixed(2) : +(val / tasaCalc).toFixed(2);
  }

  const ref = document.getElementById("cobro-referencia").value.trim();
  if (metObj.ref && !ref) {
    return mostrarAviso(
      "Falta el número de referencia",
      `El método ${metObj.label} exige registrar un comprobante o referencia.`,
      "Ingresa los últimos dígitos de la referencia bancaria/Zelle o selecciona Efectivo si pagó en físico.",
      "warn"
    );
  }

  const tasaOtraNum = (ord.esCredito && cobroCalcRef === "OTRA" && parseFloat(cobroTasaOtra) > 0)
    ? parseFloat(cobroTasaOtra)
    : null;
  const tasaValoracion = tasaOtraNum || state.tasaBCV;

  let comisionUsd = 0;
  let comisionBs = 0;
  if (cobroMetodo === "TARJETA_CREDITO_BS") {
    const faltaConsumo = Math.max(0, +(calcOrderTotal(ord) - calcOrderPaid(ord)).toFixed(2));
    const baseUsd = Math.min(faltaConsumo, (val / tasaValoracion) / 1.05);
    comisionBs = +(baseUsd * 0.05 * tasaValoracion).toFixed(2);
    comisionUsd = +(comisionBs / tasaValoracion).toFixed(4);
  }

  ord.payments.push({
    code: metObj.code,
    label: metObj.label,
    cur: metObj.cur,
    amount: val,
    tasa: state.tasaBCV,
    tasaPropia: tasaOtraNum,
    ref,
    comisionUsd,
    comisionBs
  });

  saveState();
  document.getElementById("cobro-monto").value = "";
  document.getElementById("cobro-referencia").value = "";
  cobroCapturaCur = metObj.cur;
  renderCobroModal();
  renderCarritoPOS();
}

// ============================================================================
// CIERRE DE CUENTA Y EXPLICACIÓN DETALLADA DE SOBRANTES (v4_propinas_ui)
// ============================================================================
let sobrantePendienteContext = null;

function cerrarCuentaCobrada() {
  const ord = state.orders.find(o => o.id === cobroOrderId);
  if (!ord) return;
  const consumoUsd = calcOrderTotal(ord);
  const baseImpUsd = +(consumoUsd / 1.16).toFixed(2);
  const servicioObjetivoUsd = cobroServicioPct ? +(baseImpUsd * (cobroServicioPct / 100)).toFixed(2) : 0;
  const totalConServ = +(consumoUsd + servicioObjetivoUsd).toFixed(2);
  const pagadoUsd = calcOrderPaid(ord);

  if (pagadoUsd < totalConServ - 0.02) {
    const msgFalta = pagadoUsd >= consumoUsd - 0.01 && servicioObjetivoUsd > 0
      ? `El consumo está pagado, pero falta el Servicio 10% ($${(totalConServ - pagadoUsd).toFixed(2)}). ¿Cerrar sin cobrar el servicio completo?`
      : `Hay un faltante de $${(totalConServ - pagadoUsd).toFixed(2)} en la cuenta. ¿Cerrar igual?`;
    if (!confirm(msgFalta)) return;
  }

  // Separa automáticamente el 10% de servicio cobrado; solo pregunta por el excedente adicional
  const servicioCobradoReal = Math.min(Math.max(0, +(pagadoUsd - consumoUsd).toFixed(2)), servicioObjetivoUsd);
  const sobranteExtraUsd = +(pagadoUsd - (consumoUsd + servicioCobradoReal)).toFixed(2);

  if (sobranteExtraUsd >= 0.05) {
    sobrantePendienteContext = { ord, sobranteUsd: sobranteExtraUsd, servicioCobradoReal };
    abrirModalSobranteDetallado(ord, sobranteExtraUsd);
    return;
  }

  finalizarCierreOrden(ord, 0, "NINGUNO", servicioCobradoReal);
}

function abrirModalSobranteDetallado(ord, sobranteUsd) {
  const box = document.getElementById("modal-sobrante");
  const meserosOpts = (state.users || DEFAULT_USERS)
    .filter(u => u.role === "MESERO" || u.nombre === ord.mesero)
    .map(u => `<option value="${u.nombre}" ${u.nombre === ord.mesero ? 'selected' : ''}>${u.nombre}</option>`)
    .join("");

  const cont = box.querySelector(".modal-box") || box.firstElementChild;
  if (cont) {
    cont.innerHTML = `
      <h3 style="margin-bottom:6px;">💵 Sobrante de caja — confirmar cobro</h3>
      <p style="font-size:13px; color:var(--muted); margin-bottom:12px;">
        Hay un excedente de <strong>$${sobranteUsd.toFixed(2)}</strong> (Bs ${(sobranteUsd * state.tasaBCV).toFixed(2)}) por encima del total.<br>
        ¿A qué se debe este sobrante?
      </p>
      <div class="field-grp" style="margin-bottom:8px;">
        <label>Motivo del sobrante</label>
        <select id="sob-motivo-sel" onchange="actualizarFormSobrante()">
          <option value="">— Elige el motivo —</option>
          <option value="VUELTO">Vuelto entregado al cliente</option>
          <option value="PROPINA">Propina individual para mesero</option>
          <option value="DIFERENCIAL">Diferencial cambiario (tasa EUR / otra)</option>
          <option value="REDONDEO">Redondeo</option>
          <option value="OTRO">Otro</option>
          <option value="SIN_EXPLICAR">Dejar sin explicar (diferencia de caja)</option>
        </select>
      </div>
      <div id="sob-mesero-grp" class="field-grp" style="display:none; margin-bottom:8px;">
        <label>Mesero que recibe la propina</label>
        <select id="sob-mesero-sel">${meserosOpts}</select>
      </div>
      <div id="sob-monto-grp" style="display:none; grid-template-columns:1fr 110px; gap:8px; margin-bottom:10px;">
        <div class="field-grp">
          <label>Monto del sobrante</label>
          <input type="number" id="sob-monto-inp" step="0.01" value="${sobranteUsd.toFixed(2)}">
        </div>
        <div class="field-grp">
          <label>Moneda</label>
          <select id="sob-moneda-sel" onchange="cambiarMonedaSobrante(${sobranteUsd})">
            <option value="USD">$ USD</option>
            <option value="BS">Bs (BCV)</option>
          </select>
        </div>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:12px;">
        <button class="btn" onclick="closeModal('modal-sobrante')">Cancelar</button>
        <button class="btn btn-green" onclick="confirmarSobranteDetallado()">✅ Confirmar y cerrar</button>
      </div>
    `;
  }
  openModal("modal-sobrante");
}

function actualizarFormSobrante() {
  const mot = document.getElementById("sob-motivo-sel")?.value || "";
  const mGrp = document.getElementById("sob-mesero-grp");
  const amtGrp = document.getElementById("sob-monto-grp");
  if (mGrp) mGrp.style.display = mot === "PROPINA" ? "flex" : "none";
  if (amtGrp) amtGrp.style.display = (mot && mot !== "SIN_EXPLICAR") ? "grid" : "none";
}

function cambiarMonedaSobrante(sobranteUsd) {
  const mon = document.getElementById("sob-moneda-sel")?.value || "USD";
  const inp = document.getElementById("sob-monto-inp");
  if (!inp) return;
  inp.value = mon === "BS" ? (sobranteUsd * state.tasaBCV).toFixed(2) : sobranteUsd.toFixed(2);
}

function confirmarSobranteDetallado() {
  if (!sobrantePendienteContext) return;
  const { ord, sobranteUsd, servicioCobradoReal } = sobrantePendienteContext;
  const mot = document.getElementById("sob-motivo-sel")?.value;
  if (!mot) {
    return mostrarAviso("Elige un motivo", "Debes seleccionar a qué se debe el sobrante antes de cerrar.", "", "warn");
  }

  let montoUsd = sobranteUsd;
  let montoOrig = sobranteUsd;
  let moneda = "USD";
  let mesero = ord.mesero || "Sin asignar";

  if (mot !== "SIN_EXPLICAR") {
    moneda = document.getElementById("sob-moneda-sel")?.value || "USD";
    montoOrig = parseFloat(document.getElementById("sob-monto-inp")?.value) || 0;
    if (montoOrig <= 0) {
      return mostrarAviso("Monto inválido", "El monto del sobrante debe ser mayor a 0.", "", "warn");
    }
    montoUsd = moneda === "BS" ? +(montoOrig / (state.tasaBCV || 1)).toFixed(2) : montoOrig;
    if (montoUsd > sobranteUsd + 0.02) {
      return mostrarAviso("Monto excedido", `El monto no puede superar el sobrante de $${sobranteUsd.toFixed(2)}.`, "", "warn");
    }
    if (mot === "PROPINA") {
      mesero = document.getElementById("sob-mesero-sel")?.value || mesero;
      if (!Array.isArray(state.propinasInd)) state.propinasInd = [];
      state.propinasInd.unshift({
        id: Date.now(),
        fecha: state.fecha,
        orderId: ord.id,
        mesero,
        motivo: "PROPINA",
        moneda,
        montoOrig,
        montoUsd,
        montoBs: +(montoUsd * state.tasaBCV).toFixed(2),
        tasa: state.tasaBCV,
        pagada: false
      });
    } else {
      if (!Array.isArray(state.sobrantesExplicados)) state.sobrantesExplicados = [];
      state.sobrantesExplicados.unshift({
        id: Date.now(),
        fecha: state.fecha,
        orderId: ord.id,
        motivo: mot,
        moneda,
        montoOrig,
        montoUsd,
        tasa: state.tasaBCV
      });
    }
  }

  sobrantePendienteContext = null;
  closeModal("modal-sobrante");
  finalizarCierreOrden(ord, montoUsd, mot, servicioCobradoReal);
}

// ============================================================================
// TICKET OPCIÓN E (AGRUPADO POR CATEGORÍA + COMISIÓN TDC)
// ============================================================================
function construirTextoTicketOpcionE({
  items = [],
  mesa = "Barra",
  cliente = "",
  mesero = "",
  orderId = null,
  fecha = null,
  sinServicio10 = false,
  servicioCobradoUsd = null,
  payments = [],
  pagadoUsd = 0,
  tasaBcv = null,
  tasaEur = null,
  esPrecuenta = false,
  moneda = "AMBOS"
}) {
  const tasa = tasaBcv || state.tasaBCV || 1;
  const mon = (moneda || "AMBOS").toUpperCase();
  const enBs = mon === "BS";
  const L = 32;

  const fmtVal = (usd) => enBs ? `Bs ${(usd * tasa).toFixed(2)}` : `$${usd.toFixed(2)}`;
  const dosCol = (izq, der) => {
    const sp = Math.max(1, L - izq.length - der.length);
    return izq.slice(0, Math.max(1, L - der.length - 1)) + " ".repeat(sp) + der;
  };

  const lines = [
    "          COUNTRY POOL",
    esPrecuenta ? "           PRE-CUENTA" : "       COMPROBANTE DE PAGO",
    ...(esPrecuenta ? ["         (NO ES FACTURA)"] : []),
    "-".repeat(L),
    ...(orderId ? [`Cuenta #${orderId} · ${mesa || 'Barra'}`] : [`Mesa: ${mesa || 'Barra'}`]),
    ...(cliente ? [`Cliente: ${cliente}`] : []),
    `Fecha: ${fecha || state.fecha}${mesero ? ' · ' + mesero : ''}`,
    "-".repeat(L)
  ];

  // Agrupar ítems por categoría
  const grupos = {};
  let consumoTotal = 0;
  let tiempoBillarTotal = 0;

  items.forEach(it => {
    const p = state.products.find(x => x.id === it.pid);
    const esTiempo = it.pid === 999 || String(it.name || "").startsWith("Control de tiempo - ");
    const cat = esTiempo ? "BILLAR" : (p?.category || "OTROS");
    const nombreLimpio = esTiempo ? String(it.name).replace("Control de tiempo - ", "Tiempo ") : it.name;
    const sub = it.qty * it.price;
    consumoTotal += sub;
    if (esTiempo) tiempoBillarTotal += sub;
    if (!grupos[cat]) grupos[cat] = [];
    grupos[cat].push({ qty: it.qty, name: nombreLimpio, sub });
  });

  Object.entries(grupos).forEach(([cat, lista]) => {
    lines.push(cat.slice(0, L));
    lista.forEach(x => {
      const m = fmtVal(x.sub);
      const anchoN = Math.max(6, L - `${x.qty}x `.length - 1 - m.length);
      lines.push(`${x.qty}x ${x.name.slice(0, anchoN).padEnd(anchoN)} ${m}`);
    });
    if (lista.length > 1) {
      const subCat = lista.reduce((a, x) => a + x.sub, 0);
      lines.push(dosCol(`  Subtotal ${cat.toLowerCase()}`, fmtVal(subCat)));
    }
  });

  lines.push("-".repeat(L));
  if (tiempoBillarTotal > 0.004) {
    lines.push(dosCol("Consumo", fmtVal(consumoTotal - tiempoBillarTotal)));
    lines.push(dosCol("Tiempo billar", fmtVal(tiempoBillarTotal)));
  } else {
    lines.push(dosCol("CONSUMO BASE", fmtVal(consumoTotal)));
  }

  const baseImp = +(consumoTotal / 1.16).toFixed(2);
  const iva16 = +(consumoTotal - baseImp).toFixed(2);
  lines.push(dosCol("Base imponible", fmtVal(baseImp)));
  lines.push(dosCol("IVA 16%", fmtVal(iva16)));

  const serv = servicioCobradoUsd !== null
    ? Number(servicioCobradoUsd)
    : (sinServicio10 ? 0 : +(baseImp * 0.10).toFixed(2));

  if (serv > 0.004) {
    lines.push(dosCol("SERVICIO (10%)", fmtVal(serv)));
  } else if (sinServicio10) {
    lines.push(dosCol("SERVICIO (10%)", "Exento ($0)"));
  }

  const totalFinal = +(consumoTotal + serv).toFixed(2);
  const etiqTot = esPrecuenta ? "TOTAL A LA FECHA" : (enBs ? "TOTAL PAGADO" : "TOTAL PAGADO USD");

  if (mon === "USD") {
    lines.push(dosCol(etiqTot, `$${totalFinal.toFixed(2)}`));
  } else if (mon === "BS") {
    lines.push(dosCol(etiqTot, `Bs ${(totalFinal * tasa).toFixed(2)}`));
  } else {
    lines.push(dosCol(etiqTot, `$${totalFinal.toFixed(2)}`));
    lines.push(dosCol("EQUIV. BS (BCV)", `Bs ${(totalFinal * tasa).toFixed(2)}`));
    if (tasaEur && tasaEur > 0) {
      lines.push(dosCol("EQUIV. BS (EUR)", `Bs ${(totalFinal * tasaEur).toFixed(2)}`));
    }
  }

  lines.push("-".repeat(L));

  if (payments && payments.length) {
    payments.forEach(p => {
      const mTxt = p.cur === "BS" ? `Bs ${p.amount.toFixed(2)}` : `$${p.amount.toFixed(2)}`;
      lines.push(dosCol(p.label.slice(0, 18), mTxt));
      if (p.ref) lines.push(`  Ref: ${p.ref}`);
      if (p.comisionBs > 0.004 || p.comisionUsd > 0.004) {
        const comBs = p.comisionBs || (p.comisionUsd * (p.tasaPropia || p.tasa || tasa));
        lines.push(dosCol("  incluye comisión 5%", `Bs ${comBs.toFixed(2)}`));
      }
    });
    lines.push("-".repeat(L));
  }

  const resta = Math.max(0, +(totalFinal - pagadoUsd).toFixed(2));
  if (resta > 0.005 && (pagadoUsd > 0.005 || esPrecuenta)) {
    if (pagadoUsd > 0.005) lines.push(dosCol("ABONADO", `-${fmtVal(pagadoUsd)}`));
    lines.push(dosCol("POR PAGAR", fmtVal(resta)));
    lines.push("-".repeat(L));
  }

  lines.push(esPrecuenta ? "Detalle de consumo actual." : "    ¡Gracias por su visita!");
  return lines.join("\n");
}

function generarTextoTicketVenta(ord) {
  return construirTextoTicketOpcionE({
    items: ord.items || [],
    mesa: ord.mesa,
    cliente: ord.cliente,
    mesero: ord.mesero,
    orderId: ord.id,
    fecha: ord.fecha,
    sinServicio10: Boolean(ord.sinServicio10 || ord.servicioPct === 0),
    servicioCobradoUsd: ord.servicioCobradoUsd !== undefined ? ord.servicioCobradoUsd : 0,
    payments: ord.payments || [],
    pagadoUsd: calcOrderPaid(ord),
    tasaBcv: ord.servicioTasa || state.tasaBCV,
    tasaEur: null,
    esPrecuenta: false,
    moneda: "AMBOS"
  });
}

function reimprimirTicketCuenta(oid) {
  const ord = state.orders.find(o => o.id === oid);
  if (!ord) return;
  mostrarTicketEnModal(generarTextoTicketVenta(ord), false);
}

function finalizarCierreOrden(ord, sobranteUsd, motivoSobrante, servicioCobradoReal = null) {
  const consumoUsd = calcOrderTotal(ord);
  const baseImpUsd = +(consumoUsd / 1.16).toFixed(2);
  const servFinal = servicioCobradoReal !== null
    ? servicioCobradoReal
    : (cobroServicioPct ? +(baseImpUsd * (cobroServicioPct / 100)).toFixed(2) : 0);

  ord.status = "PAGADA";
  ord.closedAt = new Date().toISOString();
  ord.servicioCobradoUsd = servFinal;
  ord.servicioTasa = state.tasaBCV;
  ord.servicioPagado = false;
  if (state.billar[ord.mesa]) delete state.billar[ord.mesa];
  saveState();
  closeModal("modal-cobro");

  mostrarTicketEnModal(generarTextoTicketVenta(ord), false);

  if (currentOrderId === ord.id) nuevaCuentaPOS();
  if (document.getElementById("view-inicio").classList.contains("active")) renderInicio();
  if (document.getElementById("view-cobrar").classList.contains("active")) renderPorCobrar();
}

// ============================================================================
// FACTURACIÓN FISCAL (IVA incluido) & PRE-CUENTA MULTIMONEDA
// ============================================================================
function abrirModalFactura() {
  if (!draftItems.length) {
    return mostrarAviso("Comanda vacía", "No hay productos cargados para emitir una factura.", "Agrega los productos del cliente antes de pulsar 'Facturar'.", "warn");
  }
  if (!Array.isArray(state.facturas)) state.facturas = [];
  if (!state.clientesFiscales || typeof state.clientesFiscales !== "object") state.clientesFiscales = {};

  if (currentOrderId) {
    const yaEmitida = state.facturas.find(f => f.orderId === currentOrderId);
    if (yaEmitida) {
      mostrarTicketEnModal(yaEmitida.texto, false);
      return;
    }
  }

  document.getElementById("fac-nombre").value = document.getElementById("pos-cliente").value.trim();
  document.getElementById("fac-rif").value = "";
  document.getElementById("fac-domicilio").value = "";
  document.getElementById("fac-telefono").value = "";
  document.getElementById("fac-agente").checked = false;
  recalcularFacturaModal();
  openModal("modal-factura");
}

function buscarClienteFiscal() {
  const rif = document.getElementById("fac-rif").value.trim().toUpperCase();
  const c = (state.clientesFiscales || {})[rif];
  if (c) {
    document.getElementById("fac-nombre").value = c.nombre;
    document.getElementById("fac-domicilio").value = c.domicilio || "";
    document.getElementById("fac-telefono").value = c.telefono || "";
    document.getElementById("fac-agente").checked = !!c.agente;
    recalcularFacturaModal();
  }
}

function consumidorFinalFactura() {
  document.getElementById("fac-rif").value = "";
  document.getElementById("fac-nombre").value = "CONSUMIDOR FINAL";
  recalcularFacturaModal();
}

function recalcularFacturaModal() {
  const total = +draftItems.reduce((a, i) => a + i.qty * i.price, 0).toFixed(2);
  const base = +(total / 1.16).toFixed(2);
  const iva = +(total - base).toFixed(2);
  const ret = document.getElementById("fac-agente").checked ? +(iva * 0.75).toFixed(2) : 0;
  document.getElementById("fac-resumen").textContent =
    `Base Imponible: $${base.toFixed(2)}\nIVA 16% (incluido): $${iva.toFixed(2)}\nTOTAL FACTURA: $${total.toFixed(2)} (Bs ${(total * state.tasaBCV).toFixed(2)})\n` +
    (ret > 0 ? `Retención IVA 75%: -$${ret.toFixed(2)}` : "");
}

function emitirFacturaConfirmar() {
  const nombre = document.getElementById("fac-nombre").value.trim();
  const rif = document.getElementById("fac-rif").value.trim().toUpperCase();
  const domicilio = document.getElementById("fac-domicilio").value.trim();
  const telefono = document.getElementById("fac-telefono").value.trim();
  const agente = document.getElementById("fac-agente").checked;

  if (!nombre) {
    return mostrarAviso("Falta Razón Social", "El nombre o razón social del cliente es obligatorio para emitir factura.", "Escribe el nombre del cliente o pulsa 'Consumidor Final'.", "warn");
  }

  if (!guardarCuentaPOS(false, true, true)) return;

  const total = +draftItems.reduce((a, i) => a + i.qty * i.price, 0).toFixed(2);
  const base = +(total / 1.16).toFixed(2);
  const iva = +(total - base).toFixed(2);
  const ret = agente ? +(iva * 0.75).toFixed(2) : 0;

  if (rif) {
    state.clientesFiscales[rif] = { rif, nombre, domicilio, telefono, agente };
  }

  const num = state.facturas.length + 1;
  const numStr = String(num).padStart(8, "0");
  const txt = [
    "     COUNTRY POOL SPORT BAR",
    `       FACTURA N° ${numStr}`,
    "--------------------------------",
    `Fecha: ${state.fecha} · Cuenta #${currentOrderId}`,
    `Razón Social: ${nombre}`,
    `RIF / C.I.:   ${rif || 'N/A'}`,
    ...(domicilio ? [`Dirección:    ${domicilio}`] : []),
    ...(telefono ? [`Teléfono:     ${telefono}`] : []),
    "--------------------------------",
    ...draftItems.map(i => `${i.qty}x ${i.name.slice(0, 18).padEnd(18)} $${(i.qty * i.price).toFixed(2)}`),
    "--------------------------------",
    `BASE IMPONIBLE:       $${base.toFixed(2)}`,
    `IVA (16%):            $${iva.toFixed(2)}`,
    ...(ret > 0 ? [`RETENCIÓN IVA 75%:   -$${ret.toFixed(2)}`] : []),
    `TOTAL FACTURA USD:    $${total.toFixed(2)}`,
    `TOTAL FACTURA BS: Bs ${(total * state.tasaBCV).toFixed(2)}`,
    `Tasa BCV: ${state.tasaBCV.toFixed(2)} Bs/$`,
    "--------------------------------",
    "    ¡Gracias por su compra!"
  ].join("\n");

  state.facturas.push({
    numero: num, numeroStr: numStr, fecha: state.fecha, orderId: currentOrderId,
    rif, nombre, domicilio, telefono, agente, base, iva, retencion: ret, total, texto: txt
  });
  saveState();
  closeModal("modal-factura");
  mostrarTicketEnModal(txt, false);
  nuevaCuentaPOS();
}

function construirTextoPrecuenta(moneda = "AMBOS") {
  const ord = currentOrderId ? state.orders.find(o => o.id === currentOrderId) : null;
  return construirTextoTicketOpcionE({
    items: draftItems,
    mesa: document.getElementById("pos-mesa").value || "Barra",
    cliente: document.getElementById("pos-cliente").value || "General",
    mesero: document.getElementById("pos-mesero").value,
    orderId: currentOrderId,
    sinServicio10: Boolean(ord?.sinServicio10 || ord?.servicioPct === 0),
    payments: ord?.payments || [],
    pagadoUsd: ord ? calcOrderPaid(ord) : 0,
    tasaBcv: state.tasaBCV,
    tasaEur: null,
    esPrecuenta: true,
    moneda
  });
}

function mostrarTicketEnModal(texto, conSelectorMoneda = false) {
  const preEl = document.getElementById("ticket-contenido");
  let bar = document.getElementById("ticket-moneda-bar");
  if (!bar && preEl && preEl.parentElement) {
    bar = document.createElement("div");
    bar.id = "ticket-moneda-bar";
    bar.style.cssText = "display:none; gap:6px; margin-bottom:8px; justify-content:center; align-items:center;";
    bar.innerHTML = `
      <span style="font-size:11px; font-weight:700; color:var(--muted);">Mostrar en:</span>
      <button type="button" class="btn btn-sm" data-mon="USD" onclick="cambiarMonedaPrecuenta('USD')">$ USD</button>
      <button type="button" class="btn btn-sm" data-mon="BS" onclick="cambiarMonedaPrecuenta('BS')">Bs (BCV)</button>
      <button type="button" class="btn btn-sm" data-mon="AMBOS" onclick="cambiarMonedaPrecuenta('AMBOS')">$ y Bs</button>
    `;
    preEl.parentElement.insertBefore(bar, preEl);
  }
  if (bar) {
    bar.style.display = conSelectorMoneda ? "flex" : "none";
    const actual = localStorage.getItem("cp_precuenta_moneda") || "AMBOS";
    bar.querySelectorAll("button").forEach(b => {
      b.className = `btn btn-sm ${b.dataset.mon === actual ? 'btn-gold' : ''}`;
    });
  }
  preEl.textContent = texto;
  openModal("modal-ticket");
}

function cambiarMonedaPrecuenta(moneda) {
  localStorage.setItem("cp_precuenta_moneda", moneda);
  mostrarTicketEnModal(construirTextoPrecuenta(moneda), true);
}

function imprimirPrecuenta() {
  const consumo = draftItems.reduce((a, it) => a + it.qty * it.price, 0);
  if (!consumo) return mostrarAviso("Comanda vacía", "No hay consumo cargado para imprimir una pre-cuenta.", "Agrega productos o tiempos de billar primero.", "warn");
  const moneda = localStorage.getItem("cp_precuenta_moneda") || "AMBOS";
  mostrarTicketEnModal(construirTextoPrecuenta(moneda), true);
}

// ============================================================================
// PROMOCIONES DINÁMICAS + CREADOR / EDITOR
// ============================================================================
let promoSeleccionada = null;

function renderPromos() {
  const lista = (state.promos || PROMOS_DEF).filter(p => p.activa !== false || currentUser?.role === "ADMIN");
  document.getElementById("grid-promos").innerHTML = lista.map(pr => {
    const inactiva = pr.activa === false;
    return `
      <div class="kpi-card" style="text-align:center; opacity:${inactiva ? '0.55' : '1'}; position:relative;">
        ${currentUser?.role === "ADMIN" ? `
          <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
            <button class="btn btn-sm" onclick="abrirEditorPromo(${pr.id})">✏️ Editar</button>
            <button class="btn btn-sm ${inactiva ? 'btn-green' : 'btn-red'}" onclick="toggleActivaPromo(${pr.id})">${inactiva ? 'Activar' : 'Ocultar'}</button>
          </div>` : ''}
        <h3 style="color:var(--gold-hi);">${pr.nombre}</h3>
        <p style="font-size:12px; margin:8px 0;">${pr.desc}</p>
        <div style="font-size:24px; font-weight:900; color:var(--felt-hi); margin:6px 0;">$${Number(pr.precio || 15).toFixed(2)}</div>
        <button class="btn btn-gold" style="width:100%;" ${inactiva ? 'disabled' : ''} onclick="abrirModalPromo(${pr.id})">Aplicar a una mesa...</button>
      </div>`;
  }).join("");
}

function abrirEditorPromo(promoId = null) {
  const selProd = document.getElementById("edit-promo-prod");
  selProd.innerHTML = `<option value="0">-- Ningún producto físico --</option>` +
    state.products.filter(p => p.category !== "COCINA").map(p => `<option value="${p.id}">${p.category} · ${p.name}</option>`).join("");

  if (promoId) {
    const pr = (state.promos || []).find(x => x.id === promoId);
    document.getElementById("editor-promo-titulo").textContent = `✏️ Editar ${pr.nombre}`;
    document.getElementById("edit-promo-id").value = pr.id;
    document.getElementById("edit-promo-nombre").value = pr.nombre;
    document.getElementById("edit-promo-desc").value = pr.desc;
    document.getElementById("edit-promo-precio").value = pr.precio || 15;
    document.getElementById("edit-promo-minutos").value = pr.minutos || 60;
    selProd.value = pr.prodId || 0;
    document.getElementById("edit-promo-cant").value = pr.cant || 1;
    document.getElementById("edit-promo-elegir-cerv").checked = Boolean(pr.elegirCerveza);
  } else {
    const sigNum = (state.promos || []).length + 1;
    document.getElementById("editor-promo-titulo").textContent = "➕ Crear Nueva Promoción";
    document.getElementById("edit-promo-id").value = "";
    document.getElementById("edit-promo-nombre").value = `PROMO ${sigNum}`;
    document.getElementById("edit-promo-desc").value = "";
    document.getElementById("edit-promo-precio").value = 15.0;
    document.getElementById("edit-promo-minutos").value = 60;
    selProd.value = 0;
    document.getElementById("edit-promo-cant").value = 1;
    document.getElementById("edit-promo-elegir-cerv").checked = false;
  }
  openModal("modal-crear-promo");
}

function guardarPromoEditor() {
  const nombre = document.getElementById("edit-promo-nombre").value.trim().toUpperCase();
  const desc = document.getElementById("edit-promo-desc").value.trim();
  const precio = parseFloat(document.getElementById("edit-promo-precio").value) || 0;
  const minutos = parseInt(document.getElementById("edit-promo-minutos").value) || 0;
  const prodId = parseInt(document.getElementById("edit-promo-prod").value) || 0;
  const cant = parseFloat(document.getElementById("edit-promo-cant").value) || 0;
  const elegirCerveza = document.getElementById("edit-promo-elegir-cerv").checked;

  if (!nombre || precio <= 0) {
    return mostrarAviso("Datos incompletos en la promoción", "El nombre y el precio ($) de la promoción son obligatorios.", "Escribe un título (ej. PROMO 6) y un precio mayor a $0.00.", "warn");
  }

  const editId = parseInt(document.getElementById("edit-promo-id").value);
  if (editId) {
    const pr = state.promos.find(x => x.id === editId);
    if (pr) Object.assign(pr, { nombre, desc, precio, minutos, prodId, cant, elegirCerveza });
  } else {
    const newId = state.promos.length ? Math.max(...state.promos.map(x => x.id)) + 1 : 1;
    state.promos.push({ id: newId, num: newId, nombre, desc: desc || `${nombre} + ${minutos} min Pool`, precio, minutos, prodId, cant, elegirCerveza, activa: true });
  }
  saveState();
  closeModal("modal-crear-promo");
  renderPromos();
}

function toggleActivaPromo(id) {
  const pr = state.promos.find(x => x.id === id);
  if (!pr) return;
  pr.activa = pr.activa === false ? true : false;
  saveState();
  renderPromos();
}

function abrirModalPromo(id) {
  promoSeleccionada = (state.promos || PROMOS_DEF).find(x => x.id === id);
  if (!promoSeleccionada) return;
  document.getElementById("promo-modal-titulo").textContent = `🎉 ${promoSeleccionada.nombre}`;
  document.getElementById("promo-modal-desc").textContent = promoSeleccionada.desc;
  document.getElementById("promo-cerveza-box").style.display = promoSeleccionada.elegirCerveza ? "flex" : "none";
  document.getElementById("btn-confirmar-promo").textContent = `✅ Aplicar ($${Number(promoSeleccionada.precio || 15).toFixed(2)})`;
  openModal("modal-promo");
}

function confirmarAplicarPromo() {
  const m = document.getElementById("promo-mesa-sel").value;
  const prodId = promoSeleccionada.elegirCerveza ? parseInt(document.getElementById("promo-cerveza-sel").value) : promoSeleccionada.prodId;
  const mins = promoSeleccionada.minutos || 60;
  const precio = Number(promoSeleccionada.precio || 15);

  if (mins > 0) {
    const infoActual = getBillarInfo(m);
    if (infoActual.estado === "Disponible") {
      state.billar[m] = { estado: "En Juego", modo: "bloque", minutos: mins, selMin: mins, acumuladoSeg: 0, inicio: Date.now(), promoCubiertos: mins };
    } else {
      state.billar[m].minutos += mins;
      state.billar[m].promoCubiertos = (state.billar[m].promoCubiertos || 0) + mins;
    }
  }
  closeModal("modal-promo");
  abrirMesaEnPOS(m);
  draftItems.push({ pid: 800 + promoSeleccionada.id, name: `${promoSeleccionada.nombre}${mins ? ` (${mins}m Pool)` : ''}`, qty: 1, price: precio });
  if (prodId && promoSeleccionada.cant > 0) {
    descontarInventario([{ pid: prodId, qty: promoSeleccionada.cant }], -1, "PROMO");
  }
  guardarCuentaPOS(false, true, true);
  mostrarAviso("Promoción aplicada", `${promoSeleccionada.nombre} cargada en ${m} por $${precio.toFixed(2)}.`, "El tiempo de mesa e inventario ya fueron actualizados.", "ok");
}

// ============================================================================
// CUENTAS POR COBRAR + PAGO GLOBAL CON MÉTODO, TASA EDITABLE Y REFERENCIA
// ============================================================================
function renderPorCobrar() {
  const creditos = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito);
  const totalUsd = creditos.reduce((a, o) => a + (calcOrderTotal(o) - calcOrderPaid(o)), 0);
  document.getElementById("cxc-totales").textContent = `Pendiente: $${totalUsd.toFixed(2)} (Bs ${(totalUsd * state.tasaBCV).toFixed(2)})`;

  document.getElementById("cupos-grid").innerHTML = state.cupos.map(c => {
    const ev = evaluarCupoResponsable(c.nombre, 0);
    const pct = Math.min(100, (ev.consumido / c.cupo) * 100);
    const color = pct >= 100 ? "var(--danger)" : (pct >= 80 ? "var(--warn)" : "var(--felt-hi)");
    return `<div class="kpi-card" style="border-left-color:${color};"><div style="display:flex; justify-content:space-between;"><span class="kpi-title">CUPO AUTORIZADO · ${c.nombre}</span>${currentUser.role === "ADMIN" ? `<button class="btn btn-sm" onclick="cambiarCupoModal('${c.clave}')">✏️</button>` : ""}</div><div class="kpi-val" style="color:${color};">$${Math.max(0, ev.disponible).toFixed(2)}</div><div class="kpi-sub">Autorizado en calle: $${ev.consumido.toFixed(2)} / $${c.cupo.toFixed(2)}</div><div class="bar-track" style="margin-top:6px;"><div class="bar-fill" style="width:${pct}%; background:${color};"></div></div></div>`;
  }).join("");

  if (!creditos.length) {
    document.getElementById("cxc-lista").innerHTML = `<div class="card"><p style="color:var(--muted);">No hay cuentas a crédito pendientes.</p></div>`;
    return;
  }

  const grupos = {};
  creditos.forEach(o => {
    const nombreDeudor = (o.cliente || o.responsable || "SIN NOMBRE").trim().toUpperCase();
    if (!grupos[nombreDeudor]) grupos[nombreDeudor] = { cliente: nombreDeudor, cuentas: [], totalSaldo: 0 };
    const saldo = Math.max(0, calcOrderTotal(o) - calcOrderPaid(o));
    grupos[nombreDeudor].cuentas.push({ ord: o, saldo });
    grupos[nombreDeudor].totalSaldo += saldo;
  });

  const listaClientes = Object.values(grupos).sort((a, b) => b.totalSaldo - a.totalSaldo);

  document.getElementById("cxc-lista").innerHTML = listaClientes.map((g, idx) => {
    const responsablesUnicos = [...new Set(g.cuentas.map(x => x.ord.responsable).filter(Boolean))].join(", ") || "—";
    const safeKey = encodeURIComponent(g.cliente);
    return `
      <div class="card" style="margin-bottom:10px; border-left:4px solid var(--danger);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; align-items:center; gap:10px;">
            <input type="checkbox" class="cxc-cli-chk" value="${safeKey}">
            <div>
              <div style="font-size:15px; font-weight:900;">👤 ${g.cliente} <span class="tag tag-warn">${g.cuentas.length} cuenta(s)</span></div>
              <div style="font-size:11px; color:var(--muted);">Crédito(s) autorizado(s) por: <strong>${responsablesUnicos}</strong></div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <div style="text-align:right;">
              <div style="font-size:18px; font-weight:900; color:var(--danger);">$${g.totalSaldo.toFixed(2)}</div>
              <div style="font-size:11px; color:var(--muted);">Bs ${(g.totalSaldo * state.tasaBCV).toFixed(2)}</div>
            </div>
            <button class="btn btn-sm btn-gold" onclick="abonarClienteGlobal('${safeKey}')">💳 Abonar Total Cliente</button>
            <button class="btn btn-sm" onclick="copiarWhatsAppCliente('${safeKey}')" title="Copiar estado de cuenta consolidado">📲</button>
            <button class="btn btn-sm" onclick="const el=document.getElementById('cxc-det-${idx}'); el.style.display=el.style.display==='none'?'block':'none';">▾ Detalle</button>
          </div>
        </div>
        <div id="cxc-det-${idx}" style="margin-top:10px; border-top:1px solid var(--hairline); padding-top:8px;">
          <table>
            <thead><tr><th>Cuenta</th><th>Fecha</th><th>Mesa</th><th>Autorizó (Responsable)</th><th class="text-right">Saldo $</th><th class="text-right">Saldo Bs</th><th>Acción</th></tr></thead>
            <tbody>
              ${g.cuentas.map(({ ord, saldo }) => `
                <tr>
                  <td><strong>#${ord.id}</strong></td>
                  <td>${ord.fecha}</td>
                  <td>${ord.mesa || 'Barra'}</td>
                  <td><strong>${ord.responsable || '—'}</strong></td>
                  <td class="text-right" style="color:var(--danger); font-weight:800;">$${saldo.toFixed(2)}</td>
                  <td class="text-right">Bs ${(saldo * state.tasaBCV).toFixed(2)}</td>
                  <td><button class="btn btn-sm" onclick="abrirCobroModal(${ord.id})">💳 Abonar esta</button></td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }).join("");
}

function abonarClienteGlobal(encodedCliente) {
  const clienteNorm = decodeURIComponent(encodedCliente);
  const cuentas = state.orders.filter(o =>
    o.status === "ABIERTA" && o.esCredito &&
    (o.cliente || o.responsable || "SIN NOMBRE").trim().toUpperCase() === clienteNorm
  );
  if (!cuentas.length) return;
  const deudaTotal = cuentas.reduce((a, o) => a + Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)), 0);
  const abonoStr = prompt(`Deuda consolidada de ${clienteNorm}: $${deudaTotal.toFixed(2)} (Bs ${(deudaTotal * state.tasaBCV).toFixed(2)}).\n\n¿Cuánto desea abonar en USD ($)? (Se aplicará de la cuenta más antigua a la más reciente):`, deudaTotal.toFixed(2));
  if (abonoStr === null) return;
  let restante = parseFloat(abonoStr);
  if (isNaN(restante) || restante <= 0 || restante > deudaTotal + 0.01) {
    return mostrarAviso("Monto de abono inválido", `El monto ingresado debe estar entre $0.01 y $${deudaTotal.toFixed(2)}.`, "Vuelve a pulsar 'Abonar Total Cliente' e ingresa un monto válido.", "warn");
  }
  const ordenadas = [...cuentas].sort((a, b) => a.id - b.id);
  ordenadas.forEach(o => {
    if (restante <= 0.001) return;
    const saldo = Math.max(0, calcOrderTotal(o) - calcOrderPaid(o));
    const aplicar = Math.min(saldo, restante);
    if (aplicar > 0) {
      o.payments.push({ code: "EFECTIVO_USD", label: "💵 Abono Cliente ($)", cur: "USD", amount: +aplicar.toFixed(2), tasa: state.tasaBCV, ref: "ABONO CONSOLIDADO" });
      restante = +(restante - aplicar).toFixed(2);
      if (calcOrderTotal(o) - calcOrderPaid(o) <= 0.01) {
        o.status = "PAGADA";
        o.closedAt = new Date().toISOString();
      }
    }
  });
  saveState();
  renderPorCobrar();
  mostrarAviso("Abono registrado", `Se abonaron $${parseFloat(abonoStr).toFixed(2)} a las cuentas de ${clienteNorm}.`, "", "ok");
}

function cobrarSeleccionadasGlobal() {
  const clientesMarcados = [...document.querySelectorAll(".cxc-cli-chk:checked")].map(x => decodeURIComponent(x.value));
  if (!clientesMarcados.length) {
    return mostrarAviso("Ningún cliente seleccionado", "Marca la casilla de al menos un cliente antes de liquidar.", "Haz clic en el cuadrito a la izquierda del nombre del cliente.", "warn");
  }
  const setCli = new Set(clientesMarcados);
  const cuentas = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito && setCli.has((o.cliente || o.responsable || "SIN NOMBRE").trim().toUpperCase()));
  const totUsd = cuentas.reduce((a, o) => a + Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)), 0);

  let modal = document.getElementById("modal-pago-global-cxc");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal-pago-global-cxc";
    modal.className = "modal-backdrop";
    modal.innerHTML = `<div class="modal-box" style="max-width:480px;"></div>`;
    document.body.appendChild(modal);
  }

  const metOpts = PAYMENT_METHODS
    .filter(m => m.code !== "TARJETA_CREDITO_BS")
    .map(m => `<option value="${m.code}">${m.label}</option>`)
    .join("");

  modal.querySelector(".modal-box").innerHTML = `
    <h3 style="margin-bottom:4px;">💳 Pago Global · ${cuentas.length} cuenta(s)</h3>
    <p style="font-size:12px; color:var(--muted); margin-bottom:12px;">
      Liquida el saldo completo de <strong>${clientesMarcados.length} cliente(s)</strong> por <strong>$${totUsd.toFixed(2)}</strong>.
    </p>
    <div class="field-grp" style="margin-bottom:8px;">
      <label>Método de pago</label>
      <select id="pg-metodo-sel" onchange="actualizarPreviewPagoGlobal(${totUsd})">${metOpts}</select>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
      <div class="field-grp">
        <label>Tasa Bs/$ del pago</label>
        <input type="number" id="pg-tasa-inp" step="0.01" value="${state.tasaBCV}" oninput="actualizarPreviewPagoGlobal(${totUsd})">
      </div>
      <div class="field-grp">
        <label>Referencia (opcional / req.)</label>
        <input type="text" id="pg-ref-inp" placeholder="Ej. 482910">
      </div>
    </div>
    <div id="pg-total-preview" class="totals-box" style="margin:10px 0; font-weight:800; color:var(--gold-hi);"></div>
    <div style="display:flex; justify-content:flex-end; gap:8px;">
      <button class="btn" onclick="closeModal('modal-pago-global-cxc')">Cancelar</button>
      <button class="btn btn-gold" onclick="confirmarPagoGlobalCxC()">✅ Confirmar Pago Global</button>
    </div>
  `;

  window._pagoGlobalCuentas = cuentas;
  actualizarPreviewPagoGlobal(totUsd);
  openModal("modal-pago-global-cxc");
}

function actualizarPreviewPagoGlobal(totUsd) {
  const code = document.getElementById("pg-metodo-sel")?.value || "EFECTIVO_USD";
  const metObj = PAYMENT_METHODS.find(m => m.code === code) || PAYMENT_METHODS[0];
  const tasa = parseFloat(document.getElementById("pg-tasa-inp")?.value) || state.tasaBCV || 1;
  const el = document.getElementById("pg-total-preview");
  if (!el) return;
  if (metObj.cur === "BS") {
    el.textContent = `Total a cobrar: Bs ${(totUsd * tasa).toFixed(2)}  ($${totUsd.toFixed(2)} a tasa ${tasa.toFixed(2)})`;
  } else {
    el.textContent = `Total a cobrar: $${totUsd.toFixed(2)}`;
  }
}

function confirmarPagoGlobalCxC() {
  const cuentas = window._pagoGlobalCuentas || [];
  if (!cuentas.length) return;
  const code = document.getElementById("pg-metodo-sel")?.value || "EFECTIVO_USD";
  const metObj = PAYMENT_METHODS.find(m => m.code === code) || PAYMENT_METHODS[0];
  const tasa = parseFloat(document.getElementById("pg-tasa-inp")?.value) || state.tasaBCV || 1;
  const refTxt = document.getElementById("pg-ref-inp")?.value.trim() || "";

  if (metObj.ref && !refTxt) {
    return mostrarAviso("Falta la referencia", `El método ${metObj.label} requiere ingresar un número de referencia.`, "", "warn");
  }

  const tag = new Date().toISOString().slice(0, 16).replace("T", " ");
  const refFinal = refTxt ? `${refTxt} / GLOBAL ${tag}` : `GLOBAL ${tag}`;
  let totUsd = 0;

  cuentas.forEach(o => {
    const s = Math.max(0, +(calcOrderTotal(o) - calcOrderPaid(o)).toFixed(2));
    if (s > 0) {
      totUsd += s;
      const amount = metObj.cur === "BS" ? +(s * tasa).toFixed(2) : s;
      o.payments.push({
        code: metObj.code,
        label: metObj.label,
        cur: metObj.cur,
        amount,
        tasa: state.tasaBCV,
        tasaPropia: metObj.cur === "BS" ? tasa : null,
        ref: refFinal
      });
    }
    o.status = "PAGADA";
    o.closedAt = new Date().toISOString();
  });

  window._pagoGlobalCuentas = null;
  saveState();
  closeModal("modal-pago-global-cxc");
  renderPorCobrar();
  mostrarAviso("Pago Global completado", `Se liquidaron ${cuentas.length} cuenta(s) por $${totUsd.toFixed(2)} (${metObj.label}).`, "", "ok");
}

function cambiarCupoModal(clave) {
  const c = state.cupos.find(x => x.clave === clave);
  const n = parseFloat(prompt(`Nuevo cupo semanal autorizado ($) para ${c.nombre}:`, c.cupo));
  if (!isNaN(n) && n >= 0) { c.cupo = n; saveState(); renderPorCobrar(); }
}

function copiarWhatsAppCliente(encodedCliente) {
  const cli = decodeURIComponent(encodedCliente);
  const cuentas = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito && (o.cliente || o.responsable || "SIN NOMBRE").trim().toUpperCase() === cli);
  const saldo = cuentas.reduce((a, o) => a + Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)), 0);
  const detalle = cuentas.map(o => `• Cuenta #${o.id} (${o.fecha}): $${(calcOrderTotal(o) - calcOrderPaid(o)).toFixed(2)}`).join("\n");
  const txt = `*Estado de cuenta - Country Pool*\nCliente: ${cli}\n${detalle}\n*Total pendiente: $${saldo.toFixed(2)} / Bs ${(saldo * state.tasaBCV).toFixed(2)}*`;
  navigator.clipboard?.writeText(txt);
  mostrarAviso("Estado de cuenta copiado", txt, "Ya puedes pegarlo directamente en WhatsApp (Ctrl + V).", "ok");
}

function copiarWhatsAppCredito(oid) {
  const o = state.orders.find(x => x.id === oid), saldo = calcOrderTotal(o) - calcOrderPaid(o);
  const txt = `*Estado de cuenta - Country Pool*\nCliente: ${o.cliente || o.responsable}\nFecha: ${o.fecha}\nSaldo pendiente: *$${saldo.toFixed(2)} / Bs ${(saldo * state.tasaBCV).toFixed(2)}*`;
  navigator.clipboard?.writeText(txt);
  mostrarAviso("Estado de cuenta copiado", txt, "Ya puedes pegarlo en WhatsApp.", "ok");
}