// ============================================================================
// ADMIN_MODULOS.JS — Inventario, Nómina, Fondo 10% v18, Propinas, Reportes y Cierre
// ============================================================================

function renderInicio() {
  const hoy = state.fecha;
  document.getElementById("inicio-saludo").textContent = `Hola, ${currentUser.nombre}`;
  document.getElementById("inicio-fecha").textContent = `Día de negocio: ${hoy}`;
  document.getElementById("inicio-tasas").textContent = `BCV: Bs ${state.tasaBCV.toFixed(2)}  |  EUR: Bs ${state.tasaEUR.toFixed(2)}`;

  const pagadasHoy = state.orders.filter(o => o.fecha === hoy && o.status === "PAGADA");
  const totalVentas = pagadasHoy.reduce((acc, o) => acc + calcOrderTotal(o), 0);
  document.getElementById("kpi-ventas").textContent = `$${totalVentas.toFixed(2)}`;
  document.getElementById("kpi-ventas-sub").textContent = `Bs ${(totalVentas * state.tasaBCV).toFixed(2)} · ${pagadasHoy.length} cuentas`;

  const abiertas = state.orders.filter(o => o.status === "ABIERTA" && !o.esCredito);
  document.getElementById("kpi-abiertas").textContent = abiertas.length;
  document.getElementById("kpi-abiertas-sub").textContent = `$${abiertas.reduce((a, o) => a + calcOrderTotal(o), 0).toFixed(2)} en curso`;

  const creditos = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito);
  document.getElementById("kpi-credito").textContent = `$${creditos.reduce((a, o) => a + Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)), 0).toFixed(2)}`;
  document.getElementById("kpi-credito-sub").textContent = `${creditos.length} cuenta(s) pendiente(s)`;

  const billarActivas = MESAS_BILLAR.filter(m => state.billar[m] && state.billar[m].estado !== "Disponible");
  document.getElementById("kpi-billar").textContent = `${billarActivas.length} / 4`;
  document.getElementById("kpi-billar-sub").textContent = billarActivas.length ? billarActivas.join(", ") : "Todas las mesas libres";

  const porCat = {};
  pagadasHoy.forEach(o => o.items.forEach(it => {
    const p = state.products.find(x => x.id === it.pid);
    const cat = p ? p.category : (it.pid === 999 ? "BILLAR" : "OTROS");
    porCat[cat] = (porCat[cat] || 0) + (it.qty * it.price);
  }));
  const entries = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const maxCat = entries.length ? entries[0][1] : 1;
  document.getElementById("chart-categorias").innerHTML = entries.length ? entries.map(([cat, val]) => `
    <div class="bar-row"><div style="width:140px; font-weight:700;">${cat}</div><div class="bar-track"><div class="bar-fill" style="width:${(val / maxCat) * 100}%"></div></div><div style="width:70px; text-align:right; font-weight:800;">$${val.toFixed(2)}</div></div>`).join("") : `<p style="color:var(--muted); font-size:12px;">Sin ventas cobradas hoy.</p>`;

  const alertas = [];
  const bajos = state.products.filter(p => !p.noStock && !p.baseId && !p.comboItems && !p.esReceta && p.stockBarra <= (p.minBarra || 5));
  if (bajos.length) alertas.push({ tipo: "bad", txt: `Stock bajo (${bajos.length}): ${bajos.slice(0, 3).map(x => x.name).join(", ")}` });
  const agotadas = MESAS_BILLAR.filter(m => getBillarInfo(m).agotado);
  if (agotadas.length) alertas.push({ tipo: "bad", txt: `⏰ Tiempo billar agotado: ${agotadas.join(", ")}` });
  if (!alertas.length) alertas.push({ tipo: "ok", txt: "✅ Todo en orden. Sin alertas pendientes." });
  document.getElementById("inicio-alertas").innerHTML = alertas.map(a => `<div style="padding:9px; border-radius:8px; font-weight:700; font-size:12px; background:var(--${a.tipo === 'bad' ? 'bad-bg' : 'ok-bg'}); color:var(--${a.tipo === 'bad' ? 'danger' : 'felt'});">${a.txt}</div>`).join("");
}

// ============================================================================
// CUENTAS DEL DÍA, REIMPRESIÓN DE TICKET & REAPERTURA
// ============================================================================
function renderCuentasDia() {
  const f = document.getElementById("cuentas-fecha").value || state.fecha;
  const filtro = document.getElementById("cuentas-filtro").value;
  const lista = state.orders.filter(o => o.fecha === f && (filtro === "TODAS" || o.status === filtro));
  document.getElementById("cuentas-dia-tbody").innerHTML = lista.length ? lista.map(o => {
    const tot = typeof calcOrderGrandTotal === "function" ? calcOrderGrandTotal(o) : calcOrderTotal(o);
    const pagado = calcOrderPaid(o);
    const resta = Math.max(0, +(tot - pagado).toFixed(2));
    const badge = o.status === "PAGADA" ? "tag-ok" : (o.status === "ABIERTA" ? "tag-warn" : "tag-bad");

    let abonoHtml = `<span style="color:var(--muted); font-size:11px;">Sin abonos</span>`;
    if (o.status === "PAGADA") {
      abonoHtml = `<span class="tag tag-ok">Pagado: $${tot.toFixed(2)}</span>`;
    } else if (pagado > 0.005) {
      abonoHtml = `
        <div style="font-size:11px; font-weight:800; color:var(--felt);">Abonó: $${pagado.toFixed(2)}</div>
        <div style="font-size:11px; font-weight:800; color:var(--danger);">Resta: $${resta.toFixed(2)}</div>
      `;
    }

    return `<tr>
      <td><strong>#${o.id}</strong></td>
      <td>${o.mesa || 'Barra'}</td>
      <td>${o.cliente || '—'}</td>
      <td>${o.mesero || '—'}</td>
      <td class="text-right"><strong>$${tot.toFixed(2)}</strong></td>
      <td class="text-right">${abonoHtml}</td>
      <td><span class="tag ${badge}">${o.status}</span></td>
      <td style="display:flex; gap:4px; flex-wrap:wrap;">
        ${o.status === "ABIERTA" ? `<button class="btn btn-sm btn-gold" onclick="cargarOrdenEnPOS(${o.id}); switchTab('pos');">Abrir</button>` : ''}
        ${o.status === "PAGADA" ? `<button class="btn btn-sm btn-blue" onclick="reimprimirTicketCuenta(${o.id})">🖨️ Ticket</button>` : ''}
        ${o.status === "PAGADA" && currentUser.role === "ADMIN" ? `<button class="btn btn-sm btn-red" onclick="reabrirCuentaPagada(${o.id})">🔓 Reabrir</button>` : ''}
      </td>
    </tr>`;
  }).join("") : `<tr><td colspan="8" style="text-align:center; color:var(--muted);">Sin cuentas en esta fecha.</td></tr>`;

  document.getElementById("reaperturas-historial").innerHTML = state.reaperturas.map(r => `<div style="padding:6px 0; border-bottom:1px solid var(--hairline); font-size:12px;"><strong>Cuenta #${r.orderId}</strong> · ${r.fecha} por <strong>${r.usuario}</strong> · <em>${r.motivo}</em></div>`).join("") || `<p style="color:var(--muted); font-size:12px;">Sin registros de auditoría.</p>`;
}

function reabrirCuentaPagada(oid) {
  const ord = state.orders.find(o => o.id === oid); if (!ord) return;
  pedirDatoModal({
    titulo: `🔓 Reabrir Cuenta #${oid}`,
    descripcion: "Indica el motivo auditado por el cual se vuelve a abrir esta cuenta pagada:",
    placeholder: "Ej. Corrección de método de pago / Agregar consumo",
    textoBoton: "Reabrir Cuenta",
    onConfirmar: (motivo) => {
      if (!motivo || !motivo.trim()) return;
      state.reaperturas.unshift({ orderId: oid, fecha: new Date().toLocaleString(), usuario: currentUser.nombre, motivo: motivo.trim(), pagadoPrevio: calcOrderPaid(ord) });
      // Anular propinas individuales ligadas a esta cuenta al reabrirla
      if (Array.isArray(state.propinasInd)) {
        state.propinasInd = state.propinasInd.filter(p => p.orderId !== oid);
      }
      ord.payments = []; ord.status = "ABIERTA"; saveState(); renderCuentasDia();
    }
  });
}

// ============================================================================
// INVENTARIO COMPLETO + DESPACHO PARA TRAGOS (1 BOTELLA = 13 TRAGOS) + CSV
// ============================================================================
function poblarSelectCategoriasInv(selectId) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const actual = sel.value || "TODAS";
  const cats = [...new Set(state.products.map(p => p.category).filter(Boolean))];
  sel.innerHTML = `<option value="TODAS">Todas las categorías (${cats.length})</option>` +
    cats.map(c => `<option value="${c}">${c}</option>`).join("");
  if ([...sel.options].some(o => o.value === actual)) sel.value = actual;
}

