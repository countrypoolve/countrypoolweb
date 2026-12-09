// ============================================================================
// COBROS_FACTURAS.JS — Cobros, Tickets, Facturación Fiscal, Promos y CxC
// ============================================================================

function calcOrderTotal(ord) {
  return (ord.items || []).reduce((a, it) => a + it.qty * it.price, 0);
}

function calcOrderPaid(ord) {
  return (ord.payments || []).reduce((a, p) => {
    const usd = p.cur === "BS" ? (p.amount / (p.tasa || state.tasaBCV || 1)) : p.amount;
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

let cobroOrderId = null, cobroMetodo = "PAGO_MOVIL_BS", cobroCalcRef = "BCV", cobroServicioPct = 10;

function abrirCobroModal(oid) {
  cobroOrderId = oid;
  const ord = state.orders.find(o => o.id === oid);
  if (!ord) return;
  cobroServicioPct = ord.sinServicio10 ? 0 : (ord.servicioPct !== undefined ? ord.servicioPct : 10);
  document.getElementById("cobro-titulo").textContent = `Cobrar Cuenta #${ord.id} · ${ord.mesa \vert{}\vert{} 'Barra'}`; document.getElementById("cobro-monto").value = ""; document.getElementById("cobro-referencia").value = ""; renderCobroModal(); openModal("modal-cobro"); }  function setServicioPct(pct) { cobroServicioPct = pct; const ord = state.orders.find(o => o.id === cobroOrderId); if (ord) { ord.servicioPct = pct; ord.sinServicio10 = (pct === 0); } saveState(); renderCobroModal(); if (typeof renderCarritoPOS === "function") renderCarritoPOS(); }  function setCalcRef(ref) { cobroCalcRef = ref; renderCobroModal(); }  function renderCobroModal() { const ord = state.orders.find(o => o.id === cobroOrderId); if (!ord) return; const baseUsd = calcOrderTotal(ord); const servicioUsd = +(baseUsd * (cobroServicioPct / 100)).toFixed(2); const totalConServ = +(baseUsd + servicioUsd).toFixed(2); const pagadoUsd = calcOrderPaid(ord); const faltaUsd = Math.max(0, +(totalConServ - pagadoUsd).toFixed(2));  document.getElementById("cobro-base-usd").textContent = `$${baseUsd.toFixed(2)}`;
  document.getElementById("btn-serv-10").className = `btn btn-sm ${cobroServicioPct === 10 ? 'btn-gold' : ''}`;
  document.getElementById("btn-serv-0").className = `btn btn-sm ${cobroServicioPct === 0 ? 'btn-gold' : ''}`; document.getElementById("cobro-servicio-info").textContent = cobroServicioPct ? `+ Servicio 10\% (${ord.mesero || 'Mesero'}): $${servicioUsd.toFixed(2)}` : "Sin servicio adicional"; document.getElementById("cobro-total-usd").textContent = `$${totalConServ.toFixed(2)}`;
  document.getElementById("cobro-total-bs").textContent = `Bs ${(totalConServ * state.tasaBCV).toFixed(2)} (BCV${state.tasaBCV.toFixed(2)})`;

  document.getElementById("cobro-chip-pagado").textContent = `Pagado: $${pagadoUsd.toFixed(2)}`; document.getElementById("cobro-chip-falta").textContent = faltaUsd > 0.01 ? `Falta: $${faltaUsd.toFixed(2)}` : "✓ CUADRADA";
  document.getElementById("cobro-chip-falta").style.background = faltaUsd > 0.01 ? "var(--bad-bg)" : "var(--ok-bg)";
  document.getElementById("cobro-chip-falta").style.color = faltaUsd > 0.01 ? "var(--danger)" : "var(--felt)";

  document.getElementById("cobro-metodos").innerHTML = PAYMENT_METHODS.map(m =>
    `<button class="metodo-btn ${m.code === cobroMetodo ? 'active' : ''}" onclick="cobroMetodo='${m.code}'; renderCobroModal();">${m.label}</button>`
  ).join("");
  document.getElementById("ref-bcv").className = `btn btn-sm ${cobroCalcRef === 'BCV' ? 'btn-blue' : ''}`;
  document.getElementById("ref-eur").className = `btn btn-sm ${cobroCalcRef === 'EUR' ? 'btn-blue' : ''}`;  const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo); document.getElementById("cobro-ref-box").style.display = metObj.ref ? "block" : "none"; const tasa = cobroCalcRef === "BCV" ? state.tasaBCV : state.tasaEUR; const sugerido = metObj.cur === "BS" ? faltaUsd * tasa * (cobroMetodo === "TARJETA_CREDITO_BS" ? 1.05 : 1) : faltaUsd; document.getElementById("cobro-sugerido").textContent = `Pedir: ${metObj.cur === 'BS' ? 'Bs ' : '$'}${sugerido.toFixed(2)}`;

  document.getElementById("cobro-pagos-lista").innerHTML = ord.payments.length ? ord.payments.map((p, idx) => `
    <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; padding:4px 0; border-bottom:1px solid var(--hairline);">
      <span>${p.label}${p.ref ? `<strong style="color:var(--gold-hi);">(Ref: ${p.ref})</strong>` : ''}</span>
      <div style="display:flex; align-items:center; gap:6px;">
        <strong>${p.cur === 'BS' ? 'Bs ' : '$'}${p.amount.toFixed(2)}</strong>
        <button class="btn btn-sm btn-red" title="Anular pago" onclick="anularPagoIndividual(${idx})">✕</button>
      </div>
    </div>`).join("") : `<span style="font-size:11px; color:var(--muted);">Sin pagos registrados</span>`;
  actualizarPreviewCobro();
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
    motivo: `PAGO ANULADO (${eliminado.label} ${eliminado.amount}${eliminado.ref ? ' Ref:' + eliminado.ref : ''}): ${motivo.trim()}`, pagadoPrevio: 0 }); saveState(); renderCobroModal(); renderCarritoPOS(); }  function pagarElResto() { const ord = state.orders.find(o => o.id === cobroOrderId); const faltaUsd = Math.max(0, calcOrderTotal(ord) * (1 + cobroServicioPct / 100) - calcOrderPaid(ord)); const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo); const tasa = cobroCalcRef === "BCV" ? state.tasaBCV : state.tasaEUR; document.getElementById("cobro-monto").value = (metObj.cur === "BS" ? faltaUsd * tasa * (cobroMetodo === "TARJETA_CREDITO_BS" ? 1.05 : 1) : faltaUsd).toFixed(2); actualizarPreviewCobro(); }  function actualizarPreviewCobro() { const val = parseFloat(document.getElementById("cobro-monto").value) \vert{}\vert{} 0; const prev = document.getElementById("cobro-preview"); if (val <= 0) { prev.textContent = ""; return; } const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo); if (cobroMetodo === "TARJETA_CREDITO_BS") { const comBs = val - (val / 1.05); prev.textContent = `Comisión 5\%: Bs ${comBs.toFixed(2)} · Abona $${((val - comBs) / state.tasaBCV).toFixed(2)}`; } else { prev.textContent = `Abona $${(metObj.cur === "BS" ? val / state.tasaBCV : val).toFixed(2)} a la cuenta`;
  }
}

