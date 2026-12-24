const STORE_KEY = "privacy-osint-v1";
const API_BASE = "";
const API_TOKEN_KEY = "privacy-osint-token";

const modules = [
  ["Usuarios públicos", "USER", "Ambos"],
  ["Correos electrónicos", "USER", "Ambos"],
  ["Dominios y DNS", "INFRA", "Ambos"],
  ["Análisis web", "INFRA", "Ambos"],
  ["Metadatos", "LOCAL", "Ambos"],
  ["Correlación", "ANALYSIS", "Ambos"],
  ["ULTRA USER", "USER", "Ambos"],
  ["ULTRA INFRA", "INFRA", "Ambos"],
  ["Informes", "REPORT", "Independiente"],
  ["Investigaciones", "CASE", "Independiente"]
];

let state = load();
let currentUltra = null;

function normalizeState(data = {}) {
  return {
    cases: Array.isArray(data.cases) ? data.cases : [],
    spaces: Array.isArray(data.spaces) && data.spaces.length
      ? data.spaces
      : ["Principal"],
    reports: Array.isArray(data.reports) ? data.reports : [],
    activity: Array.isArray(data.activity) ? data.activity : [],
    enabled: modules.map((_, i) =>
      typeof data.enabled?.[i] === "boolean" ? data.enabled[i] : true
    )
  };
}

function load() {
  try {
    return normalizeState(JSON.parse(localStorage.getItem(STORE_KEY)) || {});
  } catch {
    return normalizeState();
  }
}