function switchInvSub(sub, btn) {
  document.querySelectorAll("#view-inventario .sub-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  ["existencias", "lotes", "historial", "consumo", "valoracion", "auditoria", "catalogo"].forEach(s => document.getElementById(`inv-sub-${s}`).style.display = s === sub ? "block" : "none");
  if (sub === "existencias") renderInventario();
  if (sub === "lotes") renderLoteInventario();
  if (sub === "historial") renderHistorialInventario();
  if (sub === "consumo") renderConsumoInventario();
  if (sub === "valoracion") renderValoracion();
  if (sub === "auditoria") renderConteoAuditoria();
  if (sub === "catalogo") renderCatalogoProductos();
}

function renderInventario() {
  poblarSelectCategoriasInv("inv-cat-filtro");
  const catFiltro = document.getElementById("inv-cat-filtro")?.value || "TODAS";
  const q = document.getElementById("inv-buscar").value.trim().toLowerCase();
  const filtro = document.getElementById("inv-filtro").value;

  const base = state.products.filter(p =>
    !p.noStock && !p.baseId && !p.comboItems && !p.esReceta &&
    (catFiltro === "TODAS" || p.category === catFiltro) &&
    (!q || p.name.toLowerCase().includes(q)) &&
    (filtro !== "alertas" || p.stockBarra <= (p.minBarra || 5))
  );

  document.getElementById("inv-tbody").innerHTML = base.length ? base.map(p => {
    const min = p.minBarra || 5;
    const tag = p.stockBarra <= 0 ? `<span class="tag tag-bad">AGOTADO</span>` : (p.stockBarra <= min ? `<span class="tag tag-warn">BAJO</span>` : `<span class="tag tag-ok">OK</span>`);
    const tieneServicio = p.esTrago && state.products.some(x => x.id === p.servicioId);
    const acciones = tieneServicio
      ? `<button class="btn btn-sm btn-gold" onclick="invAbrirBotellaTragos(${p.id})">🍾 Abrir Botella (+13)</button><button class="btn btn-sm btn-red" onclick="invMerma(${p.id})">- Merma</button>`
      : `<button class="btn btn-sm btn-blue" onclick="invCompra(${p.id})">+ Compra</button>${p.category !== 'COCINA' ? `<button class="btn btn-sm btn-green" onclick="invDespachar(${p.id})">➡ Barra</button>` : ''}<button class="btn btn-sm btn-red" onclick="invMerma(${p.id})">- Merma</button>`;
    return `<tr><td style="font-size:11px; color:var(--muted);">${p.category}</td><td><strong>${p.name}</strong></td><td class="text-right" style="font-weight:800;">${p.stockBarra}</td><td class="text-right">${p.stockAlm}</td><td class="text-right">${min}</td><td>${tag}</td><td style="display:flex; gap:4px; flex-wrap:wrap;">${acciones}</td></tr>`;
  }).join("") : `<tr><td colspan="7" style="text-align:center; color:var(--muted);">No hay productos con ese filtro.</td></tr>`;
}

function invAbrirBotellaTragos(pid) {
  const trago = state.products.find(x => x.id === pid);
  if (!trago) return;
  const serv = state.products.find(x => x.id === trago.servicioId) ||
    state.products.find(x => !x.esTrago && x.category === trago.category && x.name.includes(trago.name.replace(/^TRAGOS?\s+(DE\s+)?(RON\s+)?/i, "").trim().slice(0, 6)));

  const dispTxt = serv ? `Botella vinculada: ${serv.name} (Barra: ${serv.stockBarra} · Almacén: ${serv.stockAlm})` : "Reposición directa de 13 tragos por botella";

  pedirDatoModal({
    titulo: `🍾 Despachar Botella PARA TRAGOS`,
    descripcion: `${trago.name} (1 botella = 13 tragos).\n${dispTxt}\n\n¿Cuántas botellas deseas pasar a barra con motivo PARA TRAGOS?`,
    valorInicial: "1",
    tipo: "number",
    textoBoton: "Despachar (PARA TRAGOS)",
    onConfirmar: (val) => {
      const bots = parseFloat(val);
      if (!bots || bots <= 0) return;
      if (serv) {
        const totalBotellas = (serv.stockBarra || 0) + (serv.stockAlm || 0);
        if (bots > totalBotellas) {
          return mostrarAviso(
            "Sin botellas disponibles",
            `Solo hay ${totalBotellas} botella(s) de ${serv.name} entre Barra y Almacén.`,
            "Registra primero una '+ Compra' en la botella de servicio antes de abrirla para tragos.",
            "warn"
          );
        }
        let porDescontar = bots;
        if (serv.stockAlm >= porDescontar) {
          serv.stockAlm -= porDescontar;
          state.invMovimientos.unshift({ id: Date.now(), fecha: new Date().toLocaleString(), pid: serv.id, prod: serv.name, ubic: "ALMACEN", motivo: "PARA TRAGOS", delta: -porDescontar, usuario: currentUser.nombre, revertido: false });
        } else {
          const deAlm = serv.stockAlm;
          const deBar = porDescontar - deAlm;
          if (deAlm > 0) {
            serv.stockAlm = 0;
            state.invMovimientos.unshift({ id: Date.now(), fecha: new Date().toLocaleString(), pid: serv.id, prod: serv.name, ubic: "ALMACEN", motivo: "PARA TRAGOS", delta: -deAlm, usuario: currentUser.nombre, revertido: false });
          }
          serv.stockBarra = Math.max(0, serv.stockBarra - deBar);
          state.invMovimientos.unshift({ id: Date.now() + 1, fecha: new Date().toLocaleString(), pid: serv.id, prod: serv.name, ubic: "BARRA", motivo: "PARA TRAGOS", delta: -deBar, usuario: currentUser.nombre, revertido: false });
        }
      }
      const tragosSumados = bots * 13;
      trago.stockBarra = (trago.stockBarra || 0) + tragosSumados;
      state.invMovimientos.unshift({ id: Date.now() + 2, fecha: new Date().toLocaleString(), pid: trago.id, prod: trago.name, ubic: "BARRA", motivo: "PARA TRAGOS", delta: tragosSumados, usuario: currentUser.nombre, revertido: false });
      saveState();
      renderInventario();
      mostrarAviso("Botella despachada PARA TRAGOS", `Se sumaron +${tragosSumados} tragos a ${trago.name} con motivo PARA TRAGOS.`, "", "ok");
    }
  });
}

function invCompra(pid) {
  const p = state.products.find(x => x.id === pid);
  pedirDatoModal({
    titulo: `🛒 Registrar Compra · ${p.name}`,
    descripcion: `Ingresa la cantidad comprada que ingresa a ${p.category === "COCINA" ? "Cocina / Barra" : "Almacén"}:`,
    valorInicial: "1",
    tipo: "number",
    textoBoton: "Registrar Compra",
    onConfirmar: (val) => {
      const cant = parseFloat(val);
      if (!cant || cant <= 0) return;
      if (p.category === "COCINA") {
        p.stockBarra += cant;
        state.invMovimientos.unshift({ id: Date.now(), fecha: new Date().toLocaleString(), pid: p.id, prod: p.name, ubic: "BARRA", motivo: "COMPRA COCINA", delta: cant, usuario: currentUser.nombre, revertido: false });
      } else {
        p.stockAlm += cant;
        state.invMovimientos.unshift({ id: Date.now(), fecha: new Date().toLocaleString(), pid: p.id, prod: p.name, ubic: "ALMACEN", motivo: "COMPRA", delta: cant, usuario: currentUser.nombre, revertido: false });
      }
      saveState(); renderInventario();
    }
  });
}

function invDespachar(pid) {
  const p = state.products.find(x => x.id === pid);
  pedirDatoModal({
    titulo: `➡ Despachar a Barra · ${p.name}`,
    descripcion: `Disponible en Almacén: ${p.stockAlm} unidad(es).\n¿Cuántas unidades deseas pasar de Almacén a Barra?`,
    valorInicial: "1",
    tipo: "number",
    textoBoton: "Pasar a Barra",
    onConfirmar: (val) => {
      const cant = parseFloat(val);
      if (!cant || cant <= 0 || cant > p.stockAlm) {
        return mostrarAviso("Cantidad de despacho inválida", `Debes ingresar una cantidad entre 1 y ${p.stockAlm} (disponible en almacén).`, "Si no queda mercancía en almacén, registra primero una '+ Compra'.", "warn");
      }
      p.stockAlm -= cant; p.stockBarra += cant;
      state.invMovimientos.unshift({ id: Date.now(), fecha: new Date().toLocaleString(), pid: p.id, prod: p.name, ubic: "BARRA", motivo: "DESPACHO", delta: cant, usuario: currentUser.nombre, revertido: false });
      saveState(); renderInventario();
    }
  });
}

function invMerma(pid) {
  const p = state.products.find(x => x.id === pid);
  pedirDatoModal({
    titulo: `⚠️ Registrar Merma / Rotura · ${p.name}`,
    descripcion: `Existencia actual en Barra: ${p.stockBarra}.\n¿Cuántas unidades deseas descontar por merma o pérdida?`,
    valorInicial: "1",
    tipo: "number",
    textoBoton: "Descontar Merma",
    onConfirmar: (val) => {
      const cant = parseFloat(val);
      if (!cant || cant <= 0 || cant > p.stockBarra) {
        return mostrarAviso("Cantidad de merma inválida", `La merma debe ser mayor a 0 y no superar el stock actual en barra (${p.stockBarra}).`, "Verifica la existencia actual antes de registrar la salida.", "warn");
      }
      p.stockBarra -= cant;
      state.invMovimientos.unshift({ id: Date.now(), fecha: new Date().toLocaleString(), pid: p.id, prod: p.name, ubic: "BARRA", motivo: "MERMA", delta: -cant, usuario: currentUser.nombre, revertido: false });
      saveState(); renderInventario();
    }
  });
}

function renderLoteInventario() {
  const base = state.products.filter(p => !p.noStock && !p.baseId && !p.comboItems && !p.esReceta);
  document.getElementById("lote-tbody").innerHTML = base.map(p => `<tr><td>${p.category}</td><td><strong>${p.name}</strong></td><td class="text-right">${p.stockBarra}</td><td class="text-right">${p.stockAlm}</td><td class="text-right"><input type="number" class="lote-inp" data-pid="${p.id}" min="0" style="width:75px; text-align:right;"></td></tr>`).join("");
}
function sugerirReposicionLote() {
  document.querySelectorAll(".lote-inp").forEach(inp => {
    const p = state.products.find(x => x.id === parseInt(inp.dataset.pid));
    const min = p.minBarra || 5;
    if (p && p.stockAlm > 0 && p.stockBarra <= min) inp.value = Math.min(p.stockAlm, (min * 2) - p.stockBarra);
    else inp.value = "";
  });
}
function aplicarLoteInventario() {
  const modo = document.getElementById("lote-modo").value; let count = 0;
  document.querySelectorAll(".lote-inp").forEach(inp => {
    const cant = parseFloat(inp.value) || 0; if (cant <= 0) return;
    const p = state.products.find(x => x.id === parseInt(inp.dataset.pid));
    if (modo === "despacho" && cant <= p.stockAlm) { p.stockAlm -= cant; p.stockBarra += cant; count++; }
    else if (modo === "compra") { if (p.category === "COCINA") p.stockBarra += cant; else p.stockAlm += cant; count++; }
  });
  saveState(); renderLoteInventario();
  mostrarAviso("Movimiento en lote aplicado", `Se actualizaron ${count} producto(s) correctamente.`, "", "ok");
}

function renderHistorialInventario() {
  document.getElementById("inv-hist-tbody").innerHTML = state.invMovimientos.slice(0, 60).map((m, idx) => `
    <tr style="${m.revertido ? 'opacity:0.5;' : ''}">
      <td>${m.fecha}</td><td><strong>${m.prod}</strong></td><td>${m.ubic}</td><td>${m.motivo}</td>
      <td class="text-right" style="font-weight:800; color:${m.delta > 0 ? 'var(--felt)' : 'var(--danger)'};">${m.delta > 0 ? '+' : ''}${m.delta}</td>
      <td>${m.usuario}</td>
      <td>${m.revertido ? '<span class="tag">REVERTIDO</span>' : (m.orderId ? '<span class="tag tag-blue">VENTA</span>' : `<button class="btn btn-sm btn-red" onclick="deshacerMovimientoInv(${idx})">↩ Deshacer</button>`)}</td>
    </tr>`).join("") || `<tr><td colspan="7" style="text-align:center; color:var(--muted);">Sin movimientos</td></tr>`;
}
function deshacerMovimientoInv(idx) {
  const m = state.invMovimientos[idx]; if (!m || m.revertido) return;
  confirmarAccionModal({
    titulo: "↩ Deshacer movimiento de inventario",
    descripcion: `¿Deseas revertir el movimiento de ${m.prod} (${m.delta > 0 ? '+' : ''}${m.delta} en ${m.ubic})?`,
    textoBoton: "Sí, deshacer",
    claseBoton: "btn-red",
    onConfirmar: () => {
      const p = state.products.find(x => x.id === m.pid);
      if (p) { if (m.ubic === "BARRA") p.stockBarra = Math.max(0, p.stockBarra - m.delta); else p.stockAlm = Math.max(0, p.stockAlm - m.delta); }
      m.revertido = true;
      state.invMovimientos.unshift({ id: Date.now(), fecha: new Date().toLocaleString(), pid: m.pid, prod: m.prod, ubic: m.ubic, motivo: "REVERSIÓN · " + m.motivo, delta: -m.delta, usuario: currentUser.nombre, revertido: true });
      saveState(); renderHistorialInventario();
    }
  });
}

function renderConsumoInventario() {
  const diasObj = parseInt(document.getElementById("cons-dias-obj").value) || 7;
  const base = state.products.filter(p => !p.noStock && !p.baseId && !p.comboItems && !p.esReceta);
  document.getElementById("cons-tbody").innerHTML = base.map(p => {
    const vendido = state.invMovimientos.filter(m => m.pid === p.id && m.motivo.startsWith("VENTA") && !m.revertido).reduce((a, m) => a + Math.abs(m.delta), 0);
    const prom = vendido / 7, totStock = p.stockBarra + p.stockAlm;
    const alcanza = prom > 0 ? (totStock / prom).toFixed(1) + " d" : "∞";
    const sugerido = prom > 0 ? Math.max(0, Math.ceil((prom * diasObj) - totStock)) : 0;
    return `<tr><td><strong>${p.name}</strong></td><td class="text-right">${vendido}</td><td class="text-right">${prom.toFixed(1)}</td><td class="text-right">${totStock}</td><td class="text-right">${alcanza}</td><td class="text-right" style="font-weight:800; color:${sugerido > 0 ? 'var(--gold-hi)' : 'var(--felt)'};">${sugerido > 0 ? '+' + sugerido : 'OK'}</td></tr>`;
  }).join("");
}

function renderValoracion() {
  const base = state.products.filter(p => !p.noStock && !p.baseId && !p.comboItems && !p.esReceta);
  let totCosto = 0, totVenta = 0;
  document.getElementById("val-tbody").innerHTML = base.map(p => {
    const unid = p.stockBarra + p.stockAlm, costo = p.cost || 0, vc = unid * costo, vv = unid * p.price;
    const margen = (costo > 0 && p.price > 0) ? ((p.price - costo) / p.price) * 100 : null;
    totCosto += vc; totVenta += vv;
    return `<tr><td style="font-size:11px; color:var(--muted);">${p.category}</td><td><strong>${p.name}</strong></td><td class="text-right">${unid}</td><td class="text-right"><input type="number" class="cost-input" data-pid="${p.id}" value="${p.cost || ''}" step="0.01" style="width:70px; text-align:right;"></td><td class="text-right">$${p.price.toFixed(2)}</td><td class="text-right">$${vc.toFixed(2)}</td><td class="text-right">$${vv.toFixed(2)}</td><td class="text-right">${margen !== null ? margen.toFixed(0) + '%' : '—'}</td></tr>`;
  }).join("");
  const gan = totVenta - totCosto;
  document.getElementById("val-kpis").innerHTML = `
    <div class="kpi-card"><div class="kpi-title">Valor a Costo</div><div class="kpi-val">$${totCosto.toFixed(2)}</div><div class="kpi-sub">Bs ${(totCosto * state.tasaBCV).toFixed(2)}</div></div>
    <div class="kpi-card" style="border-left-color:var(--felt);"><div class="kpi-title">Valor a Venta</div><div class="kpi-val">$${totVenta.toFixed(2)}</div><div class="kpi-sub">Bs ${(totVenta * state.tasaBCV).toFixed(2)}</div></div>
    <div class="kpi-card" style="border-left-color:var(--blue);"><div class="kpi-title">Ganancia Potencial</div><div class="kpi-val">$${gan.toFixed(2)}</div><div class="kpi-sub">Margen: ${totVenta > 0 ? ((gan / totVenta) * 100).toFixed(1) : 0}%</div></div>
  `;
}
function guardarTodosLosCostos() {
  document.querySelectorAll(".cost-input").forEach(inp => { const p = state.products.find(x => x.id === parseInt(inp.dataset.pid)); if (p) p.cost = parseFloat(inp.value) || 0; });
  saveState(); renderValoracion();
  mostrarAviso("Costos actualizados", "Se guardaron los costos unitarios de todo el catálogo.", "", "ok");
}

function renderConteoAuditoria() {
  const base = state.products.filter(p => !p.noStock && !p.baseId && !p.comboItems && !p.esReceta);
  document.getElementById("conteo-tbody").innerHTML = base.map(p => `<tr><td><strong>${p.name}</strong></td><td class="text-right">${p.stockBarra}</td><td class="text-right"><input type="number" class="conteo-inp" data-pid="${p.id}" placeholder="${p.stockBarra}" style="width:75px; text-align:right;" oninput="previewConteoFila(this, ${p.stockBarra}, ${p.price})"></td><td class="text-right" id="cdif-${p.id}">—</td><td class="text-right" id="cval-${p.id}">—</td></tr>`).join("");
  document.getElementById("auditoria-historial").innerHTML = state.auditorias.map(a => `<div style="padding:6px 0; border-bottom:1px solid var(--hairline); font-size:12px;"><strong>${a.fecha}</strong> · ${a.usuario} · ${a.cambios} ajustes · Impacto: <strong>$${a.neto.toFixed(2)}</strong></div>`).join("") || `<p style="color:var(--muted); font-size:12px;">Sin auditorías.</p>`;
}
function previewConteoFila(inp, sist, price) {
  const pid = inp.dataset.pid;
  if (inp.value === "") { document.getElementById(`cdif-${pid}`).textContent = "—"; document.getElementById(`cval-${pid}`).textContent = "—"; return; }
  const dif = parseFloat(inp.value) - sist;
  document.getElementById(`cdif-${pid}`).textContent = (dif > 0 ? "+" : "") + dif;
  document.getElementById(`cval-${pid}`).textContent = `$${(dif * price).toFixed(2)}`;
}
function aplicarConteoAuditoria() {
  let cambios = 0, neto = 0;
  document.querySelectorAll(".conteo-inp").forEach(inp => {
    if (inp.value === "") return;
    const p = state.products.find(x => x.id === parseInt(inp.dataset.pid)), contado = parseFloat(inp.value);
    if (p && !isNaN(contado)) { const dif = contado - p.stockBarra; if (Math.abs(dif) > 0.001) { cambios++; neto += dif * p.price; } p.stockBarra = contado; }
  });
  state.auditorias.unshift({ fecha: new Date().toLocaleString(), usuario: currentUser.nombre, cambios, neto });
  saveState(); renderConteoAuditoria();
  mostrarAviso("Conteo físico aplicado", `Se ajustaron ${cambios} producto(s) con un impacto neto de $${neto.toFixed(2)}.`, "", "ok");
}

function renderCatalogoProductos() {
  poblarSelectCategoriasInv("cat-prod-filtro");
  const catFiltro = document.getElementById("cat-prod-filtro")?.value || "TODAS";
  const q = (document.getElementById("cat-prod-buscar")?.value || "").trim().toLowerCase();

  const lista = state.products.filter(p =>
    (catFiltro === "TODAS" || p.category === catFiltro) &&
    (!q || p.name.toLowerCase().includes(q))
  );

  document.getElementById("cat-prod-tbody").innerHTML = lista.length ? lista.map(p => `<tr>
    <td style="font-size:11px; color:var(--muted);">${p.category}</td>
    <td><strong>${p.name}</strong></td>
    <td class="text-right">$${p.price.toFixed(2)}</td>
    <td class="text-right">${p.noStock ? '∞' : (p.stockBarra ?? 0)}</td>
    <td class="text-right">${p.noStock ? '∞' : (p.stockAlm ?? 0)}</td>
    <td class="text-right">${p.minBarra || '—'}</td>
    <td>${p.esReceta ? 'Plato compuesto (Receta)' : (p.comboItems ? 'Combo Mixto (5+5)' : (p.baseId ? 'TOBO/Combo' : (p.noStock ? 'Libre (Sin límite stock)' : 'Stock propio')))}</td>
  </tr>`).join("") : `<tr><td colspan="7" style="text-align:center; color:var(--muted);">Sin productos que coincidan.</td></tr>`;
}

function crearProductoCatalogo() {
  const name = document.getElementById("new-prod-name").value.trim().toUpperCase(), price = parseFloat(document.getElementById("new-prod-price").value) || 0;
  if (!name) return mostrarAviso("Falta el nombre", "El nombre del producto es obligatorio.", "Escribe el nombre (ej. CORONA EXTRA) antes de pulsar '+ Crear'.", "warn");
  const newId = Math.max(...state.products.map(p => p.id)) + 1;
  const cat = document.getElementById("new-prod-cat").value;
  const nuevo = normalizarReglasProductos([{
    id: newId, category: cat, name, price, mult: 1,
    stockBarra: parseFloat(document.getElementById("new-prod-stock").value) || 0,
    stockAlm: 0, minBarra: parseFloat(document.getElementById("new-prod-min").value) || 5
  }])[0];
  state.products.push(nuevo);
  saveState(); renderCatalogoProductos(); document.getElementById("new-prod-name").value = "";
  mostrarAviso("Producto creado", `${name} se agregó a la categoría ${cat}.`, "", "ok");
}

function exportarPlantillaProductosCSV() {
  const headers = ["ID", "CATEGORIA", "NOMBRE", "PRECIO_USD", "COSTO_USD", "STOCK_BARRA", "STOCK_ALMACEN", "MIN_BARRA"];
  const rows = state.products.map(p => [
    p.id,
    `"${(p.category || "").replace(/"/g, '""')}"`,
    `"${(p.name || "").replace(/"/g, '""')}"`,
    Number(p.price || 0).toFixed(2),
    Number(p.cost || 0).toFixed(2),
    Number(p.stockBarra || 0),
    Number(p.stockAlm || 0),
    Number(p.minBarra || 5)
  ].join(";"));
  const csv = "\uFEFF" + headers.join(";") + "\n" + rows.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `plantilla_productos_${state.fecha}.csv`;
  a.click();
}

function importarPlantillaProductosCSV(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const text = e.target.result;
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) {
      return mostrarAviso("Archivo vacío", "La plantilla CSV no contiene filas de productos.", "Exporta primero la plantilla actual, edítala en Excel y guárdala en formato CSV.", "warn");
    }
    const sep = lines[0].includes(";") ? ";" : ",";
    let actualizados = 0, creados = 0;

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(sep).map(c => c.replace(/^"|"$/g, "").trim());
      if (cols.length < 4) continue;
      const id = parseInt(cols[0]);
      const cat = (cols[1] || "OTROS").toUpperCase();
      const nom = (cols[2] || "").toUpperCase();
      if (!nom || nom === "PRODUCTO") continue;
      const price = parseFloat((cols[3] || "0").replace(",", "."));
      const cost = parseFloat((cols[4] || "0").replace(",", "."));
      const sb = parseFloat((cols[5] || "0").replace(",", "."));
      const sa = parseFloat((cols[6] || "0").replace(",", "."));
      const minB = parseFloat((cols[7] || "5").replace(",", "."));

      let prod = !isNaN(id) ? state.products.find(x => x.id === id) : state.products.find(x => x.name.toUpperCase() === nom);
      if (prod) {
        prod.category = cat;
        prod.name = nom;
        if (!isNaN(price)) prod.price = price;
        if (!isNaN(cost)) prod.cost = cost;
        if (!isNaN(sb)) prod.stockBarra = sb;
        if (!isNaN(sa)) prod.stockAlm = sa;
        if (!isNaN(minB)) prod.minBarra = minB;
        actualizados++;
      } else {
        const newId = state.products.length ? Math.max(...state.products.map(x => x.id)) + 1 : 1;
        state.products.push({
          id: newId, category: cat, name: nom,
          price: isNaN(price) ? 0 : price,
          cost: isNaN(cost) ? 0 : cost,
          mult: 1,
          stockBarra: isNaN(sb) ? 0 : sb,
          stockAlm: isNaN(sa) ? 0 : sa,
          minBarra: isNaN(minB) ? 5 : minB
        });
        creados++;
      }
    }
    state.products = normalizarReglasProductos(state.products);
    saveState();
    renderCatalogoProductos();
    renderInventario();
    event.target.value = "";
    mostrarAviso("Importación masiva completada", `Productos actualizados: ${actualizados} · Productos nuevos creados: ${creados}.`, "", "ok");
  };
  reader.readAsText(file, "UTF-8");
}

