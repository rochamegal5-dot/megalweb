// Stock MEGAL: lectura y transferencias mediante la API PostgreSQL principal.
const api = async (table, method = 'GET', body) => {
  const response = await fetch('/api/postgres?table=' + encodeURIComponent(table), {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok || data.ok === false) throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
};

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

export async function initStock() {
  document.querySelectorAll('.view-section').forEach(v => v.classList.add('hidden'));
  const target = document.getElementById('view-stock');
  if (!target) return;
  target.classList.remove('hidden');
  target.innerHTML = '<div class="card" style="padding:18px">Cargando stock desde PostgreSQL…</div>';

  try {
    const [depData, camData, movData, prodData, repData] = await Promise.all([
      api('deposito'), api('stock_camioneta'), api('movimientos_stock'), api('productos'), api('repartidores')
    ]);
    const depositos = depData.data || [];
    const camionetas = camData.data || [];
    const movimientos = movData.data || [];
    const productos = new Map((prodData.data || []).map(p => [String(p.id), p]));
    const repartidores = repData.data || [];
    const ids = ['11', '13', '45', '43.5'];
    const depositoPorId = new Map(depositos.map(d => [String(d.producto_id), d]));
    const nombre = id => productos.get(id)?.nombre || (id === '43.5' ? 'Tubo 43,5 kg' : 'Garrafa ' + id + ' kg');

    target.innerHTML = `
      <div class="card" style="padding:16px">
        <h3 style="font-size:20px;font-weight:700;margin-bottom:12px">Stock MEGAL · PostgreSQL</h3>
        <p style="font-size:13px;color:#64748b;margin-bottom:12px">Saldos leídos directamente de la base de datos de la PC. Los productos sin registro se muestran en cero, sin crear inventario.</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px">
          ${ids.map(id => {
            const d = depositoPorId.get(id);
            return `<div style="border:1px solid #334155;border-radius:10px;padding:12px">
              <b>${esc(id)} · ${esc(nombre(id))}</b>
              <div style="margin-top:8px;font-size:13px;line-height:1.8">
                Llenas: <b>${Number(d?.llenas || 0)}</b><br>
                Vacías: <b>${Number(d?.vacias || 0)}</b><br>
                Defectuosas: <b>${Number(d?.para_cambio || 0)}</b>
                ${id === '43.5' ? `<br>En uso: <b>${Number(d?.kilos_en_uso || 0)} kg</b>` : ''}
              </div>
              ${d ? '' : '<small style="color:#b45309">Sin balance registrado</small>'}
            </div>`;
          }).join('')}
        </div>
        <section style="margin-top:18px;padding:14px;border-radius:10px;background:#f1f5f9;color:#0f172a">
          <h4 style="font-weight:700">Cargar garrafas a una camioneta</h4>
          <p style="font-size:12px;margin:5px 0 10px">Solo admite 11, 13 y 45 kg. El tubo de 45 kg es opcional; el de 43,5 kg no se carga a camionetas.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select id="stock-repartidor" style="padding:9px;flex:1;min-width:130px">
              ${repartidores.map(r => `<option value="${esc(r.id)}">${esc(r.nombre || r.id)}</option>`).join('')}
            </select>
            <select id="stock-producto" style="padding:9px;flex:1;min-width:100px">
              <option value="11">11 kg</option><option value="13">13 kg</option><option value="45">45 kg (opcional)</option>
            </select>
            <input id="stock-cantidad" type="number" min="1" step="1" value="1" style="padding:9px;width:85px" aria-label="Cantidad">
            <button id="stock-cargar" type="button" style="padding:9px 16px;background:#15803d;color:white;border:0;border-radius:7px;font-weight:700">CARGAR</button>
          </div>
          <p id="stock-mensaje" role="status" style="font-size:13px;margin-top:8px"></p>
        </section>
        <div style="margin-top:18px">
          <h4 style="font-weight:700">Stock por camioneta</h4>
          <div style="overflow:auto;font-size:13px;margin-top:8px">
            ${camionetas.length ? camionetas.map(c => `<div style="padding:7px;border-bottom:1px solid #e2e8f0">${esc(repartidores.find(r => String(r.id) === String(c.repartidor_id))?.nombre || c.repartidor_id)} · ${esc(c.producto_id)} kg: ${Number(c.llenas || 0)} llenas / ${Number(c.vacias || 0)} vacías / ${Number(c.defectuosas || 0)} defectuosas</div>`).join('') : '<p style="color:#64748b">No hay stock registrado en camionetas.</p>'}
          </div>
        </div>
        <div style="margin-top:18px">
          <h4 style="font-weight:700">Últimos movimientos</h4>
          <div style="max-height:190px;overflow:auto;font-size:12px;margin-top:6px">
            ${movimientos.slice(0,60).map(m => `<div style="padding:5px 0;border-bottom:1px solid #e2e8f0">${esc(new Date(m.fecha).toLocaleString('es-UY'))} · ${esc(m.tipo_mov)} · ${esc(m.producto_id)} · ${esc(m.observaciones || '')}</div>`).join('') || '<p style="color:#64748b">Sin movimientos.</p>'}
          </div>
        </div>
      </div>`;

    const btn = document.getElementById('stock-cargar');
    btn.disabled = repartidores.length === 0;
    btn.addEventListener('click', async () => {
      const mensaje = document.getElementById('stock-mensaje');
      const repartidor = document.getElementById('stock-repartidor')?.value;
      const producto = document.getElementById('stock-producto')?.value;
      const cantidad = Number(document.getElementById('stock-cantidad')?.value);
      if (!repartidor) { mensaje.textContent = 'No hay repartidores disponibles.'; return; }
      if (!Number.isInteger(cantidad) || cantidad < 1) { mensaje.textContent = 'Ingresá una cantidad entera mayor que cero.'; return; }
      btn.disabled = true;
      mensaje.textContent = 'Registrando transferencia…';
      try {
        const movimientoId = 'MOV_WEB_' + (crypto.randomUUID?.() || Date.now().toString());
        await api('deposito', 'POST', {
          accion: 'transferir_camioneta',
          repartidor_id: repartidor,
          producto_id: producto,
          tipo_mov: 'carga_camioneta',
          llenas: cantidad,
          vacias: 0,
          defectuosas: 0,
          movimiento_id: movimientoId,
          id_camioneta: 'CAM_' + repartidor + '_' + producto
        });
        mensaje.textContent = 'Carga registrada correctamente.';
        await initStock();
      } catch (error) {
        mensaje.textContent = error.message;
        btn.disabled = false;
      }
    });
  } catch (error) {
    console.error('Error al cargar stock PostgreSQL:', error);
    target.innerHTML = '<div class="card" style="padding:18px;color:#b91c1c">No se pudo cargar el stock: ' + esc(error.message) + '</div>';
  }
}

window.initStock = initStock;