function newId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `case-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
  render();
}

function log(msg) {
  state.activity.unshift({
    msg,
    at: new Date().toLocaleString("es-CO")
  });
  state.activity = state.activity.slice(0, 12);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function apiHeaders(extra = {}) {
  const headers = { ...extra };
  const token = localStorage.getItem(API_TOKEN_KEY);

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

function go(page) {
  document.querySelectorAll(".page").forEach(x =>
    x.classList.toggle("active", x.id === "page-" + page)
  );

  document.querySelectorAll("#nav button").forEach(x =>
    x.classList.toggle("active", x.dataset.page === page)
  );

  const names = {
    dashboard: "Dashboard",
    investigations: "Investigaciones",
    ultra: "ULTRA MODE",
    modules: "Módulos",
    reports: "Informes",
    settings: "Configuración"
  };

  document.getElementById("pageTitle").textContent = names[page] || page;
  document.getElementById("pageSub").textContent =
    page === "dashboard"
      ? "Centro de operaciones de Privacy OSINT"
      : "Gestión y análisis de información pública";
}

document.querySelectorAll("#nav button").forEach(b =>
  b.addEventListener("click", () => go(b.dataset.page))
);

document.querySelectorAll("[data-go]").forEach(b =>
  b.addEventListener("click", () => go(b.dataset.go))
);

function formatResult(value) {
  if (Array.isArray(value)) {
    if (!value.length) {
      return '<p class="muted">Sin datos.</p>';
    }

    return `<ul>${value.map(item => {
      const text = typeof item === "string"
        ? item
        : JSON.stringify(item);

      return `<li>${esc(text)}</li>`;
    }).join("")}</ul>`;
  }

  if (value && typeof value === "object") {
    return `<pre style="white-space:pre-wrap">${esc(JSON.stringify(value, null, 2))}</pre>`;
  }

  if (!value) {
    return '<p class="muted">Sin datos.</p>';
  }

  return `<p>${esc(value)}</p>`;
}

function renderUltraTab(tab) {
  const box = document.getElementById("ultraResult");

  if (!currentUltra || !currentUltra.results) {
    box.innerHTML = '<div class="notice">Todavía no hay resultados disponibles.</div>';
    return;
  }

  const labels = {
    summary: "Resumen",
    details: "Detalles",
    evidence: "Evidencias",
    conclusions: "Conclusiones"
  };

  box.innerHTML = `
    <div class="notice">
      <strong>${labels[tab] || "Resultado"}</strong>
      <br>Objetivo: ${esc(currentUltra.target || "")}
      <br>Estado: ${esc(currentUltra.status || "")}
    </div>
    <div style="margin-top:12px">
      ${formatResult(currentUltra.results[tab])}
    </div>
  `;
}

async function pollJob(jobId) {
  const box = document.getElementById("ultraResult");

  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(
        `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}`,
        {
          method: "GET",
          headers: apiHeaders(),
          cache: "no-store"
        }
      );

      const job = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(job.error || `Error ${response.status}`);
      }

      currentUltra = job;

      if (job.status === "completed") {
        renderUltraTab("summary");
        log(`Trabajo completado: ${job.target || jobId}`);
        return;
      }

      if (job.status === "failed") {
        box.innerHTML = `
          <div class="notice warning">
            <strong>El trabajo falló.</strong><br>
            ${esc(job.error || "Error desconocido")}
          </div>
        `;
        return;
      }

      box.innerHTML = `
        <div class="notice">
          Estado: ${esc(job.status)}. El motor está procesando la solicitud...
        </div>
      `;
    } catch (error) {
      box.innerHTML = `
        <div class="notice warning">
          <strong>No se pudo consultar el trabajo.</strong><br>
          ${esc(error.message)}
        </div>
      `;
      return;
    }

    await new Promise(resolve => setTimeout(resolve, 1500));
  }

  box.innerHTML = `
    <div class="notice warning">
      El trabajo está tardando más de lo esperado. Revisa el servidor.
    </div>
  `;
}

async function prepareUltra(type, target, context) {
  target = target.trim();

  if (!target) {
    return alert("Introduce un objetivo.");
  }

  if (!context.trim()) {
    return alert("Describe el contexto y confirma que tienes autorización.");
  }

  const box = document.getElementById("ultraResult");
  box.innerHTML = '<div class="notice">Creando trabajo de análisis...</div>';
  currentUltra = null;

  try {
    const response = await fetch(`${API_BASE}/api/scans`, {
      method: "POST",
      headers: apiHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify({
        type,
        target,
        context,
        authorized: true
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || `Error ${response.status}`);
    }

    currentUltra = {
      job_id: data.job_id,
      status: data.status,
      type,
      target,
      context,
      results: null
    };

    log(`Solicitud ULTRA ${type} creada para ${target}`);

    box.innerHTML = `
      <div class="notice">
        Trabajo creado. Esperando al motor...
      </div>
    `;

    pollJob(data.job_id);
  } catch (error) {
    box.innerHTML = `
      <div class="notice warning">
        <strong>No se pudo crear el trabajo.</strong><br>
        ${esc(error.message)}
      </div>
      <p class="muted small">
        Verifica que el servidor local esté encendido y que la API esté disponible.
      </p>
    `;
  }
}

function render() {
  document.getElementById("countCases").textContent = state.cases.length;
  document.getElementById("countSpaces").textContent = state.spaces.length;
  document.getElementById("countModules").textContent =
    state.enabled.filter(Boolean).length;
  document.getElementById("countReports").textContent = state.reports.length;

  document.getElementById("activityList").innerHTML = state.activity.length
    ? state.activity.map(a => `
        <div class="rowitem">
          <span>${esc(a.msg)}</span>
          <span class="muted small">${esc(a.at)}</span>
        </div>
      `).join("")
    : '<div class="empty">Todavía no hay actividad. Crea tu primera investigación.</div>';

  document.getElementById("caseList").innerHTML = state.cases.length
    ? state.cases.map(c => `
        <div class="rowitem">
          <div>
            <strong>${esc(c.name)}</strong>
            <div class="muted small">
              ${esc(c.type)} · ${esc(c.space)} · ${esc(c.created)}
            </div>
          </div>
          <div class="case-actions">
            <button class="btn secondary" data-open-case="${c.id}">Ver</button>
            <button class="btn danger" data-delete-case="${c.id}">Eliminar</button>
          </div>
        </div>
      `).join("")
    : '<div class="empty">No hay investigaciones guardadas.</div>';

  document.querySelectorAll("[data-open-case]").forEach(b => {
    b.onclick = () => {
      const c = state.cases.find(x => x.id === b.dataset.openCase);
      if (!c) return;

      alert(
        "Expediente: " + c.name +
        "\nTipo: " + c.type +
        "\nEspacio: " + c.space +
        "\nCreado: " + c.created +
        "\n\nLa ficha ampliada y las evidencias se habilitarán en la siguiente iteración."
      );
    };
  });

  document.querySelectorAll("[data-delete-case]").forEach(b => {
    b.onclick = () => {
      if (!confirm("¿Eliminar este expediente? Esta acción no se puede deshacer.")) {
        return;
      }

      state.cases = state.cases.filter(x => x.id !== b.dataset.deleteCase);
      log("Expediente eliminado");
      save();
    };
  });

  const spaceSelect = document.getElementById("caseSpace");
  const previousSpace = spaceSelect.value;

  spaceSelect.innerHTML = state.spaces
    .map(s => `<option>${esc(s)}</option>`)
    .join("");

  if ([...spaceSelect.options].some(o => o.value === previousSpace)) {
    spaceSelect.value = previousSpace;
  }

  document.getElementById("spaceList").innerHTML = state.spaces
    .map(s => `<span class="tag" style="margin-right:12px">▣ ${esc(s)}</span>`)
    .join("");

  document.getElementById("reportCase").innerHTML =
    state.cases.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("") ||
    '<option value="">No hay expedientes</option>';

  document.getElementById("reportHistory").innerHTML = state.reports.length
    ? state.reports.map(r => `
        <div class="rowitem">
          <span>${esc(r.name)}</span>
          <span class="muted small">${esc(r.at)}</span>
        </div>
      `).join("")
    : '<div class="empty">Todavía no hay exportaciones.</div>';

  document.getElementById("moduleList").innerHTML = modules.map((m, i) => `
    <div class="module">
      <span class="pill">${state.enabled[i] ? "ACTIVO" : "INACTIVO"}</span>
      <strong>${esc(m[0])}</strong>
      <small>${esc(m[1])} · Motor: ${esc(m[2])}</small>
      <div style="margin-top:10px">
        <button class="btn secondary" data-toggle-module="${i}">
          ${state.enabled[i] ? "Desactivar" : "Activar"}
        </button>
      </div>
    </div>
  `).join("");

  document.querySelectorAll("[data-toggle-module]").forEach(b => {
    b.onclick = () => {
      const i = +b.dataset.toggleModule;
      state.enabled[i] = !state.enabled[i];
      log(`${state.enabled[i] ? "Activado" : "Desactivado"} módulo ${modules[i][0]}`);
      save();
    };
  });
}

document.getElementById("createCase").onclick = () => {
  const name = document.getElementById("caseName").value.trim();

  if (!name) {
    return alert("Escribe un nombre para el expediente.");
  }

  const c = {
    id: newId(),
    name,
    space: document.getElementById("caseSpace").value,
    type: document.getElementById("caseType").value,
    created: new Date().toLocaleString("es-CO"),
    entries: []
  };

  state.cases.unshift(c);
  log("Nuevo expediente creado: " + name);
  document.getElementById("caseName").value = "";
  save();
};

document.getElementById("createSpace").onclick = () => {
  const n = document.getElementById("spaceName").value.trim();
  if (!n) return;

  if (state.spaces.some(s => s.toLowerCase() === n.toLowerCase())) {
    return alert("Ese espacio ya existe.");
  }

  state.spaces.push(n);
  log("Espacio creado: " + n);
  document.getElementById("spaceName").value = "";
  save();
};

document.querySelectorAll("[data-ultra]").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll("[data-ultra]").forEach(x =>
      x.classList.toggle("active", x === b)
    );

    document.getElementById("ultraUser").classList.toggle(
      "hidden",
      b.dataset.ultra !== "user"
    );

    document.getElementById("ultraInfra").classList.toggle(
      "hidden",
      b.dataset.ultra !== "infra"
    );
  };
});

document.getElementById("runUser").onclick = () => {
  prepareUltra(
    "USER",
    document.getElementById("userTarget").value,
    document.getElementById("userContext").value
  );
};

document.getElementById("runInfra").onclick = () => {
  prepareUltra(
    "INFRA",
    document.getElementById("infraTarget").value,
    document.getElementById("infraContext").value
  );
};

document.querySelectorAll("[data-result]").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll("[data-result]").forEach(x =>
      x.classList.toggle("active", x === b)
    );

    renderUltraTab(b.dataset.result);
  };
});

function download(name, data, type) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = name;
  a.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.querySelectorAll("[data-export]").forEach(b => {
  b.onclick = () => {
    const c = state.cases.find(
      x => x.id === document.getElementById("reportCase").value
    );

    if (!c) {
      return alert("Primero crea o selecciona un expediente.");
    }

    const ext = b.dataset.export;
    const base = {
      application: "Privacy OSINT",
      version: "1.0",
      exportedAt: new Date().toISOString(),
      case: c
    };

    let content = "";
    let mime = "text/plain";

    if (ext === "json") {
      content = JSON.stringify(base, null, 2);
      mime = "application/json";
    }

    if (ext === "txt") {
      content = `PRIVACY OSINT — INFORME