// ============================================================================
// NÓMINA, FONDO SERVICIO 10% (v17h/v17i/v18) Y PROPINAS MANUALES (v11)
// ============================================================================
function switchNomSub(sub, btn) {
  document.querySelectorAll("#view-nomina .sub-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  ["pagar", "servicio10", "propinas_ind", "empleados"].forEach(s => document.getElementById(`nom-sub-${s}`).style.display = s === sub ? "block" : "none");
  if (sub === "pagar") renderCalculoNomina();
  if (sub === "servicio10") renderFondoServicio10();
  if (sub === "propinas_ind") renderPropinasIndividuales();
  if (sub === "empleados") renderEmpleadosNomina();
}

function initNominaTab() {
  document.getElementById("nom-emp-sel").innerHTML = state.empleados.map(e => `<option value="${e.id}">${e.nombre} (${e.area})</option>`).join("");
  if (!document.getElementById("nom-desde").value) { document.getElementById("nom-desde").value = state.fecha; document.getElementById("nom-hasta").value = state.fecha; }
  if (!document.getElementById("nom-tasa").value) document.getElementById("nom-tasa").value = state.tasaBCV;
  renderCalculoNomina();
}

function getCalculoNominaActual() {
  const emp = state.empleados.find(e => e.id === parseInt(document.getElementById("nom-emp-sel").value));
  if (!emp) return null;
  const tasa = parseFloat(document.getElementById("nom-tasa").value) || state.tasaBCV;
  const aliases = [emp.nombre.toUpperCase(), ...(emp.alias || "").split(",").map(a => a.trim().toUpperCase())];
  const creditos = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito && (aliases.includes((o.responsable || "").toUpperCase()) || aliases.includes((o.cliente || "").toUpperCase())));
  const vales = state.vales.filter(v => v.empId === emp.id && !v.pagado);
  const totCred = creditos.reduce((a, o) => a + (o.descontarManual !== undefined ? o.descontarManual : (calcOrderTotal(o) - calcOrderPaid(o))), 0);
  const totVales = vales.reduce((a, v) => a + v.monto, 0);
  const totalUsd = emp.sueldo - totCred - totVales;
  return { emp, tasa, sueldo: emp.sueldo, creditos, vales, totCred, totVales, totalUsd, totalBs: totalUsd * tasa };
}

function renderCalculoNomina() {
  const c = getCalculoNominaActual(); if (!c) return;
  document.getElementById("nom-kpis").innerHTML = `
    <div class="kpi-card"><div class="kpi-title">Sueldo Semanal</div><div class="kpi-val">$${c.sueldo.toFixed(2)}</div><div class="kpi-sub">Bs ${(c.sueldo * c.tasa).toFixed(2)}</div></div>
    <div class="kpi-card" style="border-left-color:var(--danger);"><div class="kpi-title">− Créditos</div><div class="kpi-val" style="color:var(--danger);">-$${c.totCred.toFixed(2)}</div></div>
    <div class="kpi-card" style="border-left-color:var(--danger);"><div class="kpi-title">− Vales</div><div class="kpi-val" style="color:var(--danger);">-$${c.totVales.toFixed(2)}</div></div>
    <div class="kpi-card" style="border-left-color:var(--gold);"><div class="kpi-title">Neto a Pagar</div><div class="kpi-val" style="color:${c.totalUsd < 0 ? 'var(--danger)' : 'var(--gold-hi)'};">$${c.totalUsd.toFixed(2)}</div><div class="kpi-sub">Bs ${c.totalBs.toFixed(2)}</div></div>
  `;
  document.getElementById("nom-creditos-lista").innerHTML = c.creditos.map(o => `<div style="display:flex; justify-content:space-between; font-size:12px; padding:4px 0; border-bottom:1px solid var(--hairline);"><span>Cuenta #${o.id} (${o.fecha})</span><strong>Descuenta: $${(o.descontarManual !== undefined ? o.descontarManual : (calcOrderTotal(o) - calcOrderPaid(o))).toFixed(2)}</strong></div>`).join("") || `<p style="color:var(--muted); font-size:12px;">Sin créditos.</p>`;
  document.getElementById("nom-vales-lista").innerHTML = c.vales.map(v => `<div style="display:flex; justify-content:space-between; font-size:12px; padding:4px 0; border-bottom:1px solid var(--hairline);"><span>${v.fecha} · ${v.nota}</span><strong>-$${v.monto.toFixed(2)}</strong></div>`).join("") || `<p style="color:var(--muted); font-size:12px;">Sin vales.</p>`;

  document.getElementById("nom-historial").innerHTML = state.nominaPagos.length ? state.nominaPagos.map(p => `
    <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; padding:6px 0; border-bottom:1px solid var(--hairline);">
      <span>Recibo <strong>#${p.id}</strong> · <strong>${p.empleado}</strong> (${p.fecha}) · <strong>$${Number(p.totalUsd).toFixed(2)}</strong> (Bs ${Number(p.totalBs).toFixed(2)})</span>
      <button class="btn btn-sm btn-gold" onclick="imprimirReciboNomina(${p.id})">🖨️ Ver / Imprimir</button>
    </div>`).join("") : `<p style="color:var(--muted); font-size:12px;">Sin recibos aún.</p>`;
}

function imprimirReciboNomina(reciboId) {
  const r = state.nominaPagos.find(x => x.id === reciboId);
  if (!r) return;
  const sueldo = r.sueldo !== undefined ? r.sueldo : r.totalUsd;
  const cred = r.creditos || 0;
  const vales = r.vales || 0;
  const tasa = r.tasa || state.tasaBCV;
  const txt = [
    "        COUNTRY POOL",
    "     RECIBO DE PAGO NÓMINA",
    "--------------------------------",
    `Recibo N°: #${r.id}`,
    `Fecha Pago: ${r.fecha}`,
    `Empleado: ${r.empleado}`,
    ...(r.desde && r.hasta ? [`Período: ${r.desde} al ${r.hasta}`] : []),
    "--------------------------------",
    `SUELDO BASE:           $${Number(sueldo).toFixed(2)}`,
    `(-) CRÉDITOS DESC.:   -$${Number(cred).toFixed(2)}`,
    `(-) VALES DESC.:      -$${Number(vales).toFixed(2)}`,
    "--------------------------------",
    `NETO PAGADO USD:       $${Number(r.totalUsd).toFixed(2)}`,
    `TASA APLICADA:      Bs ${Number(tasa).toFixed(2)}`,
    `NETO PAGADO BS:     Bs ${Number(r.totalBs).toFixed(2)}`,
    "--------------------------------",
    "Firma Empleado: ________________",
    "Firma Autorizado: ______________"
  ].join("\n");
  document.getElementById("ticket-contenido").textContent = txt;
  openModal("modal-ticket");
}

function repartirMontoGeneralNomina() {
  const c = getCalculoNominaActual();
  if (!c || !c.creditos.length) return mostrarAviso("Sin créditos vinculados", "Este empleado no tiene cuentas por cobrar pendientes.", "", "info");
  const max = c.creditos.reduce((a, o) => a + (calcOrderTotal(o) - calcOrderPaid(o)), 0);

  pedirDatoModal({
    titulo: `💲 Descuento Parcial de Créditos · ${c.emp.nombre}`,
    descripcion: `Deuda total en créditos: $${max.toFixed(2)}.\nIngresa el monto general ($) que deseas descontar en este pago:`,
    valorInicial: Math.min(c.sueldo, max).toFixed(2),
    tipo: "number",
    textoBoton: "Aplicar Descuento",
    onConfirmar: (val) => {
      let resto = parseFloat(val);
      if (isNaN(resto) || resto < 0 || resto > max) {
        return mostrarAviso("Monto inválido", `El descuento debe estar entre $0.00 y $${max.toFixed(2)}.`, "", "warn");
      }
      c.creditos.forEach(o => {
        const s = calcOrderTotal(o) - calcOrderPaid(o);
        const t = Math.min(s, resto);
        o.descontarManual = +t.toFixed(2);
        resto = +(resto - t).toFixed(2);
      });
      renderCalculoNomina();
    }
  });
}

function agregarValeNomina() {
  const empId = parseInt(document.getElementById("nom-emp-sel").value), monto = parseFloat(document.getElementById("vale-monto").value) || 0;
  if (monto <= 0) return mostrarAviso("Monto de vale inválido", "Ingresa un monto mayor a $0.00 para registrar el adelanto.", "", "warn");
  state.vales.push({ id: Date.now(), empId, fecha: state.fecha, monto, nota: document.getElementById("vale-nota").value.trim(), pagado: false });
  saveState(); document.getElementById("vale-monto").value = ""; document.getElementById("vale-nota").value = ""; renderCalculoNomina();
}

function procesarPagoNomina() {
  const c = getCalculoNominaActual();
  if (!c || c.totalUsd < 0) {
    return mostrarAviso("El neto a pagar es negativo", "Los descuentos de créditos y vales superan el sueldo semanal.", "Usa el botón '💲 Monto General...' para abonar solo una parte de los créditos y dejar saldo positivo.", "err");
  }
  const pagoId = state.nominaPagos.length ? Math.max(...state.nominaPagos.map(x => x.id)) + 1 : 1;
  const desde = document.getElementById("nom-desde").value;
  const hasta = document.getElementById("nom-hasta").value;

  c.creditos.forEach(o => {
    const desc = o.descontarManual !== undefined ? o.descontarManual : (calcOrderTotal(o) - calcOrderPaid(o));
    if (desc > 0) {
      o.payments.push({ code: "EFECTIVO_USD", label: "💵 Descuento Nómina ($)", cur: "USD", amount: desc, tasa: c.tasa, ref: `NÓMINA #${pagoId}` });
      if (calcOrderTotal(o) - calcOrderPaid(o) <= 0.01) o.status = "PAGADA";
    }
    delete o.descontarManual;
  });
  c.vales.forEach(v => v.pagado = true);

  state.gastos.unshift({ id: Date.now(), fecha: state.fecha, cat: "NOMINA", desc: `Nómina ${c.emp.nombre} #${pagoId}`, monto: c.sueldo, tasa: c.tasa, estado: "PAGADA" });
  state.nominaPagos.unshift({
    id: pagoId, fecha: state.fecha, desde, hasta, empleado: c.emp.nombre,
    sueldo: c.sueldo, creditos: c.totCred, vales: c.totVales,
    totalUsd: c.totalUsd, tasa: c.tasa, totalBs: c.totalBs
  });
  saveState();
  renderCalculoNomina();
  imprimirReciboNomina(pagoId);
}