function registrarPagoModal() {
  const val = parseFloat(document.getElementById("cobro-monto").value) || 0;
  if (val <= 0) {
    return mostrarAviso(
      "Monto de pago inválido o vacío",
      "El campo de monto está en 0.00 o contiene un valor no válido.",
      "Escribe el monto recibido (ej. 15.00) o pulsa el botón verde 'Pagar el resto' para autocompletarlo.",
      "warn"
    );
  }
  const metObj = PAYMENT_METHODS.find(m => m.code === cobroMetodo);
  const ref = document.getElementById("cobro-referencia").value.trim();
  if (metObj.ref && !ref) {
    return mostrarAviso(
      "Falta el número de referencia",
      `El método ${metObj.label} exige registrar un comprobante o referencia.`, "Ingresa los últimos dígitos de la referencia bancaria/Zelle o selecciona Efectivo si pagó en físico.", "warn" ); } const comisionUsd = cobroMetodo === "TARJETA_CREDITO_BS" ? ((val - (val / 1.05)) / state.tasaBCV) : 0; const ord = state.orders.find(o => o.id === cobroOrderId); ord.payments.push({ code: metObj.code, label: metObj.label, cur: metObj.cur, amount: val, tasa: state.tasaBCV, ref, comisionUsd }); saveState(); document.getElementById("cobro-monto").value = ""; document.getElementById("cobro-referencia").value = ""; renderCobroModal(); renderCarritoPOS(); }  let sobrantePendienteContext = null;  function cerrarCuentaCobrada() { const ord = state.orders.find(o => o.id === cobroOrderId); const baseUsd = calcOrderTotal(ord); const totalConServ = +(baseUsd * (1 + cobroServicioPct / 100)).toFixed(2); const pagadoUsd = calcOrderPaid(ord);  if (pagadoUsd < totalConServ - 0.02 && !confirm("Hay un faltante en la cuenta. ¿Cerrar igual?")) return;  const sobranteUsd = +(pagadoUsd - totalConServ).toFixed(2); if (sobranteUsd >= 0.05) { sobrantePendienteContext = { ord, sobranteUsd }; document.getElementById("sobrante-texto").innerHTML = `El cliente pagó <strong>$${sobranteUsd.toFixed(2)}</strong> (Bs${(sobranteUsd * state.tasaBCV).toFixed(2)}) por encima del total.<br>¿Cómo deseas registrar este excedente?`;
    openModal("modal-sobrante");
    return;
  }
  finalizarCierreOrden(ord, 0, "NINGUNO");
}

