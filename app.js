const cfg=window.MAINTENA_CONFIG||{};
const sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
let user=null, profile=null, assets=[], orders=[], schedules=[], parts=[], movements=[];
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=s=>s?new Date(s).toLocaleDateString("id-ID"):"—";
function notice(id,msg){$(id).textContent=msg||""}
function statusPill(s){return `<span class="pill ${esc(s)}">${esc((s||"").replaceAll("_"," "))}</span>`}
function canManage(){return ["admin","supervisor"].includes(profile?.role)}
function showApp(on){$("login").classList.toggle("hidden",on);$("app").classList.toggle("hidden",!on)}
async function loadProfile(){
 const {data,error}=await sb.from("profiles").select("*").eq("id",user.id).single();
 if(error) throw error; profile=data;
 $("userLabel").textContent=profile.full_name||user.email; $("roleLabel").textContent=profile.role; $("userAvatar").textContent=(profile.full_name||user.email||"U").trim().charAt(0).toUpperCase();
}
async function loadAll(){
 const [a,w,p,b,sp,sm]=await Promise.all([
  sb.from("assets").select("*").order("asset_code"),
  sb.from("work_orders").select("*,assets(asset_code,name)").order("created_at",{ascending:false}).limit(250),
  sb.from("preventive_schedules").select("*,assets(asset_code,name)").order("due_date"),
  sb.from("breakdown_reports").select("*,assets(asset_code,name)").order("created_at",{ascending:false}).limit(100),
  sb.from("spare_parts").select("*").order("part_code"),
  sb.from("spare_part_transactions").select("*,spare_parts(part_code,name,unit)").order("created_at",{ascending:false}).limit(100)
 ]);
 if(a.error)throw a.error;if(w.error)throw w.error;if(p.error)throw p.error;if(b.error)throw b.error;if(sp.error)throw sp.error;if(sm.error)throw sm.error;
 assets=a.data||[];orders=w.data||[];schedules=p.data||[];parts=sp.data||[];movements=sm.data||[];
 $("statAssets").textContent=assets.length;
 $("statOpen").textContent=orders.filter(x=>x.status==="open").length;
 $("statProgress").textContent=orders.filter(x=>x.status==="in_progress").length;
 $("statDone").textContent=orders.filter(x=>x.status==="completed").length;
 const totalWO=orders.length,openWO=orders.filter(x=>x.status==="open").length,progressWO=orders.filter(x=>x.status==="in_progress").length,doneWO=orders.filter(x=>x.status==="completed").length;
 $("summaryOpen").textContent=openWO;$("summaryProgress").textContent=progressWO;$("summaryDone").textContent=doneWO;
 const denom=Math.max(totalWO,1);$("barOpen").style.width=(openWO/denom*100)+"%";$("barProgress").style.width=(progressWO/denom*100)+"%";$("barDone").style.width=(doneWO/denom*100)+"%";
 $("summaryFoot").textContent=totalWO?`${totalWO} Work Order tercatat di sistem`:"Belum ada Work Order tercatat.";
 const rows=orders.slice(0,6);
 $("recentWOs").innerHTML=table(["Nomor WO","Pekerjaan","Aset","Prioritas","Status"],rows.map(x=>[esc(x.wo_number),esc(x.title),esc(x.asset_name_snapshot||x.assets?.name||"—"),statusPill(x.priority),statusPill(x.status)]));
 $("woTable").innerHTML=table(["Nomor WO","Pekerjaan","Aset","Pelapor","Prioritas","Status","Tanggal"],orders.map(x=>[esc(x.wo_number),esc(x.title),esc(x.asset_name_snapshot||x.assets?.name||"—"),esc(x.reporter_name||"—"),statusPill(x.priority),canManage()||profile.role==="technician"&&x.assignee_id===user.id?`<select class="statusSelect" data-id="${x.id}"><option value="open" ${x.status==="open"?"selected":""}>Open</option><option value="in_progress" ${x.status==="in_progress"?"selected":""}>In progress</option><option value="on_hold" ${x.status==="on_hold"?"selected":""}>On hold</option><option value="completed" ${x.status==="completed"?"selected":""}>Completed</option></select>`:statusPill(x.status),fmt(x.created_at)]));
 $("assetTable").innerHTML=table(["Kode","Nama aset","Kategori","Lokasi","Departemen","Kondisi"],assets.map(x=>[esc(x.asset_code),esc(x.name),esc(x.category||"—"),esc(x.location||"—"),esc(x.department||"—"),esc(x.condition)]));
 $("pmTable").innerHTML=table(["Aset","Aktivitas","Frekuensi","Jatuh tempo","PIC","Status"],schedules.map(x=>[esc(x.assets?.asset_code||"—"),esc(x.task),esc(x.frequency),fmt(x.due_date),esc(x.assigned_name||"—"),statusPill(x.status)]));
 const upcoming=schedules.slice(0,5);$("upcomingPM").innerHTML=table(["Jatuh tempo","Aset","Aktivitas","PIC","Status"],upcoming.map(x=>[fmt(x.due_date),esc(x.assets?.asset_code||"—"),esc(x.task),esc(x.assigned_name||"—"),statusPill(x.status)]));
 $("partCount").textContent=parts.length;$("stockTotal").textContent=parts.reduce((n,x)=>n+Number(x.current_stock||0),0);$("lowStock").textContent=parts.filter(x=>Number(x.current_stock)<=Number(x.min_stock)).length;
 const lowParts=parts.filter(x=>Number(x.current_stock)<=Number(x.min_stock));$("dashPartCount").textContent=parts.length;$("dashLowStock").textContent=lowParts.length;$("dashLowStockList").innerHTML=lowParts.length?lowParts.slice(0,3).map(x=>`<div class="low-stock-row"><div><strong>${esc(x.name)}</strong><br><small>${esc(x.part_code)} · stok ${Number(x.current_stock)} ${esc(x.unit)}</small></div><span class="low-stock-badge">Restock</span></div>`).join(""):'<div class="empty compact-empty">Semua stok berada di atas batas minimum.</div>';
 $("partsTable").innerHTML=table(["Kode","Spare part","Kategori","Lokasi","Stok","Min. stok","Satuan","Status"],parts.map(x=>[esc(x.part_code),esc(x.name),esc(x.category||"—"),esc(x.location||"—"),`<b>${Number(x.current_stock)}</b>`,Number(x.min_stock),esc(x.unit),Number(x.current_stock)<=Number(x.min_stock)?'<span class="pill urgent">Restock</span>':'<span class="pill completed">Aman</span>']));
 $("stockTable").innerHTML=table(["Tanggal","Part","Tipe","Qty","Referensi","Catatan","User"],movements.map(x=>[fmt(x.created_at),esc(x.spare_parts?.name||"—"),esc(x.movement_type),Number(x.quantity),esc(x.reference||"—"),esc(x.notes||"—"),esc(x.created_by_name||"—")]));
 const opts=assets.map(x=>`<option value="${x.id}">${esc(x.asset_code)} — ${esc(x.name)}</option>`).join("");$("pmAsset").innerHTML=opts;$("movePart").innerHTML=parts.map(x=>`<option value="${x.id}">${esc(x.part_code)} — ${esc(x.name)} (stok ${Number(x.current_stock)})</option>`).join("");
 $("breakdownTable").innerHTML=table(["Nomor laporan","Aset","Gejala","Dampak","Status","Tanggal"],b.data.map(x=>[esc(x.report_number),esc(x.assets?.name||"—"),esc(x.symptom),esc(x.operational_impact||"—"),statusPill(x.status),fmt(x.created_at)]));
 $("woAsset").innerHTML='<option value="">Pilih aset (opsional)</option>'+assets.map(x=>`<option value="${x.id}">${esc(x.asset_code)} — ${esc(x.name)}</option>`).join("");
 $("newAsset").classList.toggle("hidden",!canManage());$("newPM").classList.toggle("hidden",!canManage());$("newPart").classList.toggle("hidden",!canManage());$("stockMove").classList.toggle("hidden",!(canManage()||profile.role==="technician"));
}
function table(head,rows){if(!rows.length)return '<div class="empty">Belum ada data.</div>';return `<table><thead><tr>${head.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table>`}
function page(name){document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));$(name).classList.remove("hidden");document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.page===name));$("pageTitle").textContent=({dashboard:"Dashboard",workorders:"Work Orders",assets:"Asset Register",pm:"Preventive Maintenance",spareparts:"Spare Parts",breakdowns:"Breakdown Reports"})[name];closeMobileMenu()}
function closeMobileMenu(){$("sidebar").classList.remove("open");$("mobileScrim").classList.remove("show")}
async function boot(){
 const {data:{session}}=await sb.auth.getSession();
 if(!session){showApp(false);return}
 user=session.user;
 try{await loadProfile();showApp(true);await loadAll();page("dashboard")}catch(e){showApp(false);notice("loginMsg","Gagal memuat profil/data: "+e.message)}
}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();notice("loginMsg","Memproses...");const {error}=await sb.auth.signInWithPassword({email:$("email").value,password:$("password").value});if(error){notice("loginMsg",error.message);return}notice("loginMsg","");await boot()});
$("logout").addEventListener("click",async()=>{await sb.auth.signOut();user=null;profile=null;showApp(false)});
sb.auth.onAuthStateChange((_event,session)=>{if(!session){showApp(false)}});
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>page(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>page(b.dataset.goto)));
$("newWO").addEventListener("click",()=>{notice("woMsg","");$("woForm").reset();$("woDialog").showModal()});
$("newAsset").addEventListener("click",()=>{notice("assetMsg","");$("assetForm").reset();$("assetDialog").showModal()});
$("newPM").addEventListener("click",()=>{notice("pmMsg","");$("pmForm").reset();$("pmDialog").showModal()});
$("newPart").addEventListener("click",()=>{notice("partMsg","");$("partForm").reset();$("partDialog").showModal()});
$("stockMove").addEventListener("click",()=>{notice("moveMsg","");$("moveForm").reset();$("moveDialog").showModal()});
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>b.closest("dialog").close()));
$("woForm").addEventListener("submit",async e=>{
 e.preventDefault();const f=new FormData(e.currentTarget);const asset=assets.find(x=>x.id===f.get("asset_id"));
 const payload={wo_number:"WO-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+Math.random().toString(36).slice(2,7).toUpperCase(),title:f.get("title"),asset_id:f.get("asset_id")||null,asset_name_snapshot:asset?.name||null,work_type:f.get("work_type"),priority:f.get("priority"),location:f.get("location")||asset?.location||null,target_date:f.get("target_date")||null,description:f.get("description")||null,reporter_id:user.id,reporter_name:profile.full_name,department:profile.department};
 const {error}=await sb.from("work_orders").insert(payload);
 if(error){notice("woMsg","Gagal: "+error.message);return}
 $("woDialog").close();await loadAll();page("workorders");
});
$("assetForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!canManage())return;const f=new FormData(e.currentTarget);
 const payload=Object.fromEntries(["asset_code","name","category","location","department","serial_number"].map(k=>[k,f.get(k)||null]));
 const {error}=await sb.from("assets").insert(payload);
 if(error){notice("assetMsg","Gagal: "+error.message);return}
 $("assetDialog").close();await loadAll();
});
$("pmForm").addEventListener("submit",async e=>{e.preventDefault();if(!canManage())return;const f=new FormData(e.currentTarget);const {error}=await sb.from("preventive_schedules").insert({asset_id:f.get("asset_id"),task:f.get("task"),frequency:f.get("frequency"),due_date:f.get("due_date"),assigned_name:f.get("assigned_name")||null,status:"Terjadwal"});if(error){notice("pmMsg","Gagal: "+error.message);return}$("pmDialog").close();await loadAll();});
$("partForm").addEventListener("submit",async e=>{e.preventDefault();if(!canManage())return;const f=new FormData(e.currentTarget);const payload={part_code:f.get("part_code"),name:f.get("name"),category:f.get("category")||null,unit:f.get("unit"),location:f.get("location")||null,min_stock:Number(f.get("min_stock")),current_stock:Number(f.get("initial_stock")),unit_cost:f.get("unit_cost")?Number(f.get("unit_cost")):null};const {error}=await sb.from("spare_parts").insert(payload);if(error){notice("partMsg","Gagal: "+error.message);return}$("partDialog").close();await loadAll();});
$("moveForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const {error}=await sb.rpc("record_spare_part_movement",{p_spare_part_id:f.get("spare_part_id"),p_movement_type:f.get("movement_type"),p_quantity:Number(f.get("quantity")),p_reference:f.get("reference")||null,p_notes:f.get("notes")||null});if(error){notice("moveMsg","Gagal: "+error.message);return}$("moveDialog").close();await loadAll();});
$("woTable").addEventListener("change",async e=>{
 if(!e.target.matches(".statusSelect"))return;
 const id=e.target.dataset.id,status=e.target.value;const {error}=await sb.from("work_orders").update({status,completed_at:status==="completed"?new Date().toISOString():null}).eq("id",id);
 if(error){alert("Gagal memperbarui status: "+error.message);await loadAll();return}await loadAll();
});
$("menuToggle").addEventListener("click",()=>{$("sidebar").classList.toggle("open");$("mobileScrim").classList.toggle("show")});$("mobileScrim").addEventListener("click",closeMobileMenu);
boot();