// ============================================================================
// FONDO COMÚN 10% (v17h / v17i / v18: Rango de fechas, Venta del día, Reparto Nómina)
// ============================================================================
let srv10Desde = null;
let srv10Hasta = null;

function setRangoServicio10(preset) {
  const hoy = new Date(state.fecha + "T12:00:00");
  let d0 = new Date(hoy);
  let d1 = new Date(hoy);
  if (preset === "semana") {
    d0.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
  } else if (preset === "mes") {
    d0.setDate(1);
  } else if (preset === "todo") {
    d0 = new Date("2020-01-01T12:00:00");
  }
  srv10Desde = d0.toISOString().slice(0, 10);
  srv10Hasta = d1.toISOString().slice(0, 10);
  renderFondoServicio10();
}

function consultarRangoServicio10() {
  const d = document.getElementById("srv10-desde-inp")?.value;
  const h = document.getElementById("srv10-hasta-inp")?.value || d;
  if (!d) return;
  srv10Desde = d <= h ? d : h;
  srv10Hasta = d <= h ? h : d;
  renderFondoServicio10();
}

function repartirIgualCentavos(monto, n) {
  if (n <= 0) return [];
  const tot = +(Number(monto || 0).toFixed(2));
  const parte = +(tot / n).toFixed(2);
  const arr = Array(n - 1).fill(parte);
  arr.push(+(tot - parte * (n - 1)).toFixed(2));
  return arr;
}

function renderFondoServicio10() {
  if (!srv10Desde || !srv10Hasta) {
    const hoy = new Date(state.fecha + "T12:00:00");
    const lunes = new Date(hoy);
    lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
    srv10Desde = lunes.toISOString().slice(0, 10);
    srv10Hasta = state.fecha;
  }
  if (!Array.isArray(state.fondo10Pagos)) state.fondo10Pagos = [];

  const todasConServicio = state.orders.filter(o => o.status === "PAGADA" && (o.servicioCobradoUsd || 0) > 0);
  const pendGlobal = todasConServicio.filter(o => !o.servicioPagado);
  const pendEnRango = pendGlobal.filter(o => o.fecha >= srv10Desde && o.fecha <= srv10Hasta);
  const fueraDeRango = pendGlobal.length - pendEnRango.length;

  const totPendRangoUsd = pendEnRango.reduce((a, o) => a + o.servicioCobradoUsd, 0);
  const totPendGlobalUsd = pendGlobal.reduce((a, o) => a + o.servicioCobradoUsd, 0);

  // Agrupar por mesero (referencia de quién lo cobró en el rango)
  const porMesero = {};
  pendEnRango.forEach(o => {
    const m = (o.mesero || "(Sin mesero)").trim();
    if (!porMesero[m]) porMesero[m] = { mesero: m, n: 0, usd: 0 };
    porMesero[m].n += 1;
    porMesero[m].usd += o.servicioCobradoUsd;
  });
  const meserosArr = Object.values(porMesero).sort((a, b) => b.usd - a.usd);

  // Historial por día en el rango (con Venta del día facturada)
  const ventasPorDia = {};
  state.orders.filter(o => o.status === "PAGADA" && o.fecha >= srv10Desde && o.fecha <= srv10Hasta).forEach(o => {
    ventasPorDia[o.fecha] = (ventasPorDia[o.fecha] || 0) + calcOrderTotal(o);
  });

  const porDia = {};
  todasConServicio.filter(o => o.fecha >= srv10Desde && o.fecha <= srv10Hasta).forEach(o => {
    const f = o.fecha;
    const tasaDia = o.servicioTasa || state.tasaBCV;
    if (!porDia[f]) porDia[f] = { fecha: f, n: 0, usd: 0, tasa: tasaDia, eqBs: 0, pagadas: 0, ventaUsd: ventasPorDia[f] || 0 };
    porDia[f].n += 1;
    porDia[f].usd += o.servicioCobradoUsd;
    porDia[f].eqBs += o.servicioCobradoUsd * tasaDia;
    if (o.servicioPagado) porDia[f].pagadas += 1;
  });

  const dias = Object.values(porDia).sort((a, b) => b.fecha.localeCompare(a.fecha));
  window._ultimoHistorialServicio10 = dias;

  const sumVenta = dias.reduce((a, d) => a + d.ventaUsd, 0);
  const sumN = dias.reduce((a, d) => a + d.n, 0);
  const sumUsd = dias.reduce((a, d) => a + d.usd, 0);
  const sumBs = dias.reduce((a, d) => a + d.eqBs, 0);

  const ultPago = state.fondo10Pagos.find(p => !p.anulado);

  document.getElementById("fondo-servicio-detalle").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px; padding:8px; background:var(--card-2); border-radius:8px;">
      <div style="display:flex; gap:4px; flex-wrap:wrap;">
        <button class="btn btn-sm" onclick="setRangoServicio10('hoy')">Hoy</button>
        <button class="btn btn-sm" onclick="setRangoServicio10('semana')">Esta semana</button>
        <button class="btn btn-sm" onclick="setRangoServicio10('mes')">Este mes</button>
        <button class="btn btn-sm" onclick="setRangoServicio10('todo')">Todo</button>
      </div>
      <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <span style="font-size:11px; font-weight:700;">Desde:</span>
        <input type="date" id="srv10-desde-inp" value="${srv10Desde}" style="padding:4px 6px; font-size:12px;">
        <span style="font-size:11px; font-weight:700;">Hasta:</span>
        <input type="date" id="srv10-hasta-inp" value="${srv10Hasta}" style="padding:4px 6px; font-size:12px;">
        <button class="btn btn-sm btn-blue" onclick="consultarRangoServicio10()">🔍 Consultar</button>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding:12px; background:var(--blue-bg); border-radius:10px; margin-bottom:12px;">
      <div>
        <div style="font-size:10px; font-weight:800; color:var(--muted);">PENDIENTE EN EL RANGO (${srv10Desde} → ${srv10Hasta})</div>
        <div style="font-size:24px; font-weight:900; color:var(--blue);">
          $${totPendRangoUsd.toFixed(2)}
          <span style="font-size:13px; color:var(--muted);">· Bs ${(totPendRangoUsd * state.tasaBCV).toFixed(2)} (${pendEnRango.length} cuentas)</span>
        </div>
        ${fueraDeRango > 0 ? `<div style="font-size:11px; color:var(--danger); font-weight:700; margin-top:4px;">⚠️ Hay ${fueraDeRango} cuenta(s) más pendientes fuera de este rango (Total global a liquidar: $${totPendGlobalUsd.toFixed(2)}).</div>` : ''}
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button class="btn btn-sm btn-gold" ${!pendGlobal.length ? 'disabled' : ''} onclick="liquidarFondoServicio10()">💵 Pagar Fondo 10%</button>
        <button class="btn btn-sm btn-green" ${!pendGlobal.length ? 'disabled' : ''} onclick="abrirModalRepartoNomina10()">🤝 Liquidar entre Nómina (reparto igual)</button>
        ${ultPago ? `<button class="btn btn-sm btn-red" onclick="deshacerUltimoPagoFondo10(${ultPago.id})">↩ Deshacer último pago</button>` : ''}
      </div>
    </div>

    ${ultPago ? `
      <div style="padding:8px 10px; background:var(--card-2); border-radius:8px; font-size:12px; margin-bottom:12px;">
        <strong>🧾 Último pago registrado:</strong> ${ultPago.fecha} · <strong>$${Number(ultPago.usd).toFixed(2)}</strong> (Bs ${Number(ultPago.bs).toFixed(2)} a tasa ${ultPago.tasa})
        ${ultPago.desglose && ultPago.desglose.length ? `<div style="margin-top:4px; color:var(--felt); font-weight:700;">🤝 Repartido en partes iguales: ${ultPago.desglose.map(d => `${d.empleado} ($${d.usd.toFixed(2)} / Bs ${d.bs.toFixed(2)})`).join(" · ")}</div>` : ''}
      </div>` : ''}

    ${meserosArr.length ? `
      <div style="margin-bottom:12px;">
        <div style="font-size:11px; font-weight:800; color:var(--gold-hi); margin-bottom:6px;">QUIÉN LO COBRÓ (REFERENCIA EN EL RANGO)</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:8px;">
          ${meserosArr.map(m => `
            <div class="kpi-card" style="padding:8px 10px;">
              <div style="font-weight:800; font-size:12px;">👤 ${m.mesero}</div>
              <div style="font-size:15px; font-weight:900; color:var(--blue);">$${m.usd.toFixed(2)}</div>
              <div style="font-size:10px; color:var(--muted);">${m.n} cuenta(s) · ${totPendRangoUsd > 0 ? Math.round((m.usd / totPendRangoUsd) * 100) : 0}%</div>
            </div>`).join("")}
        </div>
      </div>` : ''}

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
      <strong style="font-size:12px; color:var(--gold-hi);">Historial por día (con Venta del día)</strong>
      ${dias.length ? `<button class="btn btn-sm" onclick="exportarHistorialServicio10CSV()">📤 Exportar CSV</button>` : ''}
    </div>
    <table>
      <thead>
        <tr>
          <th>Fecha</th>
          <th class="text-right">Venta del día</th>
          <th class="text-right">Cuentas</th>
          <th class="text-right">Servicio 10% $</th>
          <th class="text-right">Tasa del día</th>
          <th class="text-right">Equivalente Bs</th>
          <th>Estado</th>
        </tr>
      </thead>
      <tbody>
        ${dias.length ? dias.map(d => {
          const est = d.pagadas === d.n ? "PAGADO" : (d.pagadas === 0 ? "PENDIENTE" : "PARCIAL");
          const badge = est === "PAGADO" ? "tag-ok" : (est === "PENDIENTE" ? "tag-warn" : "tag-blue");
          return `<tr>
            <td><strong>${d.fecha}</strong></td>
            <td class="text-right" style="color:var(--felt); font-weight:700;">$${d.ventaUsd.toFixed(2)}</td>
            <td class="text-right">${d.n}</td>
            <td class="text-right"><strong>$${d.usd.toFixed(2)}</strong></td>
            <td class="text-right">Bs ${d.tasa.toFixed(2)}</td>
            <td class="text-right"><strong>Bs ${d.eqBs.toFixed(2)}</strong></td>
            <td><span class="tag ${badge}">${est}</span></td>
          </tr>`;
        }).join("") : `<tr><td colspan="7" style="text-align:center; color:var(--muted);">Sin servicio 10% registrado en este rango.</td></tr>`}
      </tbody>
      ${dias.length ? `
        <tfoot>
          <tr style="background:var(--card-2); font-weight:900;">
            <td>TOTAL PERIODO</td>
            <td class="text-right">$${sumVenta.toFixed(2)}</td>
            <td class="text-right">${sumN}</td>
            <td class="text-right">$${sumUsd.toFixed(2)}</td>
            <td class="text-right">—</td>
            <td class="text-right">Bs ${sumBs.toFixed(2)}</td>
            <td></td>
          </tr>
        </tfoot>` : ""}
    </table>
  `;
}

function exportarHistorialServicio10CSV() {
  const dias = window._ultimoHistorialServicio10 || [];
  if (!dias.length) return;
  const headers = ["Fecha", "Venta_Dia_USD", "Cuentas", "Servicio_10_USD", "Tasa_Dia", "Equivalente_Bs", "Estado"];
  const rows = dias.map(d => {
    const est = d.pagadas === d.n ? "PAGADO" : (d.pagadas === 0 ? "PENDIENTE" : "PARCIAL");
    return [d.fecha, d.ventaUsd.toFixed(2), d.n, d.usd.toFixed(2), d.tasa.toFixed(2), d.eqBs.toFixed(2), est].join(";");
  });
  const csv = "\uFEFF" + headers.join(";") + "\n" + rows.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `servicio_10_${srv10Desde}_a_${srv10Hasta}.csv`;
  a.click();
}

function liquidarFondoServicio10() {
  const pend = state.orders.filter(o => o.status === "PAGADA" && (o.servicioCobradoUsd || 0) > 0 && !o.servicioPagado);
  if (!pend.length) return mostrarAviso("Sin saldo pendiente", "No hay servicio 10% pendiente por liquidar.", "", "info");
  const totUsd = +(pend.reduce((a, o) => a + o.servicioCobradoUsd, 0).toFixed(2));

  pedirDatoModal({
    titulo: "💵 Pagar Fondo Común 10%",
    descripcion: `Saldo global pendiente: $${totUsd.toFixed(2)} (${pend.length} cuentas).\nConfirma la tasa Bs/$ a la que se liquida:`,
    valorInicial: state.tasaBCV.toFixed(2),
    tipo: "number",
    textoBoton: "Confirmar Pago Fondo 10%",
    onConfirmar: (val) => {
      const tasa = parseFloat(val);
      if (!tasa || tasa <= 0) return;
      const totBs = +(totUsd * tasa).toFixed(2);
      const pagoId = Date.now();
      pend.forEach(o => {
        o.servicioPagado = true;
        o.servicioPagoId = pagoId;
      });
      if (!Array.isArray(state.fondo10Pagos)) state.fondo10Pagos = [];
      state.fondo10Pagos.unshift({
        id: pagoId, fecha: new Date().toLocaleString(), n: pend.length,
        usd: totUsd, bs: totBs, tasa, usuario: currentUser.nombre, desglose: [], anulado: false
      });
      saveState();
      renderFondoServicio10();
      mostrarAviso("Fondo Común 10% pagado", `Se liquidaron $${totUsd.toFixed(2)} (Bs ${totBs.toFixed(2)} a tasa ${tasa.toFixed(2)}).`, "", "ok");
    }
  });
}

function abrirModalRepartoNomina10() {
  const pend = state.orders.filter(o => o.status === "PAGADA" && (o.servicioCobradoUsd || 0) > 0 && !o.servicioPagado);
  if (!pend.length) return mostrarAviso("Sin saldo pendiente", "No hay servicio 10% pendiente por repartir.", "", "info");
  const empleados = state.empleados || [];
  if (!empleados.length) {
    return mostrarAviso("Sin empleados en Nómina", "Agrega empleados activos en la pestaña 'Empleados' antes de repartir el fondo.", "", "warn");
  }

  const totUsd = +(pend.reduce((a, o) => a + o.servicioCobradoUsd, 0).toFixed(2));
  let modal = document.getElementById("modal-reparto-nomina-10");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal-reparto-nomina-10";
    modal.className = "modal-backdrop";
    modal.innerHTML = `<div class="modal-box" style="max-width:520px;"></div>`;
    document.body.appendChild(modal);
  }

  modal.querySelector(".modal-box").innerHTML = `
    <h3 style="margin-bottom:4px;">🤝 Liquidar Fondo 10% entre Nómina</h3>
    <p style="font-size:12px; color:var(--muted); margin-bottom:10px;">
      Se reparte en <strong>${empleados.length} parte(s) iguales</strong> entre todo el personal de Nómina.
    </p>
    <div class="field-grp" style="margin-bottom:10px;">
      <label>¿A qué tasa Bs/$ lo liquidas?</label>
      <input type="number" id="rep10-tasa-inp" step="0.01" value="${state.tasaBCV.toFixed(2)}" oninput="recalcularPreviewReparto10(${totUsd})">
    </div>
    <div id="rep10-total-lbl" class="totals-box" style="margin-bottom:10px; font-weight:900; color:var(--blue);"></div>
    <div id="rep10-lista-empleados" style="max-height:220px; overflow-y:auto; border:1px solid var(--hairline); border-radius:8px; padding:8px; margin-bottom:12px;"></div>
    <div style="display:flex; justify-content:flex-end; gap:8px;">
      <button class="btn" onclick="closeModal('modal-reparto-nomina-10')">Cancelar</button>
      <button class="btn btn-green" onclick="confirmarRepartoNomina10(${totUsd})">✅ Confirmar y Repartir</button>
    </div>
  `;

  recalcularPreviewReparto10(totUsd);
  openModal("modal-reparto-nomina-10");
}

function recalcularPreviewReparto10(totUsd) {
  const tasa = parseFloat(document.getElementById("rep10-tasa-inp")?.value) || 0;
  const empleados = state.empleados || [];
  const totLbl = document.getElementById("rep10-total-lbl");
  const listEl = document.getElementById("rep10-lista-empleados");
  if (!totLbl || !listEl) return;

  if (tasa <= 0) {
    totLbl.textContent = "Escribe una tasa mayor a 0";
    listEl.innerHTML = "";
    return;
  }

  const totBs = +(totUsd * tasa).toFixed(2);
  totLbl.textContent = `Total a repartir: $${totUsd.toFixed(2)}  ·  Bs ${totBs.toFixed(2)}`;

  const partesUsd = repartirIgualCentavos(totUsd, empleados.length);
  const partesBs = repartirIgualCentavos(totBs, empleados.length);

  listEl.innerHTML = empleados.map((emp, idx) => `
    <div style="display:flex; justify-content:space-between; padding:5px 4px; border-bottom:1px solid var(--hairline); font-size:12px;">
      <span><strong>${emp.nombre}</strong> <span style="color:var(--muted);">(${emp.area})</span></span>
      <strong style="color:var(--gold-hi);">$${partesUsd[idx].toFixed(2)} · Bs ${partesBs[idx].toFixed(2)}</strong>
    </div>
  `).join("");
}

function confirmarRepartoNomina10(totUsd) {
  const tasa = parseFloat(document.getElementById("rep10-tasa-inp")?.value) || 0;
  if (tasa <= 0) return mostrarAviso("Tasa inválida", "Ingresa una tasa mayor a 0.", "", "warn");

  const pend = state.orders.filter(o => o.status === "PAGADA" && (o.servicioCobradoUsd || 0) > 0 && !o.servicioPagado);
  const empleados = state.empleados || [];
  if (!pend.length || !empleados.length) return;

  const totBs = +(totUsd * tasa).toFixed(2);
  const partesUsd = repartirIgualCentavos(totUsd, empleados.length);
  const partesBs = repartirIgualCentavos(totBs, empleados.length);
  const desglose = empleados.map((emp, idx) => ({
    empleado: emp.nombre,
    usd: partesUsd[idx],
    bs: partesBs[idx]
  }));

  const pagoId = Date.now();
  pend.forEach(o => {
    o.servicioPagado = true;
    o.servicioPagoId = pagoId;
  });

  if (!Array.isArray(state.fondo10Pagos)) state.fondo10Pagos = [];
  state.fondo10Pagos.unshift({
    id: pagoId,
    fecha: new Date().toLocaleString(),
    n: pend.length,
    usd: totUsd,
    bs: totBs,
    tasa,
    usuario: currentUser.nombre,
    desglose,
    anulado: false
  });

  saveState();
  closeModal("modal-reparto-nomina-10");
  renderFondoServicio10();
  mostrarAviso(
    "Fondo 10% repartido entre Nómina",
    `Se liquidaron $${totUsd.toFixed(2)} (Bs ${totBs.toFixed(2)}) en partes iguales entre ${empleados.length} empleados.`,
    "",
    "ok"
  );
}

function deshacerUltimoPagoFondo10(pagoId) {
  const pagoObj = (state.fondo10Pagos || []).find(p => p.id === pagoId);
  if (!pagoObj || pagoObj.anulado) return;
  confirmarAccionModal({
    titulo: "↩ Deshacer pago del Fondo 10%",
    descripcion: "¿Deseas anular este pago y devolver las cuentas a estado pendiente?",
    textoBoton: "Sí, deshacer pago",
    claseBoton: "btn-red",
    onConfirmar: () => {
      pagoObj.anulado = true;
      state.orders.forEach(o => {
        if (o.servicioPagoId === pagoId) {
          o.servicioPagado = false;
          delete o.servicioPagoId;
        }
      });
      saveState();
      renderFondoServicio10();
      mostrarAviso("Pago deshecho", "Las cuentas del Fondo 10% volvieron a estado pendiente.", "", "info");
    }
  });
}

// ============================================================================
// PROPINAS INDIVIDUALES + PROPINA MANUAL EN CUENTAS CERRADAS (v11)
// ============================================================================
let propIndDesde = null;
let propIndHasta = null;
let propIndMesero = "TODOS";

function setRangoPropinasInd(preset) {
  const hoy = new Date(state.fecha + "T12:00:00");
  let d0 = new Date(hoy);
  let d1 = new Date(hoy);
  if (preset === "semana") d0.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
  else if (preset === "mes") d0.setDate(1);
  else if (preset === "todo") d0 = new Date("2020-01-01T12:00:00");
  propIndDesde = d0.toISOString().slice(0, 10);
  propIndHasta = d1.toISOString().slice(0, 10);
  renderPropinasIndividuales();
}

function consultarRangoPropinasInd() {
  const d = document.getElementById("propind-desde-inp")?.value;
  const h = document.getElementById("propind-hasta-inp")?.value || d;
  propIndMesero = document.getElementById("propind-mesero-sel")?.value || "TODOS";
  if (d) {
    propIndDesde = d <= h ? d : h;
    propIndHasta = d <= h ? h : d;
  }
  renderPropinasIndividuales();
}

function renderPropinasIndividuales() {
  if (!propIndDesde || !propIndHasta) {
    propIndDesde = state.fecha;
    propIndHasta = state.fecha;
  }
  const todas = state.propinasInd || [];
  const meserosUnicos = [...new Set([
    ...(state.users || DEFAULT_USERS).filter(u => u.role === "MESERO").map(u => u.nombre),
    ...todas.map(p => p.mesero).filter(Boolean)
  ])];

  const filtradas = todas.filter(p =>
    p.fecha >= propIndDesde && p.fecha <= propIndHasta &&
    (propIndMesero === "TODOS" || p.mesero === propIndMesero)
  );
  const pend = filtradas.filter(p => !p.pagada);
  const totPend = pend.reduce((a, p) => a + p.montoUsd, 0);

  const difs = (state.sobrantesExplicados || []).filter(s =>
    s.motivo === "DIFERENCIAL" && s.fecha >= propIndDesde && s.fecha <= propIndHasta
  );
  const totDifUsd = difs.reduce((a, d) => a + d.montoUsd, 0);

  document.getElementById("propinas-individuales-detalle").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px; padding:8px; background:var(--card-2); border-radius:8px;">
      <div style="display:flex; gap:4px; flex-wrap:wrap;">
        <button class="btn btn-sm" onclick="setRangoPropinasInd('hoy')">Hoy</button>
        <button class="btn btn-sm" onclick="setRangoPropinasInd('semana')">Esta semana</button>
        <button class="btn btn-sm" onclick="setRangoPropinasInd('mes')">Este mes</button>
        <button class="btn btn-sm" onclick="setRangoPropinasInd('todo')">Todo</button>
      </div>
      <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <select id="propind-mesero-sel" onchange="consultarRangoPropinasInd()" style="padding:4px 6px; font-size:12px;">
          <option value="TODOS">Todos los meseros</option>
          ${meserosUnicos.map(m => `<option value="${m}" ${m === propIndMesero ? 'selected' : ''}>${m}</option>`).join("")}
        </select>
        <input type="date" id="propind-desde-inp" value="${propIndDesde}" style="padding:4px 6px; font-size:12px;">
        <input type="date" id="propind-hasta-inp" value="${propIndHasta}" style="padding:4px 6px; font-size:12px;">
        <button class="btn btn-sm btn-blue" onclick="consultarRangoPropinasInd()">🔍 Consultar</button>
        ${currentUser?.role === "ADMIN" ? `<button class="btn btn-sm btn-gold" onclick="abrirModalPropinaManual()">➕ Agregar propina manual</button>` : ''}
      </div>
    </div>

    <div style="margin-bottom:10px;">
      <div style="font-size:10px; font-weight:800; color:var(--muted);">PROPINAS INDIVIDUALES PENDIENTES DE ENTREGA (${propIndDesde} → ${propIndHasta})</div>
      <div style="font-size:22px; font-weight:900; color:var(--gold-hi);">$${totPend.toFixed(2)} <span style="font-size:12px; color:var(--muted);">(${pend.length} propinas)</span></div>
    </div>

    ${filtradas.length ? `
      <table>
        <thead><tr><th>Fecha</th><th>Cuenta</th><th>Mesero</th><th>Origen</th><th class="text-right">Monto $</th><th class="text-right">Equiv. Bs</th><th>Estado</th><th>Acción</th></tr></thead>
        <tbody>
          ${filtradas.map(p => `
            <tr>
              <td>${p.fecha}</td>
              <td>#${p.orderId}</td>
              <td><strong>${p.mesero}</strong></td>
              <td style="font-size:11px; color:var(--muted);">${p.manual ? 'Manual (Admin)' : 'Sobrante al cobrar'}</td>
              <td class="text-right"><strong>$${p.montoUsd.toFixed(2)}</strong></td>
              <td class="text-right">Bs ${(p.montoUsd * (p.tasa || state.tasaBCV)).toFixed(2)}</td>
              <td><span class="tag ${p.pagada ? 'tag-ok' : 'tag-warn'}">${p.pagada ? 'ENTREGADA' : 'PENDIENTE'}</span></td>
              <td>${!p.pagada ? `<button class="btn btn-sm btn-green" onclick="entregarPropinaIndividual(${p.id})">Entregar</button>` : '✓'}</td>
            </tr>`).join("")}
        </tbody>
      </table>` : `<p style="color:var(--muted); font-size:12px;">Sin propinas individuales en este rango.</p>`}

    ${difs.length ? `
      <div style="margin-top:14px; padding:10px; background:var(--card-2); border-radius:8px;">
        <div style="font-size:11px; font-weight:800; color:var(--blue); margin-bottom:4px;">💱 DIFERENCIAL CAMBIARIO EXPLICADO EN EL RANGO: $${totDifUsd.toFixed(2)} (${difs.length} cuenta(s))</div>
        <div style="font-size:11px; color:var(--muted);">${difs.map(d => `Cuenta #${d.orderId} (${d.fecha}): $${d.montoUsd.toFixed(2)}`).join(" · ")}</div>
      </div>` : ''}
  `;
}

