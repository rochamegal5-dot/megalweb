const bridgeUrl = process.env.BRIDGE_URL;
const bridgeSecret = process.env.BRIDGE_SECRET;

function buildQuery(strings, values) {
  if (!Array.isArray(strings) || strings.length !== values.length + 1) {
    throw new Error("Formato de consulta SQL inválido");
  }

  let text = strings[0];
  for (let i = 0; i < values.length; i += 1) {
    text += `$${i + 1}${strings[i + 1]}`;
  }

  return { text, values };
}

async function execute(strings, ...values) {
  if (!bridgeUrl || !bridgeSecret) {
    throw new Error("La conexión con Megal Bridge no está configurada");
  }

  const { text, values: parameters } = buildQuery(strings, values);
  const endpoint = `${bridgeUrl.replace(/\\/$/, "")}/query`;

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-bridge-secret": bridgeSecret
      },
      body: JSON.stringify({ text, values: parameters })
    });
  } catch {
    throw new Error("No fue posible comunicarse con Megal Bridge");
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Megal Bridge devolvió una respuesta inválida");
  }

  if (!response.ok) {
    throw new Error(payload?.error || `Megal Bridge respondió HTTP ${response.status}`);
  }

  if (!payload || !Array.isArray(payload.rows)) {
    throw new Error("La respuesta de Megal Bridge no contiene filas válidas");
  }

  return {
    rows: payload.rows,
    rowCount: payload.rowCount ?? payload.rows.length
  };
}

export const sql = (strings, ...values) => execute(strings, ...values);
