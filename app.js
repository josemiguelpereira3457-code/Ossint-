const STORE_KEY="privacy-osint-v1";
const modules=[
 ["Usuarios públicos","USER","Ambos"],["Correos electrónicos","USER","Ambos"],["Dominios y DNS","INFRA","Ambos"],["Análisis web","INFRA","Ambos"],["Metadatos","LOCAL","Ambos"],["Correlación","ANALYSIS","Ambos"],["ULTRA USER","USER","Ambos"],["ULTRA INFRA","INFRA","Ambos"],["Informes","REPORT","Independiente"],["Investigaciones","CASE","Independiente"]
];
let state=load();
function load(){try{return JSON.parse(localStorage.getItem(STORE_KEY))||{cases:[],spaces:["Principal"],reports:[],activity:[],enabled:modules.map(()=>true)}}catch{return {cases:[],spaces:["Principal"],reports:[],activity:[],enabled:modules.map(()=>true)}}}
function save(){localStorage.setItem(STORE_KEY,JSON.stringify(state));render()}
function log(msg){state.activity.unshift({msg,at:new Date().toLocaleString("es-CO")});state.activity=state.activity.slice(0,12)}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function go(page){document.querySelectorAll(".page").forEach(x=>x.classList.toggle("active",x.id==="page-"+page));document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("active",x.dataset.page===page));const names={dashboard:"Dashboard",investigations:"Investigaciones",ultra:"ULTRA MODE",modules:"Módulos",reports:"Informes",settings:"Configuración"};document.getElementById("pageTitle").textContent=names[page]||page;document.getElementById("pageSub").textContent=page==="dashboard"?"Centro de operaciones de Privacy OSINT": "Gestión y análisis de información pública";}
document.querySelectorAll("#nav button").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));
function render(){
 document.getElementById("countCases").textContent=state.cases.length;document.getElementById("countSpaces").textContent=state.spaces.length;document.getElementById("countModules").textContent=state.enabled.filter(Boolean).length;document.getElementById("countReports").textContent=state.reports.length;
 document.getElementById("activityList").innerHTML=state.activity.length?state.activity.map(a=>`<div class="rowitem"><span>${esc(a.msg)}</span><span class="muted small">${esc(a.at)}</span></div>`).join(""):'<div class="empty">Todavía no hay actividad. Crea tu primera investigación.</div>';
 document.getElementById("caseList").innerHTML=state.cases.length?state.cases.map(c=>`<div class="rowitem"><div><strong>${esc(c.name)}</strong><div class="muted small">${esc(c.type)} · ${esc(c.space)} · ${esc(c.created)}</div></div><div class="case-actions"><button class="btn secondary" data-open-case="${c.id}">Ver</button><button class="btn danger" data-delete-case="${c.id}">Eliminar</button></div></div>`).join(""):'<div class="empty">No hay investigaciones guardadas.</div>';
 document.querySelectorAll("[data-open-case]").forEach(b=>b.onclick=()=>{let c=state.cases.find(x=>x.id===b.dataset.openCase);alert("Expediente: "+c.name+"\nTipo: "+c.type+"\nEspacio: "+c.space+"\nCreado: "+c.created+"\n\nLa ficha ampliada y las evidencias se habilitarán en la siguiente iteración.")});
 document.querySelectorAll("[data-delete-case]").forEach(b=>b.onclick=()=>{if(confirm("¿Eliminar este expediente? Esta acción no se puede deshacer.")){state.cases=state.cases.filter(x=>x.id!==b.dataset.deleteCase);log("Expediente eliminado");save()}});
 document.getElementById("caseSpace").innerHTML=state.spaces.map(s=>`<option>${esc(s)}</option>`).join("");document.getElementById("spaceList").innerHTML=state.spaces.map(s=>`<span class="tag" style="margin-right:12px">▣ ${esc(s)}</span>`).join("");
 document.getElementById("reportCase").innerHTML=state.cases.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")||'<option value="">No hay expedientes</option>';
 document.getElementById("reportHistory").innerHTML=state.reports.length?state.reports.map(r=>`<div class="rowitem"><span>${esc(r.name)}</span><span class="muted small">${esc(r.at)}</span></div>`).join(""):'<div class="empty">Todavía no hay exportaciones.</div>';
 document.getElementById("moduleList").innerHTML=modules.map((m,i)=>`<div class="module"><span class="pill">${state.enabled[i]?"ACTIVO":"INACTIVO"}</span><strong>${esc(m[0])}</strong><small>${esc(m[1])} · Motor: ${esc(m[2])}</small><div style="margin-top:10px"><button class="btn secondary" data-toggle-module="${i}">${state.enabled[i]?"Desactivar":"Activar"}</button></div></div>`).join("");
 document.querySelectorAll("[data-toggle-module]").forEach(b=>b.onclick=()=>{let i=+b.dataset.toggleModule;state.enabled[i]=!state.enabled[i];log(`${state.enabled[i]?"Activado":"Desactivado"} módulo ${modules[i][0]}`);save()});
}
document.getElementById("createCase").onclick=()=>{let name=document.getElementById("caseName").value.trim();if(!name)return alert("Escribe un nombre para el expediente.");let c={id:crypto.randomUUID(),name,space:document.getElementById("caseSpace").value,type:document.getElementById("caseType").value,created:new Date().toLocaleString("es-CO"),entries:[]};state.cases.unshift(c);log("Nuevo expediente creado: "+name);document.getElementById("caseName").value="";save()};
document.getElementById("createSpace").onclick=()=>{let n=document.getElementById("spaceName").value.trim();if(!n)return;if(state.spaces.some(s=>s.toLowerCase()===n.toLowerCase()))return alert("Ese espacio ya existe.");state.spaces.push(n);log("Espacio creado: "+n);document.getElementById("spaceName").value="";save()};
document.querySelectorAll("[data-ultra]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-ultra]").forEach(x=>x.classList.toggle("active",x===b));document.getElementById("ultraUser").classList.toggle("hidden",b.dataset.ultra!=="user");document.getElementById("ultraInfra").classList.toggle("hidden",b.dataset.ultra!=="infra")});
document.getElementById("runUser").onclick=()=>prepareUltra("USER",document.getElementById("userTarget").value,document.getElementById("userContext").value);
document.getElementById("runInfra").onclick=()=>prepareUltra("INFRA",document.getElementById("infraTarget").value,document.getElementById("infraContext").value);
let currentUltra=null;
function prepareUltra(type,target,context){target=target.trim();if(!target)return alert("Introduce un objetivo.");if(!context.trim())return alert("Describe el contexto y confirma que tienes autorización.");currentUltra={type,target,context,created:new Date().toISOString(),status:"Pendiente de motor"};document.getElementById("ultraResult").innerHTML=`<div class="notice warning"><strong>Solicitud preparada; todavía no se ha ejecutado ninguna consulta externa.</strong><br>Objetivo: ${esc(target)}<br>Modo: ULTRA ${type}<br>Estado: pendiente de conectar los motores.</div><p class="muted small">No se mostrarán datos inventados. Cuando se integre el motor, aquí aparecerán resumen, detalles, evidencias y conclusiones verificables.</p>`;log("Solicitud ULTRA "+type+" preparada para "+target)}
document.querySelectorAll("[data-result]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-result]").forEach(x=>x.classList.toggle("active",x===b));if(currentUltra)document.getElementById("ultraResult").innerHTML=`<div class="notice">Pestaña ${esc(b.textContent)} seleccionada. La consulta aún está pendiente de conexión con un motor.</div>`});
function download(name,data,type){let blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
document.querySelectorAll("[data-export]").forEach(b=>b.onclick=()=>{let c=state.cases.find(x=>x.id===document.getElementById("reportCase").value);if(!c)return alert("Primero crea o selecciona un expediente.");let ext=b.dataset.export,base={application:"Privacy OSINT",version:"1.0",exportedAt:new Date().toISOString(),case:c};let content="",mime="text/plain";
 if(ext==="json"){content=JSON.stringify(base,null,2);mime="application/json"}
 if(ext==="txt"){content=`PRIVACY OSINT — INFORME\nExpediente: ${c.name}\nTipo: ${c.type}\nEspacio: ${c.space}\nCreado: ${c.created}\nExportado: ${base.exportedAt}\n\nNo se han añadido resultados externos no verificados.`}
 if(ext==="csv"){content="id,nombre,tipo,espacio,fecha_creacion\n"+[c.id,c.name,c.type,c.space,c.created].map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")}
 if(ext==="pdf"){let w=window.open("","_blank");if(!w)return alert("Permite ventanas emergentes para generar el PDF.");w.document.write(`<html><head><title>Informe Privacy OSINT</title></head><body style="font:16px Arial;padding:40px"><h1>PRIVACY OSINT</h1><h2>${esc(c.name)}</h2><p>Tipo: ${esc(c.type)}</p><p>Espacio: ${esc(c.space)}</p><p>Creado: ${esc(c.created)}</p><hr><p>No se han añadido resultados externos no verificados.</p><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close()}
 else download(`privacy-osint-${c.name.toLowerCase().replace(/[^a-z0-9]+/g,"-")}.${ext}`,content,mime);
 state.reports.unshift({name:`${c.name}.${ext}`,at:new Date().toLocaleString("es-CO")});log("Informe exportado: "+c.name+"."+ext);save()});
document.getElementById("backupExport").onclick=()=>download("privacy-osint-backup.json",JSON.stringify(state,null,2),"application/json");
document.getElementById("backupImport").onclick=()=>document.getElementById("backupFile").click();
document.getElementById("backupFile").onchange=async e=>{let f=e.target.files[0];if(!f)return;try{let data=JSON.parse(await f.text());if(!Array.isArray(data.cases)||!Array.isArray(data.spaces))throw Error();if(confirm("¿Importar y reemplazar los datos locales actuales?")){state={...state,...data};log("Copia de seguridad importada");save();alert("Copia importada.")}}catch{alert("El archivo no parece una copia válida de Privacy OSINT.")}e.target.value=""};
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
render();

// Conectividad del servidor local: no implica que los motores OSINT estén activos.
async function checkLocalServer() {
  const status = document.getElementById("engineStatus");
  if (!status) return;

  try {
    const response = await fetch("/api/health", {
      method: "GET",
      cache: "no-store"
    });

    if (!response.ok) throw new Error("Servidor no disponible");

    const data = await response.json();
    if (data.status !== "online" && data.estado !== "en línea") throw new Error("Estado inválido");

    status.textContent = "Termux · Servidor online";
    status.style.color = "var(--green)";
  } catch {
    status.textContent = "Termux · Sin conexión";
    status.style.color = "var(--yellow)";
  }
}

checkLocalServer();
setInterval(checkLocalServer, 10000);