function abrirModalPropinaManual() {
  let modal = document.getElementById("modal-propina-manual");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal-propina-manual";
    modal.className = "modal-backdrop";
    modal.innerHTML = `<div class="modal-box" style="max-width:480px;"></div>`;
    document.body.appendChild(modal);
  }

  const meserosOpts = (state.users || DEFAULT_USERS)
    .filter(u => u.role === "MESERO" || u.role === "ADMIN")
    .map(u => `<option value="${u.nombre}">${u.nombre}</option>`)
    .join("");

  modal.querySelector(".modal-box").innerHTML = `
    <h3 style="margin-bottom:4px;">➕ Agregar Propina Manual (Cuenta Cerrada)</h3>
    <p style="font-size:12px; color:var(--muted); margin-bottom:10px;">
      Para asignar propinas de cuentas ya cerradas que quedaron con sobrante sin declarar.
    </p>
    <div style="display:flex; gap:6px; align-items:flex-end; margin-bottom:10px;">
      <div class="field-grp" style="flex:1;">
        <label>Fecha de la cuenta</label>
        <input type="date" id="pm-fecha-inp" value="${propIndHasta || state.fecha}">
      </div>
      <button class="btn btn-blue" onclick="buscarCuentasParaPropinaManual()">🔍 Buscar cuentas</button>
    </div>
    <div class="field-grp" style="margin-bottom:8px;">
      <label>Cuenta cerrada</label>
      <select id="pm-cuenta-sel" onchange="seleccionarCuentaPropinaManual()"></select>
    </div>
    <div class="field-grp" style="margin-bottom:8px;">
      <label>Mesero que recibe la propina</label>
      <select id="pm-mesero-sel">${meserosOpts}</select>
    </div>
    <div style="display:grid; grid-template-columns:1fr 110px; gap:8px; margin-bottom:10px;">
      <div class="field-grp">
        <label>Monto de la propina</label>
        <input type="number" id="pm-monto-inp" step="0.01" value="0.00">
      </div>
      <div class="field-grp">
        <label>Moneda</label>
        <select id="pm-moneda-sel">
          <option value="USD">$ USD</option>
          <option value="BS">Bs (BCV)</option>
        </select>
      </div>
    </div>
    <div id="pm-info-lbl" style="font-size:11px; color:var(--felt); font-weight:700; margin-bottom:12px;"></div>
    <div style="display:flex; justify-content:flex-end; gap:8px;">
      <button class="btn" onclick="closeModal('modal-propina-manual')">Cancelar</button>
      <button class="btn btn-gold" onclick="confirmarPropinaManual()">✅ Registrar Propina</button>
    </div>
  `;

  openModal("modal-propina-manual");
  buscarCuentasParaPropinaManual();
}

function buscarCuentasParaPropinaManual() {
  const fecha = document.getElementById("pm-fecha-inp")?.value || state.fecha;
  const sel = document.getElementById("pm-cuenta-sel");
  const info = document.getElementById("pm-info-lbl");
  if (!sel) return;

  const conPropinaIds = new Set((state.propinasInd || []).map(p => p.orderId));
  const candidatas = state.orders.filter(o => o.fecha === fecha && o.status === "PAGADA" && !conPropinaIds.has(o.id));

  if (!candidatas.length) {
    sel.innerHTML = `<option value="">-- Sin cuentas cerradas sin propina en esta fecha --</option>`;
    if (info) info.textContent = "Todas las cuentas pagadas de esa fecha ya tienen propina registrada o no hay ventas.";
    return;
  }

  sel.innerHTML = candidatas.map(o => {
    const tot = calcOrderGrandTotal(o);
    const pag = calcOrderPaid(o);
    const sobra = Math.max(0, +(pag - tot).toFixed(2));
    return `<option value="${o.id}" data-mesero="${o.mesero || ''}" data-sobra="${sobra}">#${o.id} · ${o.mesa || 'Barra'} · ${o.cliente || 'General'} · Total $${tot.toFixed(2)}${sobra > 0 ? ` (Sobrante: $${sobra.toFixed(2)})` : ''}</option>`;
  }).join("");

  seleccionarCuentaPropinaManual();
}