function resolverSobrante(tipo) {
  closeModal("modal-sobrante");
  if (!sobrantePendienteContext) return;
  const { ord, sobranteUsd } = sobrantePendienteContext;
  sobrantePendienteContext = null;
  if (tipo === "PROPINA") {
    state.propinasInd.unshift({
      id: Date.now(), fecha: state.fecha, orderId: ord.id, mesero: ord.mesero || "Sin asignar",
      montoUsd: sobranteUsd, tasa: state.tasaBCV, pagada: false
    });
  }
  finalizarCierreOrden(ord, sobranteUsd, tipo);
}

function generarTextoTicketVenta(ord, sobranteUsd = 0, motivoSobrante = "NINGUNO") {
  const base = calcOrderTotal(ord);
  const baseImp = +(base / 1.16).toFixed(2);
  const iva16 = +(base - baseImp).toFixed(2);
  const serv = ord.servicioCobradoUsd || 0;
  const totalFinal = +(base + serv).toFixed(2);
  const tasaUsada = ord.servicioTasa || state.tasaBCV;

  const pagosLines = [];
  (ord.payments || []).forEach(p => {
    pagosLines.push(`${p.label.slice(0, 18).padEnd(18)}${p.cur === 'BS' ? 'Bs ' : '$'}${p.amount.toFixed(2)}`);
    if (p.ref) pagosLines.push(`  Ref: ${p.ref}`); });  const lines = [ "        COUNTRY POOL", "     COMPROBANTE DE PAGO", "--------------------------------", `Cuenta #${ord.id} · ${ord.mesa \vert{}\vert{} 'Barra'}`, `Fecha: ${ord.fecha} · ${ord.mesero \vert{}\vert{} ''}`, ...(ord.cliente ? [`Cliente: ${ord.cliente}`] : []),
    "--------------------------------",
    ...ord.items.map(i => `${i.qty}x${i.name.slice(0, 18).padEnd(18)} $${(i.qty * i.price).toFixed(2)}`), "--------------------------------", `BASE IMPONIBLE:       $${baseImp.toFixed(2)}`,
    `IVA (16%):            $${iva16.toFixed(2)}`, ...(serv > 0 ? [`SERVICIO (10\%):        $${serv.toFixed(2)}`] : []),
    ...(sobranteUsd > 0 && motivoSobrante === "PROPINA" ? [`PROPINA MESERO:        $${sobranteUsd.toFixed(2)}`] : []), `TOTAL PAGADO USD:      $${totalFinal.toFixed(2)}`,
    `EQUIV. BS (BCV):   Bs ${(totalFinal * tasaUsada).toFixed(2)}`, "--------------------------------", ...pagosLines, "--------------------------------", "    ¡Gracias por su visita!" ]; return lines.join("\n"); }  function reimprimirTicketCuenta(oid) { const ord = state.orders.find(o => o.id === oid); if (!ord) return; mostrarTicketEnModal(generarTextoTicketVenta(ord), false); }  function finalizarCierreOrden(ord, sobranteUsd, motivoSobrante) { ord.status = "PAGADA"; ord.closedAt = new Date().toISOString(); ord.servicioCobradoUsd = +(calcOrderTotal(ord) * (cobroServicioPct / 100)).toFixed(2); ord.servicioTasa = state.tasaBCV; ord.servicioPagado = false; if (state.billar[ord.mesa]) delete state.billar[ord.mesa]; saveState(); closeModal("modal-cobro");  mostrarTicketEnModal(generarTextoTicketVenta(ord, sobranteUsd, motivoSobrante), false);  if (currentOrderId === ord.id) nuevaCuentaPOS(); if (document.getElementById("view-inicio").classList.contains("active")) renderInicio(); if (document.getElementById("view-cobrar").classList.contains("active")) renderPorCobrar(); }  // ============================================================================ // FACTURACIÓN FISCAL (v9_factura: IVA ya incluido en el precio) & PRE-CUENTA // ============================================================================ function abrirModalFactura() { if (!draftItems.length) { return mostrarAviso("Comanda vacía", "No hay productos cargados para emitir una factura.", "Agrega los productos del cliente antes de pulsar 'Facturar'.", "warn"); } if (!Array.isArray(state.facturas)) state.facturas = []; if (!state.clientesFiscales \vert{}\vert{} typeof state.clientesFiscales !== "object") state.clientesFiscales = {};  // Si esta cuenta ya tiene factura emitida, la muestra directamente para reimprimir if (currentOrderId) { const yaEmitida = state.facturas.find(f => f.orderId === currentOrderId); if (yaEmitida) { mostrarTicketEnModal(yaEmitida.texto, false); return; } }  document.getElementById("fac-nombre").value = document.getElementById("pos-cliente").value.trim(); document.getElementById("fac-rif").value = ""; document.getElementById("fac-domicilio").value = ""; document.getElementById("fac-telefono").value = ""; document.getElementById("fac-agente").checked = false; recalcularFacturaModal(); openModal("modal-factura"); }  function buscarClienteFiscal() { const rif = document.getElementById("fac-rif").value.trim().toUpperCase(); const c = (state.clientesFiscales \vert{}\vert{} {})[rif]; if (c) { document.getElementById("fac-nombre").value = c.nombre; document.getElementById("fac-domicilio").value = c.domicilio \vert{}\vert{} ""; document.getElementById("fac-telefono").value = c.telefono \vert{}\vert{} ""; document.getElementById("fac-agente").checked = !!c.agente; recalcularFacturaModal(); } }  function consumidorFinalFactura() { document.getElementById("fac-rif").value = ""; document.getElementById("fac-nombre").value = "CONSUMIDOR FINAL"; recalcularFacturaModal(); }  function recalcularFacturaModal() { // El precio de venta ya incluye IVA 16\%: solo se desglosa sin alterar el total const total = +draftItems.reduce((a, i) => a + i.qty * i.price, 0).toFixed(2); const base = +(total / 1.16).toFixed(2); const iva = +(total - base).toFixed(2); const ret = document.getElementById("fac-agente").checked ? +(iva * 0.75).toFixed(2) : 0; document.getElementById("fac-resumen").textContent = `Base Imponible: $${base.toFixed(2)}\nIVA 16% (incluido): $${iva.toFixed(2)}\nTOTAL FACTURA:$${total.toFixed(2)} (Bs ${(total * state.tasaBCV).toFixed(2)})\n` + (ret > 0 ? `Retención IVA 75\%: -$${ret.toFixed(2)}` : "");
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
    `RIF / C.I.:   ${rif \vert{}\vert{} 'N/A'}`, ...(domicilio ? [`Dirección:    ${domicilio}`] : []),
    ...(telefono ? [`Teléfono:     ${telefono}`] : []), "--------------------------------", ...draftItems.map(i => `${i.qty}x ${i.name.slice(0, 18).padEnd(18)}$${(i.qty * i.price).toFixed(2)}`),
    "--------------------------------",
    `BASE IMPONIBLE:       $${base.toFixed(2)}`, `IVA (16\%):            $${iva.toFixed(2)}`,
    ...(ret > 0 ? [`RETENCIÓN IVA 75%:   -$${ret.toFixed(2)}`] : []), `TOTAL FACTURA USD:    $${total.toFixed(2)}`,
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
  const consumo = draftItems.reduce((a, it) => a + it.qty * it.price, 0);
  const baseImp = +(consumo / 1.16).toFixed(2);
  const iva16 = +(consumo - baseImp).toFixed(2);
  const ord = currentOrderId ? state.orders.find(o => o.id === currentOrderId) : null;
  const sinServ = Boolean(ord?.sinServicio10);
  const serv = sinServ ? 0 : +(consumo * 0.10).toFixed(2);
  const totalFinal = +(consumo + serv).toFixed(2);
  const abonado = ord ? calcOrderPaid(ord) : 0;
  const saldoRestante = Math.max(0, +(totalFinal - abonado).toFixed(2));
  const tasa = state.tasaBCV || 1;

  const fmtVal = (usd) => {
    if (moneda === "BS") return `Bs ${(usd * tasa).toFixed(2)}`; return `$${usd.toFixed(2)}`;
  };

  const lineas = [
    "       COUNTRY POOL",
    "        PRE-CUENTA",
    "--------------------------------",
    `Mesa: ${document.getElementById("pos-mesa").value \vert{}\vert{} 'Barra'}`, `Cliente: ${document.getElementById("pos-cliente").value || 'General'}`,
    `Atiende: ${document.getElementById("pos-mesero").value}`, "--------------------------------", ...draftItems.map(i => `${i.qty}x ${i.name.slice(0, 17).padEnd(17)}${fmtVal(i.qty * i.price)}`),
    "--------------------------------",
    `BASE IMPONIBLE:    ${fmtVal(baseImp).padStart(13)}`, `IVA (16\%):         ${fmtVal(iva16).padStart(13)}`,
    sinServ ? `SERVICIO 10%:       Exento ($0)` : `SERVICIO 10%:      ${fmtVal(serv).padStart(13)}`, ];  if (moneda === "USD") { lineas.push(`TOTAL USD:         $${totalFinal.toFixed(2).padStart(12)}`);
  } else if (moneda === "BS") {
    lineas.push(`TOTAL BS (BCV): Bs ${(totalFinal * tasa).toFixed(2).padStart(11)}`); } else { lineas.push(`TOTAL USD:         $${totalFinal.toFixed(2).padStart(12)}`);
    lineas.push(`TOTAL BS (BCV): Bs ${(totalFinal * tasa).toFixed(2).padStart(11)}`);
  }

  if (abonado > 0.005) {
    lineas.push("--------------------------------");
    lineas.push(`ABONADO:          -${fmtVal(abonado).padStart(12)}`); if (moneda === "USD") { lineas.push(`SALDO RESTANTE:    $${saldoRestante.toFixed(2).padStart(12)}`);
    } else if (moneda === "BS") {
      lineas.push(`SALDO BS (BCV): Bs ${(saldoRestante * tasa).toFixed(2).padStart(11)}`); } else { lineas.push(`SALDO RESTANTE:    $${saldoRestante.toFixed(2).padStart(12)}`);
      lineas.push(`SALDO BS (BCV): Bs ${(saldoRestante * tasa).toFixed(2).padStart(11)}`);
    }
  }

  return lineas.join("\n");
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
        <p style="font-size:12px; margin:8px 0;">${pr.desc}</p> <div style="font-size:24px; font-weight:900; color:var(--felt-hi); margin:6px 0;">$${Number(pr.precio || 15).toFixed(2)}</div>
        <button class="btn btn-gold" style="width:100%;" ${inactiva ? 'disabled' : ''} onclick="abrirModalPromo(${pr.id})">Aplicar a una mesa...</button>
      </div>`;
  }).join("");
}

function abrirEditorPromo(promoId = null) {
  const selProd = document.getElementById("edit-promo-prod");
  selProd.innerHTML = `<option value="0">-- Ningún producto físico --</option>` +
    state.products.filter(p => p.category !== "COCINA").map(p => `<option value="${p.id}">${p.category} ·${p.name}</option>`).join("");

  if (promoId) {
    const pr = (state.promos || []).find(x => x.id === promoId);
    document.getElementById("editor-promo-titulo").textContent = `✏️ Editar ${pr.nombre}`; document.getElementById("edit-promo-id").value = pr.id; document.getElementById("edit-promo-nombre").value = pr.nombre; document.getElementById("edit-promo-desc").value = pr.desc; document.getElementById("edit-promo-precio").value = pr.precio \vert{}\vert{} 15; document.getElementById("edit-promo-minutos").value = pr.minutos \vert{}\vert{} 60; selProd.value = pr.prodId \vert{}\vert{} 0; document.getElementById("edit-promo-cant").value = pr.cant \vert{}\vert{} 1; document.getElementById("edit-promo-elegir-cerv").checked = Boolean(pr.elegirCerveza); } else { const sigNum = (state.promos \vert{}\vert{} []).length + 1; document.getElementById("editor-promo-titulo").textContent = "➕ Crear Nueva Promoción"; document.getElementById("edit-promo-id").value = ""; document.getElementById("edit-promo-nombre").value = `PROMO ${sigNum}`;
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
    state.promos.push({ id: newId, num: newId, nombre, desc: desc || `${nombre} +${minutos} min Pool`, precio, minutos, prodId, cant, elegirCerveza, activa: true });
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
  document.getElementById("promo-modal-titulo").textContent = `🎉 ${promoSeleccionada.nombre}`; document.getElementById("promo-modal-desc").textContent = promoSeleccionada.desc; document.getElementById("promo-cerveza-box").style.display = promoSeleccionada.elegirCerveza ? "flex" : "none"; document.getElementById("btn-confirmar-promo").textContent = `✅ Aplicar ($${Number(promoSeleccionada.precio \vert{}\vert{} 15).toFixed(2)})`; openModal("modal-promo"); }  function confirmarAplicarPromo() { const m = document.getElementById("promo-mesa-sel").value; const prodId = promoSeleccionada.elegirCerveza ? parseInt(document.getElementById("promo-cerveza-sel").value) : promoSeleccionada.prodId; const mins = promoSeleccionada.minutos \vert{}\vert{} 60; const precio = Number(promoSeleccionada.precio \vert{}\vert{} 15);  if (mins > 0) { const infoActual = getBillarInfo(m); if (infoActual.estado === "Disponible") { state.billar[m] = { estado: "En Juego", modo: "bloque", minutos: mins, selMin: mins, acumuladoSeg: 0, inicio: Date.now(), promoCubiertos: mins }; } else { state.billar[m].minutos += mins; state.billar[m].promoCubiertos = (state.billar[m].promoCubiertos \vert{}\vert{} 0) + mins; } } closeModal("modal-promo"); abrirMesaEnPOS(m); draftItems.push({ pid: 800 + promoSeleccionada.id, name: `${promoSeleccionada.nombre}${mins ? ` (${mins}m Pool)` : ''}`, qty: 1, price: precio }); if (prodId && promoSeleccionada.cant > 0) { descontarInventario([{ pid: prodId, qty: promoSeleccionada.cant }], -1, "PROMO"); } guardarCuentaPOS(false, true, true); mostrarAviso("Promoción aplicada", `${promoSeleccionada.nombre} cargada en ${m} por$${precio.toFixed(2)}.`, "El tiempo de mesa e inventario ya fueron actualizados.", "ok"); }  // ============================================================================ // CUENTAS POR COBRAR AGRUPADAS POR CLIENTE + CUPOS POR RESPONSABLE // ============================================================================ function renderPorCobrar() { const creditos = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito); const totalUsd = creditos.reduce((a, o) => a + (calcOrderTotal(o) - calcOrderPaid(o)), 0); document.getElementById("cxc-totales").textContent = `Pendiente: $${totalUsd.toFixed(2)} (Bs${(totalUsd * state.tasaBCV).toFixed(2)})`;

  // Cupos semanales autorizados por RESPONSABLE
  document.getElementById("cupos-grid").innerHTML = state.cupos.map(c => {
    const ev = evaluarCupoResponsable(c.nombre, 0);
    const pct = Math.min(100, (ev.consumido / c.cupo) * 100);
    const color = pct >= 100 ? "var(--danger)" : (pct >= 80 ? "var(--warn)" : "var(--felt-hi)");
    return `<div class="kpi-card" style="border-left-color:${color};"><div style="display:flex; justify-content:space-between;"><span class="kpi-title">CUPO AUTORIZADO · ${c.nombre}</span>${currentUser.role === "ADMIN" ? `<button class="btn btn-sm" onclick="cambiarCupoModal('${c.clave}')">✏️</button>` : ""}</div><div class="kpi-val" style="color:${color};">$${Math.max(0, ev.disponible).toFixed(2)}</div><div class="kpi-sub">Autorizado en calle: $${ev.consumido.toFixed(2)} /$${c.cupo.toFixed(2)}</div><div class="bar-track" style="margin-top:6px;"><div class="bar-fill" style="width:${pct}\%; background:${color};"></div></div></div>`;
  }).join("");

  if (!creditos.length) {
    document.getElementById("cxc-lista").innerHTML = `<div class="card"><p style="color:var(--muted);">No hay cuentas a crédito pendientes.</p></div>`;
    return;
  }

  // Agrupar por CLIENTE (deudor); si no tiene cliente anotado, usa el responsable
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
              <div style="font-size:11px; color:var(--muted);">Crédito(s) autorizado(s) por: <strong>${responsablesUnicos}</strong></div> </div> </div> <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;"> <div style="text-align:right;"> <div style="font-size:18px; font-weight:900; color:var(--danger);">$${g.totalSaldo.toFixed(2)}</div>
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
  const abonoStr = prompt(`Deuda consolidada de ${clienteNorm}:$${deudaTotal.toFixed(2)} (Bs${(deudaTotal * state.tasaBCV).toFixed(2)}).\n\n¿Cuánto desea abonar en USD ($)? (Se aplicará de la cuenta más antigua a la más reciente):`, deudaTotal.toFixed(2));
  if (abonoStr === null) return;
  let restante = parseFloat(abonoStr);
  if (isNaN(restante) || restante <= 0 || restante > deudaTotal + 0.01) {
    return mostrarAviso("Monto de abono inválido", `El monto ingresado debe estar entre $0.01 y $${deudaTotal.toFixed(2)}.`, "Vuelve a pulsar 'Abonar Total Cliente' e ingresa un monto válido.", "warn"); } const ordenadas = [...cuentas].sort((a, b) => a.id - b.id); ordenadas.forEach(o => { if (restante <= 0.001) return; const saldo = Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)); const aplicar = Math.min(saldo, restante); if (aplicar > 0) { o.payments.push({ code: "EFECTIVO_USD", label: "💵 Abono Cliente ($)", cur: "USD", amount: +aplicar.toFixed(2), tasa: state.tasaBCV, ref: "ABONO CONSOLIDADO" }); restante = +(restante - aplicar).toFixed(2); if (calcOrderTotal(o) - calcOrderPaid(o) <= 0.01) { o.status = "PAGADA"; o.closedAt = new Date().toISOString(); } } }); saveState(); renderPorCobrar(); mostrarAviso("Abono registrado", `Se abonaron $${parseFloat(abonoStr).toFixed(2)} a las cuentas de ${clienteNorm}.`, "", "ok"); }  function cobrarSeleccionadasGlobal() { const clientesMarcados = [...document.querySelectorAll(".cxc-cli-chk:checked")].map(x => decodeURIComponent(x.value)); if (!clientesMarcados.length) { return mostrarAviso("Ningún cliente seleccionado", "Marca la casilla de al menos un cliente antes de liquidar.", "Haz clic en el cuadrito a la izquierda del nombre del cliente.", "warn"); } const setCli = new Set(clientesMarcados); const cuentas = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito && setCli.has((o.cliente \vert{}\vert{} o.responsable \vert{}\vert{} "SIN NOMBRE").trim().toUpperCase())); const tot = cuentas.reduce((a, o) => a + Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)), 0); if (!confirm(`¿Liquidar ${cuentas.length} cuenta(s) de ${clientesMarcados.length} cliente(s) por un total de$${tot.toFixed(2)} (Bs ${(tot * state.tasaBCV).toFixed(2)}) en Efectivo$?`)) return;
  cuentas.forEach(o => {
    const s = Math.max(0, calcOrderTotal(o) - calcOrderPaid(o));
    if (s > 0) o.payments.push({ code: "EFECTIVO_USD", label: "💵 Pago Global ($)", cur: "USD", amount: s, tasa: state.tasaBCV, ref: "PAGO GLOBAL" });
    o.status = "PAGADA";
    o.closedAt = new Date().toISOString();
  });
  saveState();
  renderPorCobrar();
  mostrarAviso("Cuentas liquidadas", `Se cerraron ${cuentas.length} cuenta(s) por un total de$${tot.toFixed(2)}.`, "", "ok");
}

function cambiarCupoModal(clave) {
  const c = state.cupos.find(x => x.clave === clave);
  const n = parseFloat(prompt(`Nuevo cupo semanal autorizado ($) para ${c.nombre}:`, c.cupo)); if (!isNaN(n) && n >= 0) { c.cupo = n; saveState(); renderPorCobrar(); } }  function copiarWhatsAppCliente(encodedCliente) { const cli = decodeURIComponent(encodedCliente); const cuentas = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito && (o.cliente \vert{}\vert{} o.responsable \vert{}\vert{} "SIN NOMBRE").trim().toUpperCase() === cli); const saldo = cuentas.reduce((a, o) => a + Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)), 0); const detalle = cuentas.map(o => `• Cuenta #${o.id} (${o.fecha}):$${(calcOrderTotal(o) - calcOrderPaid(o)).toFixed(2)}`).join("\n");
  const txt = `*Estado de cuenta - Country Pool*\nCliente: ${cli}\n${detalle}\n*Total pendiente:$${saldo.toFixed(2)} / Bs${(saldo * state.tasaBCV).toFixed(2)}*`;
  navigator.clipboard?.writeText(txt);
  mostrarAviso("Estado de cuenta copiado", txt, "Ya puedes pegarlo directamente en WhatsApp (Ctrl + V).", "ok");
}

function copiarWhatsAppCredito(oid) {
  const o = state.orders.find(x => x.id === oid), saldo = calcOrderTotal(o) - calcOrderPaid(o);
  const txt = `*Estado de cuenta - Country Pool*\nCliente: ${o.cliente || o.responsable}\nFecha: ${o.fecha}\nSaldo pendiente: *$${saldo.toFixed(2)} / Bs${(saldo * state.tasaBCV).toFixed(2