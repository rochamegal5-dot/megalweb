// src/modules/repartidores.js - Megal Rocha - Carga desde PostgreSQL
let repartidoresCache = [];

export async function getRepartidores() {
  try {
    const res = await fetch('/api/postgres?table=repartidores');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const payload = await res.json();
    if (payload?.ok === false) throw new Error(payload.error || 'Error consultando repartidores');
    const rows = Array.isArray(payload) ? payload : payload.data;
    repartidoresCache = Array.isArray(rows) ? rows.map(r => ({
      ...r,
      device_id: String(r.device_id ?? r.id ?? '')
    })).filter(r => r.device_id) : [];
    return repartidoresCache;
  } catch (e) {
    console.error('Error cargando repartidores desde PostgreSQL:', e.message);
    repartidoresCache = [];
    return [];
  }
}

export async function initRepartidores() {
  const data = await getRepartidores();

  const allSelects = document.querySelectorAll('select');
  allSelects.forEach(sel => {
    const text = sel.parentElement?.innerText || sel.outerHTML;
    const isVehiculoSelect = text.includes('Vehículos') || text.includes('Vehiculos') || sel.id.toLowerCase().includes('vehiculo');
    const hasTodos = sel.innerHTML.includes('Todos') || sel.innerHTML.includes('todos');

    if (isVehiculoSelect || hasTodos) {
      const prevValue = sel.value;
      sel.innerHTML = '<option value="Todos">-- Todos --</option>';
      data.forEach(r => {
        const opt = document.createElement('option');
        opt.value = String(r.device_id);
        opt.textContent = `${r.device_id} - ${r.nombre || 'Repartidor'}`;
        sel.appendChild(opt);
      });
      if (prevValue && [...sel.options].some(o => o.value === prevValue)) {
        sel.value = prevValue;
      }
    }
  });
}

export function getRepartidorNombre(device_id) {
  const found = repartidoresCache.find(r => String(r.device_id) === String(device_id));
  return found ? found.nombre : `Equipo ${device_id}`;
}

if (typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', initRepartidores);
  setTimeout(initRepartidores, 800);
  setTimeout(initRepartidores, 2500);
}

export default { initRepartidores, getRepartidores, getRepartidorNombre };