function seleccionarCuentaPropinaManual() {
  const sel = document.getElementById("pm-cuenta-sel");
  const opt = sel?.selectedOptions?.[0];
  if (!opt || !opt.value) return;
  const mesero = opt.dataset.mesero;
  const sobra = parseFloat(opt.dataset.sobra) || 0;
  const mSel = document.getElementById("pm-mesero-sel");
  if (mSel && mesero && [...mSel.options].some(o => o.value === mesero)) {
    mSel.value = mesero;
  }
  const inp = document.getElementById("pm-monto-inp");
  const info = document.getElementById("pm-info-lbl");
  if (inp) inp.value = sobra > 0 ? sobra.toFixed(2) : "0.00";
  if (info) {
    info.textContent = sobra > 0
      ? `Sobrante detectado en esta cuenta: $${sobra.toFixed(2)} (sugerido automáticamente).`
      : "Esta cuenta cerró cuadrada; ingresa manualmente el monto de la propina.";
  }
}

function confirmarPropinaManual() {
  const oid = parseInt(document.getElementById("pm-cuenta-sel")?.value);
  if (!oid) return mostrarAviso("Selecciona una cuenta", "Elige una cuenta cerrada de la lista.", "", "warn");
  const ord = state.orders.find(o => o.id === oid);
  if (!ord) return;

  const mesero = document.getElementById("pm-mesero-sel")?.value || ord.mesero || "Sin asignar";
  const moneda = document.getElementById("pm-moneda-sel")?.value || "USD";
  const montoOrig = parseFloat(document.getElementById("pm-monto-inp")?.value) || 0;
  if (montoOrig <= 0) return mostrarAviso("Monto inválido", "Ingresa un monto mayor a 0.", "", "warn");

  const tasa = ord.servicioTasa || state.tasaBCV || 1;
  const montoUsd = moneda === "BS" ? +(montoOrig / tasa).toFixed(2) : montoOrig;

  if (!Array.isArray(state.propinasInd)) state.propinasInd = [];
  state.propinasInd.unshift({
    id: Date.now(),
    fecha: ord.fecha,
    orderId: ord.id,
    mesero,
    motivo: "PROPINA",
    moneda,
    montoOrig,
    montoUsd,
    montoBs: +(montoUsd * tasa).toFixed(2),
    tasa,
    manual: true,
    pagada: false
  });

  saveState();
  closeModal("modal-propina-manual");
  renderPropinasIndividuales();
  mostrarAviso("Propina manual registrada", `Se asignaron $${montoUsd.toFixed(2)} de la cuenta #${ord.id} a ${mesero}.`, "", "ok");
}

function entregarPropinaIndividual(id) {
  const p = (state.propinasInd || []).find(x => x.id === id);
  if (!p) return;
  p.pagada = true;
  saveState();
  renderPropinasIndividuales();
}

function liquidarPropinasIndividuales() {
  const pend = (state.propinasInd || []).filter(p => !p.pagada && p.fecha >= propIndDesde && p.fecha <= propIndHasta && (propIndMesero === "TODOS" || p.mesero === propIndMesero));
  if (!pend.length) return mostrarAviso("Sin propinas pendientes", "No hay propinas pendientes en el filtro actual.", "", "info");
  const tot = pend.reduce((a, p) => a + p.montoUsd, 0);

  confirmarAccionModal({
    titulo: "🪙 Entregar propinas individuales",
    descripcion: `¿Marcar como entregadas las ${pend.length} propinas filtradas por un total de $${tot.toFixed(2)}?`,
    textoBoton: "Sí, marcar entregadas",
    claseBoton: "btn-gold",
    onConfirmar: () => {
      pend.forEach(p => p.pagada = true);
      saveState();
      renderPropinasIndividuales();
      mostrarAviso("Propinas individuales entregadas", `Se entregaron $${tot.toFixed(2)} en propinas directas.`, "", "ok");
    }
  });
}

function renderEmpleadosNomina() {
  document.getElementById("emp-tbody").innerHTML = state.empleados.map(e => `
    <tr>
      <td><strong>${e.nombre}</strong></td>
      <td>${e.area}</td>
      <td class="text-right">$${Number(e.sueldo || 0).toFixed(2)}</td>
      <td>${e.alias || '—'}</td>
      <td>
        <button class="btn btn-sm" onclick="editarEmpleadoNomina(${e.id})">✏️ Editar</button>
      </td>
    </tr>`).join("");
}

function editarEmpleadoNomina(empId) {
  const emp = state.empleados.find(x => x.id === empId);
  if (!emp) return;
  pedirDatoModal({
    titulo: `✏️ Editar Sueldo · ${emp.nombre}`,
    descripcion: `Área: ${emp.area} · Alias créditos: ${emp.alias || 'Ninguno'}\nIngresa el nuevo sueldo semanal ($):`,
    valorInicial: Number(emp.sueldo || 0).toFixed(2),
    tipo: "number",
    textoBoton: "Guardar Sueldo",
    onConfirmar: (val) => {
      const nuevo = parseFloat(val);
      if (isNaN(nuevo) || nuevo < 0) return;
      emp.sueldo = nuevo;
      saveState();
      renderEmpleadosNomina();
      mostrarAviso("Ficha actualizada", `Sueldo de ${emp.nombre} actualizado a $${nuevo.toFixed(2)}.`, "", "ok");
    }
  });
}

function crearEmpleadoNomina() {
  const nombre = document.getElementById("emp-new-nombre").value.trim(), sueldo = parseFloat(document.getElementById("emp-new-sueldo").value) || 0;
  if (!nombre) return mostrarAviso("Falta el nombre", "Escribe el nombre del empleado antes de agregarlo.", "", "warn");
  state.empleados.push({ id: Date.now(), nombre, area: document.getElementById("emp-new-area").value, sueldo, alias: document.getElementById("emp-new-alias").value.trim() });
  saveState(); renderEmpleadosNomina();
}

// ============================================================================
// REPORTES, GASTOS, RESPALDOS (.DB / .JSON) Y CIERRE
// ============================================================================
function initReportesTab() {
  if (!document.getElementById("rep-desde").value) atajoReporte("7dias");
  const meseros = [...new Set(state.orders.map(o => o.mesero).filter(Boolean))];
  document.getElementById("rep-mesero").innerHTML = `<option value="TODOS">Todos</option>` + meseros.map(m => `<option value="${m}">${m}</option>`).join("");
  const cats = [...new Set(state.products.filter(p => p.category !== "COCINA").map(p => p.category))];
  document.getElementById("rep-cat").innerHTML = `<option value="TODAS" selected>Todas</option>` + cats.map(c => `<option value="${c}">${c}</option>`).join("");
  document.getElementById("rep-cat").value = "TODAS";
  renderReportes();
}

function atajoReporte(tipo) {
  const hoy = new Date(state.fecha + "T12:00:00"); let d0 = new Date(hoy), d1 = new Date(hoy);
  if (tipo === "ayer") { d0.setDate(hoy.getDate() - 1); d1.setDate(hoy.getDate() - 1); }
  if (tipo === "semana") d0.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
  if (tipo === "mes") d0.setDate(1);
  if (tipo === "7dias") d0.setDate(hoy.getDate() - 6);
  document.getElementById("rep-desde").value = d0.toISOString().slice(0, 10);
  document.getElementById("rep-hasta").value = d1.toISOString().slice(0, 10);
  renderReportes();
}

function renderReportes() {
  const desde = document.getElementById("rep-desde").value, hasta = document.getElementById("rep-hasta").value;
  const fMesero = document.getElementById("rep-mesero").value, fCat = document.getElementById("rep-cat").value || "TODAS";
  const mon = document.getElementById("rep-moneda").value, tasa = mon === "eur" ? state.tasaEUR : state.tasaBCV;

  const pagadas = state.orders.filter(o => o.status === "PAGADA" && o.fecha >= desde && o.fecha <= hasta && (fMesero === "TODOS" || o.mesero === fMesero));
  let ventas = 0, billarUsd = 0; const porDia = {}, porProd = {}, porCat = {};
  pagadas.forEach(o => {
    porDia[o.fecha] = porDia[o.fecha] || 0;
    o.items.forEach(it => {
      const p = state.products.find(x => x.id === it.pid);
      const cat = p ? p.category : (it.pid === 999 ? "BILLAR" : "OTROS");
      if (fCat !== "TODAS" && cat !== fCat) return;
      const m = it.qty * it.price; ventas += m; porDia[o.fecha] += m;
      if (cat === "BILLAR") billarUsd += m;
      porCat[cat] = (porCat[cat] || 0) + m;
      porProd[it.name] = porProd[it.name] || { qty: 0, total: 0 };
      porProd[it.name].qty += it.qty; porProd[it.name].total += m;
    });
  });

  const gastos = state.gastos.filter(g => g.fecha >= desde && g.fecha <= hasta).reduce((a, g) => a + g.monto, 0);
  const creditos = state.orders.filter(o => o.status === "ABIERTA" && o.esCredito);
  const porCobrar = creditos.reduce((a, o) => a + Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)), 0);
  const fmtBsSub = (usd) => mon === "usd" ? "" : `Bs ${(usd * tasa).toFixed(2)} (${mon.toUpperCase()})`;

  document.getElementById("rep-kpis").innerHTML = `
    <div class="kpi-card"><div class="kpi-title">Ventas Pagadas</div><div class="kpi-val">$${ventas.toFixed(2)}</div><div class="kpi-sub">${fmtBsSub(ventas)}</div></div>
    <div class="kpi-card" style="border-left-color:var(--blue);"><div class="kpi-title">Cuentas</div><div class="kpi-val">${pagadas.length}</div><div class="kpi-sub">Ticket: $${pagadas.length ? (ventas / pagadas.length).toFixed(2) : '0.00'}</div></div>
    <div class="kpi-card" style="border-left-color:var(--felt);"><div class="kpi-title">Billar</div><div class="kpi-val">$${billarUsd.toFixed(2)}</div><div class="kpi-sub">${fmtBsSub(billarUsd)}</div></div>
    <div class="kpi-card" style="border-left-color:var(--danger);"><div class="kpi-title">Gastos Rango</div><div class="kpi-val">$${gastos.toFixed(2)}</div><div class="kpi-sub">Margen: ${ventas > 0 ? (((ventas - gastos) / ventas) * 100).toFixed(1) : 0}%</div></div>
    <div class="kpi-card" style="border-left-color:var(--warn);"><div class="kpi-title">Por Cobrar</div><div class="kpi-val">$${porCobrar.toFixed(2)}</div><div class="kpi-sub">${creditos.length} cuentas</div></div>
  `;

  const diasArr = Object.entries(porDia).sort((a, b) => a[0].localeCompare(b[0]));
  const maxDia = diasArr.length ? Math.max(...diasArr.map(x => x[1])) : 1;
  document.getElementById("rep-chart-dias").innerHTML = diasArr.length ? diasArr.map(([f, v]) => `<div class="bar-row"><div style="width:85px;">${f}</div><div class="bar-track"><div class="bar-fill" style="width:${(v / maxDia) * 100}%;"></div></div><div style="width:70px; text-align:right; font-weight:800;">$${v.toFixed(2)}</div></div>`).join("") : `<p style="color:var(--muted); font-size:12px;">Sin datos en este rango.</p>`;

  const topArr = Object.entries(porProd).sort((a, b) => b[1].qty - a[1].qty).slice(0, 7);
  const maxTop = topArr.length ? topArr[0][1].qty : 1;
  document.getElementById("rep-top-prods").innerHTML = topArr.length ? topArr.map(([nom, d]) => `<div class="bar-row"><div style="width:120px; font-weight:700;">${nom}</div><div class="bar-track"><div class="bar-fill" style="width:${(d.qty / maxTop) * 100}%; background:var(--felt-hi);"></div></div><div style="width:80px; text-align:right;">${d.qty} u.</div></div>`).join("") : `<p style="color:var(--muted); font-size:12px;">Sin ventas en este rango.</p>`;

  const catArr = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const colors = ["#b8842f", "#1f6b4a", "#2f5f9e", "#b23b2e", "#7a5fa0", "#e08a1f"];
  let accPct = 0;
  const grad = catArr.map(([c, v], i) => { const pct = ventas > 0 ? (v / ventas) * 100 : 0; const seg = `${colors[i % colors.length]} ${accPct}% ${accPct + pct}%`; accPct += pct; return seg; }).join(", ");
  document.getElementById("rep-donut-box").innerHTML = catArr.length ? `<div class="donut-ring" style="background: conic-gradient(${grad});"><div class="donut-hole">$${ventas.toFixed(0)}<span style="font-size:10px; color:var(--muted);">TOTAL</span></div></div><div style="flex:1;">${catArr.map(([c, v], i) => `<div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;"><span><b style="color:${colors[i % colors.length]};">■</b> ${c}</span><strong>$${v.toFixed(2)}</strong></div>`).join("")}</div>` : `<p style="color:var(--muted); font-size:12px;">Sin datos.</p>`;

  let b07 = 0, b815 = 0, b15 = 0; const hoyMs = new Date(state.fecha + "T12:00:00").getTime();
  creditos.forEach(o => { const dias = Math.max(0, Math.floor((hoyMs - new Date(o.fecha + "T12:00:00").getTime()) / 86400000)); const s = Math.max(0, calcOrderTotal(o) - calcOrderPaid(o)); if (dias <= 7) b07 += s; else if (dias <= 15) b815 += s; else b15 += s; });
  document.getElementById("rep-buckets").innerHTML = `<div style="background:var(--ok-bg); color:var(--felt); padding:8px; border-radius:8px;"><strong>0-7 d</strong><div>$${b07.toFixed(2)}</div></div><div style="background:var(--warn-bg); color:var(--gold-hi); padding:8px; border-radius:8px;"><strong>8-15 d</strong><div>$${b815.toFixed(2)}</div></div><div style="background:var(--bad-bg); color:var(--danger); padding:8px; border-radius:8px;"><strong>+15 d</strong><div>$${b15.toFixed(2)}</div></div>`;
}

