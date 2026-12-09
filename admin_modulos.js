// ============================================================================
// EXTENSIONES v17h: AUDITORÍA DE EDICIÓN, BLOQUEO INACTIVIDAD, AVISO 6PM Y FICHAS
// ============================================================================

// 1. Auditoría con PIN de Admin al quitar/reducir productos de cuenta guardada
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

// 2. Bloqueo automático de pantalla tras 5 minutos de inactividad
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

// 3. Aviso "SINCRONIZAR TASA BCV" a partir de las 6:00 p.m. (Lunes a Viernes)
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

// 4. Edición rápida de fichas de empleados en Nómina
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