Expediente: ${c.name}
Tipo: ${c.type}
Espacio: ${c.space}
Creado: ${c.created}
Exportado: ${base.exportedAt}

No se han añadido resultados externos no verificados.`;
    }

    if (ext === "csv") {
      content = "id,nombre,tipo,espacio,fecha_creacion\n" +
        [c.id, c.name, c.type, c.space, c.created]
          .map(v => '"' + String(v).replaceAll('"', '""') + '"')
          .join(",");
    }

    if (ext === "pdf") {
      const w = window.open("", "_blank");

      if (!w) {
        return alert("Permite ventanas emergentes para generar el PDF.");
      }

      w.document.write(`
        <html>
          <head>
            <title>Informe Privacy OSINT</title>
          </head>
          <body style="font:16px Arial;padding:40px">
            <h1>PRIVACY OSINT</h1>
            <h2>${esc(c.name)}</h2>
            <p>Tipo: ${esc(c.type)}</p>
            <p>Espacio: ${esc(c.space)}</p>
            <p>Creado: ${esc(c.created)}</p>
            <hr>
            <p>No se han añadido resultados externos no verificados.</p>
            <script>window.onload=()=>window.print()<\/script>
          </body>
        </html>
      `);

      w.document.close();
    } else {
      download(
        `privacy-osint-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${ext}`,
        content,
        mime
      );
    }

    state.reports.unshift({
      name: `${c.name}.${ext}`,
      at: new Date().toLocaleString("es-CO")
    });

    log("Informe exportado: " + c.name + "." + ext);
    save();
  };
});

document.getElementById("backupExport").onclick = () => {
  download(
    "privacy-osint-backup.json",
    JSON.stringify(state, null, 2),
    "application/json"
  );
};

document.getElementById("backupImport").onclick = () => {
  document.getElementById("backupFile").click();
};

document.getElementById("backupFile").onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;

  try {
    const data = JSON.parse(await f.text());

    if (!Array.isArray(data.cases) || !Array.isArray(data.spaces)) {
      throw new Error("Copia inválida");
    }

    if (confirm("¿Importar y reemplazar los datos locales actuales?")) {
      state = normalizeState(data);
      log("Copia de seguridad importada");
      save();
      alert("Copia importada.");
    }
  } catch {
    alert("El archivo no parece una copia válida de Privacy OSINT.");
  }

  e.target.value = "";
};

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

render();

async function checkLocalServer() {
  const status = document.getElementById("engineStatus");
  if (!status) return;

  try {
    const response = await fetch(`${API_BASE}/api/health`, {
      method: "GET",
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Servidor no disponible");
    }

    const data = await response.json();

    if (data.status !== "online") {
      throw new Error("Estado inválido");
    }

    status.textContent = "Servidor local · online";
    status.style.color = "var(--green)";
  } catch {
    status.textContent = "Servidor local · sin conexión";
    status.style.color = "var(--yellow)";
  }
}

checkLocalServer();
setInterval(checkLocalServer, 10000);