function exportarReporteCSV() {
  const desde = document.getElementById("rep-desde").value, hasta = document.getElementById("rep-hasta").value;
  const pagadas = state.orders.filter(o => o.status === "PAGADA" && o.fecha >= desde && o.fecha <= hasta);
  let csv = "Cuenta,Fecha,Mesa,Cliente,Mesero,Total USD\n" + pagadas.map(o => `${o.id},${o.fecha},${o.mesa},${o.cliente},${o.mesero},${calcOrderTotal(o).toFixed(2)}`).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `reporte_${desde}_a_${hasta}.csv`; a.click();
}

function registrarGasto() {
  const cat = document.getElementById("gasto-cat").value, desc = document.getElementById("gasto-desc").value.trim(), monto = parseFloat(document.getElementById("gasto-monto").value) || 0, estado = document.getElementById("gasto-estado").value;
  if (monto <= 0) return mostrarAviso("Monto de gasto inválido", "Ingresa un monto mayor a $0.00 para registrar el egreso.", "", "warn");
  const tasaAplicar = cat === "ALQUILER" ? (state.tasaEUR || state.tasaBCV) : state.tasaBCV;
  state.gastos.unshift({ id: Date.now(), fecha: state.fecha, cat, desc, monto, tasa: tasaAplicar, estado });
  saveState(); document.getElementById("gasto-desc").value = ""; document.getElementById("gasto-monto").value = ""; renderGastos();
}
function renderGastos() {
  document.getElementById("gastos-tbody").innerHTML = state.gastos.map(g => `<tr>
    <td>${g.fecha}</td>
    <td><strong>${g.cat || g.categoria}</strong> ${g.esAutomatico ? '<span class="tag tag-blue">AUTO LUNES</span>' : ''}</td>
    <td>${g.desc || g.descripcion || '—'}</td>
    <td class="text-right">$${Number(g.monto).toFixed(2)}</td>
    <td class="text-right">Bs ${(Number(g.monto) * Number(g.tasa || state.tasaBCV)).toFixed(2)}</td>
    <td><span class="tag ${g.estado === 'PAGADA' ? 'tag-ok' : 'tag-warn'}">${g.estado}</span></td>
    <td>${g.estado === 'PENDIENTE' ? `<button class="btn btn-sm btn-green" onclick="state.gastos.find(x=>x.id===${g.id}).estado='PAGADA'; saveState(); renderGastos();">Pagar</button>` : '✓'}</td>
  </tr>`).join("") || `<tr><td colspan="7" style="text-align:center; color:var(--muted);">Sin gastos</td></tr>`;
}

// RESPALDOS JSON + CARPETA DIRECTA GOOGLE DRIVE (IndexedDB + File System Access API)
const DB_DRIVE_NAME = "CountryPoolDriveDB";
const DB_DRIVE_STORE = "handles";

function abrirDBDrive() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_DRIVE_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(DB_DRIVE_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function guardarHandleCarpetaDrive(handle) {
  const db = await abrirDBDrive();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_DRIVE_STORE, "readwrite");
    tx.objectStore(DB_DRIVE_STORE).put(handle, "carpeta_drive");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function obtenerHandleCarpetaDrive() {
  try {
    const db = await abrirDBDrive();
    return new Promise((resolve) => {
      const tx = db.transaction(DB_DRIVE_STORE, "readonly");
      const req = tx.objectStore(DB_DRIVE_STORE).get("carpeta_drive");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function quitarCarpetaDrive() {
  const db = await abrirDBDrive();
  const tx = db.transaction(DB_DRIVE_STORE, "readwrite");
  tx.objectStore(DB_DRIVE_STORE).delete("carpeta_drive");
  localStorage.removeItem("countrypool_drive_folder_name");
  actualizarEstadoCarpetaDriveUI();
  mostrarAviso("Carpeta desvinculada", "Los respaldos volverán a guardarse en la carpeta de Descargas del navegador.", "", "info");
}

async function actualizarEstadoCarpetaDriveUI() {
  const badge = document.getElementById("carpeta-drive-badge");
  const btnQuitar = document.getElementById("btn-quitar-drive");
  if (!badge) return;
  const nombre = localStorage.getItem("countrypool_drive_folder_name");
  const handle = await obtenerHandleCarpetaDrive();
  if (handle && nombre) {
    badge.className = "tag tag-ok";
    badge.textContent = `📁 Drive: ${nombre}`;
    if (btnQuitar) btnQuitar.style.display = "inline-flex";
  } else {
    badge.className = "tag tag-warn";
    badge.textContent = "Carpeta Drive: No vinculada";
    if (btnQuitar) btnQuitar.style.display = "none";
  }
}

async function elegirCarpetaDrive() {
  if (!window.showDirectoryPicker) {
    return mostrarAviso(
      "Navegador no compatible",
      "Este navegador no permite vincular carpetas locales directamente.",
      "Usa Google Chrome o Microsoft Edge actualizado, o configura la carpeta de Descargas del navegador apuntando a tu Google Drive.",
      "warn"
    );
  }
  try {
    const dirHandle = await window.showDirectoryPicker({ mode: "readwrite" });
    await guardarHandleCarpetaDrive(dirHandle);
    localStorage.setItem("countrypool_drive_folder_name", dirHandle.name);
    await actualizarEstadoCarpetaDriveUI();
    mostrarAviso(
      `Carpeta "${dirHandle.name}" vinculada`,
      "A partir de ahora, al guardar respaldo o cerrar el día, el archivo se escribirá directamente en esa carpeta de Google Drive.",
      "Si el navegador te pide confirmar permiso de escritura la primera vez, pulsa 'Permitir' o 'Guardar cambios'.",
      "ok"
    );
  } catch (err) {
    if (err?.name === "AbortError") return;
    mostrarAviso(
      "No se pudo vincular la carpeta",
      "Por seguridad del navegador, elegir carpetas directas requiere abrir la web desde un servidor local (http://localhost) y no como archivo suelto (file://).",
      "Si abres index.html con doble clic (file://), configura la ruta de Descargas de Chrome apuntando a tu carpeta de Google Drive.",
      "warn"
    );
  }
}

async function descargarRespaldoJSON(silencioso = false) {
  const payload = {
    app: "CountryPool_Web",
    exportadoEn: new Date().toISOString(),
    fechaNegocio: state.fecha,
    state
  };
  const jsonStr = JSON.stringify(payload, null, 2);
  const fileName = `Respaldo_CountryPool_${state.fecha}_${new Date().toTimeString().slice(0, 5).replace(":", "-")}.json`;

  let guardadoEnDrive = false;
  let nombreCarpeta = localStorage.getItem("countrypool_drive_folder_name") || "Google Drive";

  try {
    const dirHandle = await obtenerHandleCarpetaDrive();
    if (dirHandle) {
      let perm = await dirHandle.queryPermission({ mode: "readwrite" });
      if (perm !== "granted") {
        perm = await dirHandle.requestPermission({ mode: "readwrite" });
      }
      if (perm === "granted") {
        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(jsonStr);
        await writable.close();
        guardadoEnDrive = true;
      }
    }
  } catch {
    guardadoEnDrive = false;
  }

  if (!guardadoEnDrive) {
    const blob = new Blob([jsonStr], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
  }

  const marcaTiempo = `${new Date().toLocaleString()} (${guardadoEnDrive ? "📁 " + nombreCarpeta : "💾 Descargas"})`;
  localStorage.setItem("countrypool_ultimo_respaldo", marcaTiempo);
  const lbl = document.getElementById("ultimo-respaldo-lbl");
  if (lbl) lbl.textContent = `Último respaldo: ${marcaTiempo}`;

  if (!silencioso) {
    mostrarAviso(
      guardadoEnDrive ? `Respaldo guardado en "${nombreCarpeta}"` : "Respaldo descargado",
      guardadoEnDrive
        ? `El archivo ${fileName} se escribió directamente en tu carpeta sincronizada de Google Drive.`
        : `Se descargó ${fileName} en la carpeta de Descargas de tu navegador.`,
      guardadoEnDrive ? "" : "Vincula tu carpeta con '📁 Elegir Carpeta Drive' para guardarlo directo en la nube.",
      "ok"
    );
  }
}

async function restaurarRespaldoJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = "";

  const aplicarRestauracion = (nuevoState, etiquetaFecha = "") => {
    if (!nuevoState || (!nuevoState.products && !nuevoState.orders)) {
      return mostrarAviso(
        "Archivo de respaldo inválido",
        "El archivo seleccionado no contiene tablas de productos u órdenes reconocibles.",
        "Verifica que sea un respaldo generado por Country Pool.",
        "err"
      );
    }
    confirmarAccionModal({
      titulo: "📂 Restaurar copia de seguridad",
      descripcion: `¿Restaurar el respaldo ${etiquetaFecha ? `del día ${etiquetaFecha}` : `(${file.name})`} (${(nuevoState.products || []).length} productos, ${(nuevoState.orders || []).length} cuentas)? Esto reemplazará los datos actuales del navegador.`,
      textoBoton: "Sí, restaurar respaldo",
      claseBoton: "btn-blue",
      onConfirmar: () => {
        state = Object.assign(JSON.parse(JSON.stringify(state)), nuevoState);
        if (typeof normalizarReglasProductos === "function" && Array.isArray(state.products)) {
          state.products = normalizarReglasProductos(state.products);
        }
        saveState();
        mostrarAviso(
          "Respaldo restaurado",
          "Todos los datos se recuperaron correctamente.",
          "La página se recargará ahora para aplicar los cambios.",
          "ok"
        );
        setTimeout(() => location.reload(), 1200);
      }
    });
  };

  try {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const header = new TextDecoder("utf-8").decode(bytes.slice(0, 15));

    if (header.startsWith("SQLite format 3")) {
      if (typeof initSqlJs === "undefined") {
        await new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js";
          s.onload = resolve;
          s.onerror = () => reject(new Error("No se pudo cargar el motor SQLite."));
          document.head.appendChild(s);
        });
      }

      const SQL = await initSqlJs({
        locateFile: f => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${f}`
      });
      const db = new SQL.Database(bytes);

      const leerTabla = (nombre) => {
        try {
          const q = db.exec(`SELECT * FROM "${nombre}"`);
          if (!q.length) return [];
          const cols = q[0].columns;
          return q[0].values.map(row => {
            const obj = {};
            cols.forEach((c, idx) => { obj[c] = row[idx]; });
            return obj;
          });
        } catch {
          return [];
        }
      };

      const tDays = leerTabla("days");
      const tProducts = leerTabla("products");
      const tOrders = leerTabla("orders");
      const tOrderItems = leerTabla("order_items");
      const tPayments = leerTabla("payments");
      const tUsers = leerTabla("users");
      const tSettings = leerTabla("settings");
      const tExpenses = leerTabla("gastos").length ? leerTabla("gastos") : leerTabla("expenses");

      if (!tProducts.length && !tOrders.length) {
        const resT = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
        const nombres = resT.length ? resT[0].values.map(r => r[0]).join(", ") : "ninguna";
        return mostrarAviso(
          "Estructura .db no reconocida",
          `Tablas encontradas: ${nombres}.`,
          "Envía captura de este aviso para revisar los nombres exactos.",
          "warn"
        );
      }

      const nuevoState = JSON.parse(JSON.stringify(state));

      const daysById = {};
      tDays.forEach(d => { daysById[d.id] = d; });
      if (tDays.length) {
        const ultimoDia = [...tDays].sort((a, b) => String(a.the_date || "").localeCompare(String(b.the_date || ""))).pop();
        if (ultimoDia?.the_date) nuevoState.fecha = ultimoDia.the_date;
        if (Number(ultimoDia?.exchange_rate) > 0) nuevoState.tasaBCV = Number(ultimoDia.exchange_rate);
        if (Number(ultimoDia?.exchange_rate_eur) > 0) nuevoState.tasaEUR = Number(ultimoDia.exchange_rate_eur);
      }

      const prodLookup = {};
      tProducts.forEach(p => { prodLookup[p.id] = p; });
      if (tProducts.length) {
        nuevoState.products = tProducts
          .filter(p => p.active === undefined || p.active === null || Number(p.active) !== 0)
          .map(p => ({
            id: p.id,
            category: p.category || "GENERAL",
            name: p.name || "Producto",
            price: Number(p.price || 0),
            cost: Number(p.cost || 0),
            stockBarra: p.stock !== null && p.stock !== undefined ? Number(p.stock) : 0,
            stockAlmacen: Number(p.stock_almacen || 0),
            mult: Number(p.multiplier || p.mult || 1),
            baseId: p.base_product_id || p.base_id || null,
            noStock: p.stock === null || p.stock === undefined
          }));
      }

      const itemsByOrder = {};
      tOrderItems.forEach(it => {
        const oid = it.order_id;
        if (!itemsByOrder[oid]) itemsByOrder[oid] = [];
        const prod = prodLookup[it.product_id];
        itemsByOrder[oid].push({
          pid: it.product_id,
          name: it.product_name || prod?.name || `Producto #${it.product_id}`,
          qty: Number(it.quantity ?? it.qty ?? 1),
          price: Number(it.unit_price ?? it.price ?? 0)
        });
      });

      const labelsPago = {
        EFECTIVO_USD: "Efectivo ($)",
        ZELLE: "Zelle ($)",
        USDT_ZELLE_USD: "USDT / Zelle ($)",
        EFECTIVO_BS: "Efectivo (Bs)",
        PAGO_MOVIL: "Pago Móvil (Bs)",
        PAGO_MOVIL_BS: "Pago Móvil (Bs)",
        PUNTO: "Punto de Venta (Bs)",
        PUNTO_VENTA_BS: "Punto de Venta (Bs)",
        TRANSFERENCIA: "Transferencia (Bs)",
        TDC_BS: "Tarjeta Crédito (Bs)",
        TARJETA_CREDITO_BS: "Tarjeta Crédito (Bs)"
      };
      const metodosBs = new Set(["EFECTIVO_BS", "PAGO_MOVIL", "PAGO_MOVIL_BS", "PUNTO", "PUNTO_VENTA_BS", "TRANSFERENCIA", "TDC_BS", "TARJETA_CREDITO_BS"]);
      const paymentsByOrder = {};
      tPayments.forEach(p => {
        const oid = p.order_id;
        if (!paymentsByOrder[oid]) paymentsByOrder[oid] = [];
        const m = String(p.method || "").toUpperCase();
        const esBs = metodosBs.has(m) || m.includes("BS") || m.includes("MOVIL") || m.includes("PUNTO");
        paymentsByOrder[oid].push({
          code: p.method || "EFECTIVO_USD",
          label: labelsPago[p.method] || p.method || "Pago",
          cur: esBs ? "BS" : "USD",
          amount: Number(p.amount || 0),
          tasa: Number(p.tasa || 0)
        });
      });

      if (tOrders.length) {
        nuevoState.orders = tOrders.map(o => {
          const d = daysById[o.day_id];
          const fechaOrd = d?.the_date || o.fecha || nuevoState.fecha;
          const tasaDia = Number(d?.exchange_rate || nuevoState.tasaBCV || 1);
          const pagos = (paymentsByOrder[o.id] || []).map(pg => ({
            ...pg,
            tasa: pg.tasa > 0 ? pg.tasa : tasaDia
          }));
          return {
            id: o.id,
            fecha: fechaOrd,
            cliente: o.cliente || "",
            mesa: (o.mesa || "Barra").trim(),
            mesero: o.mesero || "",
            status: o.status || "PAGADA",
            esCredito: Boolean(o.es_credito),
            responsable: o.responsable_credito || "",
            servicioPct: 10,
            items: itemsByOrder[o.id] || [],
            payments: pagos
          };
        });
      }

      const usuariosActivos = tUsers.filter(u => u.active === undefined || Number(u.active) !== 0);
      if (usuariosActivos.length) {
        nuevoState.users = usuariosActivos.map(u => ({
          id: u.id,
          nombre: u.nombre || "Usuario",
          pin: String(u.pin || ""),
          role: u.role || "MESERO"
        }));
      }

      if (tSettings.length) {
        const cfg = {};
        tSettings.forEach(s => { cfg[s.key] = s.value; });
        if (cfg.billar_tarifa_hora) nuevoState.tarifaBillar = Number(cfg.billar_tarifa_hora) || nuevoState.tarifaBillar;
        nuevoState.billar = nuevoState.billar || {};
        ["BILLAR 1", "BILLAR 2", "BILLAR 3", "BILLAR 4"].forEach(m => {
          const raw = cfg[`billar_estado_${m}`];
          if (raw) {
            try {
              const est = JSON.parse(raw);
              if (est && est.estado && est.estado !== "Disponible") {
                nuevoState.billar[m] = {
                  estado: est.estado,
                  modo: est.modo || "bloque",
                  minutos: Number(est.minutos || 60),
                  acumuladoSeg: Number(est.acumulado_seg || 0),
                  inicio: est.inicio ? Date.parse(est.inicio) : null,
                  cliente: est.cliente || "",
                  selMin: est.modo === "abierto" ? 0 : (Number(est.minutos) || 60),
                  promoCubiertos: Number(est.promo_minutos_cubiertos || 0),
                  ultimoCobrado: Number(est.ultimo_monto || 0)
                };
              }
            } catch {}
          }
        });
      }

      if (tExpenses.length) nuevoState.expenses = tExpenses;

      return aplicarRestauracion(nuevoState, nuevoState.fecha || "");
    }

    const text = new TextDecoder("utf-8").decode(bytes);
    const parsed = JSON.parse(text);
    const nuevoState = parsed.state || parsed;
    return aplicarRestauracion(nuevoState, nuevoState.fecha || "");

  } catch (err) {
    console.error("Error restaurando respaldo:", err);
    mostrarAviso(
      "Error al leer el archivo",
      `No se pudo procesar el respaldo: ${err.message || "formato incompatible"}.`,
      "Verifica que sea un respaldo válido (.json o .db).",
      "err"
    );
  }
}

function renderCierre() {
  const hoy = state.fecha, pagadas = state.orders.filter(o => o.fecha === hoy && o.status === "PAGADA");
  const ventas = pagadas.reduce((a, o) => a + calcOrderTotal(o), 0);
  const servicios10 = pagadas.reduce((a, o) => a + (o.servicioCobradoUsd || 0), 0);
  const gastosHoy = state.gastos.filter(g => g.fecha === hoy).reduce((a, g) => a + g.monto, 0);

  const metodos = {};
  let comisionTdcBs = 0;
  const servPorMesero = {};

  pagadas.forEach(o => {
    (o.payments || []).forEach(p => {
      metodos[p.label] = (metodos[p.label] || 0) + p.amount;
      if (p.comisionBs) comisionTdcBs += p.comisionBs;
      else if (p.comisionUsd) comisionTdcBs += p.comisionUsd * (p.tasaPropia || p.tasa || state.tasaBCV);
    });
    if ((o.servicioCobradoUsd || 0) > 0) {
      const m = o.mesero || "Billar / Casa";
      servPorMesero[m] = (servPorMesero[m] || 0) + o.servicioCobradoUsd;
    }
  });

  const servMeserosHtml = Object.entries(servPorMesero)
    .map(([m, u]) => `<div style="font-size:11px; color:var(--muted); display:flex; justify-content:space-between; padding-left:12px;"><span>↳ ${m}:</span><span>$${u.toFixed(2)}</span></div>`)
    .join("");

  document.getElementById("cierre-resumen").innerHTML = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:10px;">
      <div class="totals-box"><div class="kpi-title">Venta Real</div><div style="font-size:20px; font-weight:900;">$${ventas.toFixed(2)}</div></div>
      <div class="totals-box"><div class="kpi-title">Venta Neta</div><div style="font-size:20px; font-weight:900; color:var(--felt-hi);">$${(ventas - gastosHoy).toFixed(2)}</div></div>
    </div>
    ${Object.entries(metodos).map(([k, v]) => `<div style="display:flex; justify-content:space-between; font-size:12px; padding:4px 0; border-bottom:1px solid var(--hairline);"><span>${k}</span><strong>${v.toFixed(2)}</strong></div>`).join("") || "<p style='color:var(--muted); font-size:12px;'>Sin pagos</p>"}
    <div style="font-size:11px; font-weight:800; color:var(--gold-hi); margin-top:10px;">APARTE DE LAS VENTAS:</div>
    <div style="font-size:12px; display:flex; justify-content:space-between; margin-top:4px;"><span>Servicio 10% (s/base sin IVA):</span><strong>$${servicios10.toFixed(2)}</strong></div>
    ${servMeserosHtml}
    <div style="font-size:12px; display:flex; justify-content:space-between; margin-top:4px;"><span>Comisión TDC 5%:</span><strong>Bs ${comisionTdcBs.toFixed(2)}</strong></div>
  `;

  document.getElementById("usuarios-lista").innerHTML = (state.users || DEFAULT_USERS).map(u => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid var(--hairline); font-size:12px;">
      <span><strong>${u.nombre}</strong> <span class="tag tag-blue">${u.role}</span></span>
      <button class="btn btn-sm" onclick="cambiarPinUsuario(${u.id})">🔑 PIN</button>
    </div>`).join("");

  actualizarEstadoCarpetaDriveUI();
  const ult = localStorage.getItem("countrypool_ultimo_respaldo");
  const lbl = document.getElementById("ultimo-respaldo-lbl");
  if (lbl && ult) lbl.textContent = `Último respaldo: ${ult}`;

  document.getElementById("remoto-bandeja").innerHTML = state.remotoOps.map(op => `<div style="padding:7px; border:1px solid var(--hairline); border-radius:8px; margin-bottom:6px; font-size:11px;"><div style="display:flex; justify-content:space-between;"><strong>${op.resumen}</strong><span class="tag ${op.estado === 'APLICADA' ? 'tag-ok' : 'tag-warn'}">${op.estado}</span></div><div style="color:var(--muted);">Por ${op.usuario?.nombre || op.usuario} · ${op.creada_en}</div></div>`).join("") || `<p style="color:var(--muted); font-size:12px;">Sin órdenes remotas.</p>`;
}

function crearUsuarioSistema() {
  const nombre = document.getElementById("usr-new-nombre").value.trim(), pin = document.getElementById("usr-new-pin").value.trim(), role = document.getElementById("usr-new-role").value;
  if (!nombre || pin.length < 4) return mostrarAviso("Datos de usuario incompletos", "Ingresa un nombre y un PIN de al menos 4 dígitos.", "", "warn");
  if ((state.users || DEFAULT_USERS).some(u => u.pin === pin)) return mostrarAviso("PIN duplicado", "Ese PIN ya está asignado a otro usuario.", "Elige una clave numérica distinta.", "err");
  state.users.push({ id: Date.now(), nombre, pin, role });
  saveState();
  document.getElementById("usr-new-nombre").value = ""; document.getElementById("usr-new-pin").value = "";
  renderCierre();
}

function cambiarPinUsuario(uid) {
  const u = (state.users || DEFAULT_USERS).find(x => x.id === uid);
  pedirDatoModal({
    titulo: `🔑 Cambiar PIN · ${u.nombre}`,
    descripcion: `Ingresa el nuevo PIN numérico (4 a 8 dígitos) para ${u.nombre}:`,
    placeholder: "••••",
    tipo: "password",
    textoBoton: "Actualizar PIN",
    onConfirmar: (nuevo) => {
      if (!nuevo || nuevo.trim().length < 4) return;
      if ((state.users || DEFAULT_USERS).some(x => x.id !== uid && x.pin === nuevo.trim())) {
        return mostrarAviso("PIN duplicado", "Ese PIN ya pertenece a otro usuario.", "", "err");
      }
      u.pin = nuevo.trim();
      saveState();
      mostrarAviso("PIN actualizado", `Se cambió la clave de acceso de ${u.nombre}.`, "", "ok");
    }
  });
}

function ejecutarCierreDia() {
  const abiertas = state.orders.filter(o => o.fecha === state.fecha && o.status === "ABIERTA" && !o.esCredito);
  if (abiertas.length) {
    return mostrarAviso(
      "No se puede cerrar el día aún",
      `Hay ${abiertas.length} cuenta(s) abierta(s) sin cobrar ni pasar a crédito en la fecha ${state.fecha}.`,
      "Ve a '📋 Cuentas' o '🗺️ Mapa', cobra o cancela las mesas abiertas y vuelve a intentar el cierre.",
      "err"
    );
  }
  confirmarAccionModal({
    titulo: `🔒 Cerrar día ${state.fecha}`,
    descripcion: `¿Cerrar definitivamente el día ${state.fecha}?\nSe descargará automáticamente un respaldo .json y el sistema avanzará al día siguiente.`,
    textoBoton: "Cerrar Día y Respaldar",
    claseBoton: "btn-gold",
    onConfirmar: () => {
      descargarRespaldoJSON(true);
      const d = new Date(state.fecha + "T12:00:00"); d.setDate(d.getDate() + 1);
      state.fecha = d.toISOString().slice(0, 10);
      document.getElementById("pos-fecha").value = state.fecha;
      const generoAlquiler = verificarAlquilerLunes(state.fecha);
      saveState();
      renderCierre();
      mostrarAviso(
        `Día cerrado · Nueva fecha: ${state.fecha}`,
        `Se descargó la copia de seguridad del cierre${generoAlquiler ? " y se generó automáticamente el Alquiler semanal ($500 USDT) por ser lunes." : "."}`,
        "Recuerda sincronizar o verificar la tasa BCV / EUR del nuevo día.",
        "ok"
      );
    }
  });
}

// ============================================================================
// EXTENSIONES v17h: AUDITORÍA DE EDICIÓN, BLOQUEO INACTIVIDAD Y AVISO 6PM
// ============================================================================
(function instalarAuditoriaEdicionPOS() {
  if (typeof guardarCuentaPOS !== "function" || guardarCuentaPOS._auditada) return;
  const originalGuardar = guardarCuentaPOS;
  let bypassAuditoria = false;

  guardarCuentaPOS = function(mostrarVelo = true, saltarCheckDuplicado = false, silencioso = false) {
    if (bypassAuditoria || !currentOrderId) {
      return originalGuardar.apply(this, arguments);
    }
    const ord = state.orders.find(o => o.id === currentOrderId);
    if (!ord) return originalGuardar.apply(this, arguments);

    const quitados = [];
    (ord.items || []).forEach(ant => {
      const nuevo = draftItems
        .filter(x => x.pid === ant.pid && x.price === ant.price)
        .reduce((a, x) => a + x.qty, 0);
      if (nuevo < ant.qty - 0.001) {
        quitados.push(`${ant.name}: de ${ant.qty} a ${nuevo}`);
      }
    });

    if (!quitados.length) {
      return originalGuardar.apply(this, arguments);
    }

    if (currentUser?.role !== "ADMIN") {
      const pin = prompt(`Se quitaron productos de la Cuenta #${ord.id}:\n• ${quitados.join("\n• ")}\n\nIngresa PIN de Administrador para autorizar:`);
      if (!pin) return false;
      const admin = (state.users || DEFAULT_USERS).find(u => u.pin === pin.trim() && u.role === "ADMIN");
      if (!admin) {
        mostrarAviso("PIN de Administrador inválido", "Se requiere autorización de un Administrador para quitar productos ya guardados.", "", "err");
        return false;
      }
    }

    const motivo = prompt(`Motivo para quitar/reducir productos en Cuenta #${ord.id}:\n(${quitados.join(", ")})`);
    if (!motivo || !motivo.trim()) return false;

    if (!Array.isArray(state.reaperturas)) state.reaperturas = [];
    state.reaperturas.unshift({
      orderId: ord.id,
      fecha: new Date().toLocaleString(),
      usuario: currentUser?.nombre || "Usuario",
      motivo: `PRODUCTOS QUITADOS (${quitados.join("; ")}): ${motivo.trim()}`,
      pagadoPrevio: calcOrderPaid(ord)
    });

    bypassAuditoria = true;
    try {
      return originalGuardar.apply(this, arguments);
    } finally {
      bypassAuditoria = false;
    }
  };
  guardarCuentaPOS._auditada = true;
})();

(function instalarBloqueoInactividad() {
  const TIMEOUT_MS = 5 * 60 * 1000;
  let timer = null;

  const reiniciarTimer = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (typeof currentUser !== "undefined" && currentUser && typeof logout === "function") {
        logout();
        const msg = document.getElementById("login-msg");
        if (msg) msg.textContent = "🔒 Sesión bloqueada por inactividad. Ingresa tu PIN.";
      }
    }, TIMEOUT_MS);
  };

  ["mousemove", "mousedown", "keydown", "touchstart", "scroll"].forEach(ev => {
    window.addEventListener(ev, reiniciarTimer, { passive: true });
  });
  reiniciarTimer();
})();

(function instalarAvisoTasaPM() {
  let diaSincronizado = null;
  if (typeof sincronizarTasaBCV === "function" && !sincronizarTasaBCV._pmHook) {
    const origSync = sincronizarTasaBCV;
    sincronizarTasaBCV = async function() {
      const res = await origSync.apply(this, arguments);
      if (new Date().getHours() >= 18) diaSincronizado = state.fecha;
      return res;
    };
    sincronizarTasaBCV._pmHook = true;
  }

  const revisar = () => {
    const banner = document.getElementById("pos-tasa-habil-banner");
    if (!banner || currentUser?.role === "MESERO") return;
    const ahora = new Date();
    const esHabil = ahora.getDay() >= 1 && ahora.getDay() <= 5;
    if (esHabil && ahora.getHours() >= 18 && diaSincronizado !== state.fecha) {
      banner.style.display = "block";
      banner.style.color = "var(--danger)";
      banner.style.fontWeight = "800";
      banner.textContent = "⏰ SINCRONIZAR TASA BCV (tasa vespertina disponible después de las 6:00 p.m.)";
    }
  };
  setInterval(revisar, 60000);
})();