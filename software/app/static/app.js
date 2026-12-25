"use strict";
const $=s=>document.querySelector(s), app=$("#app");
let ME=null, SHOP={}, LOOK={}, TODAY="", DEVICE_ID="", LAN_IPS=[], PORT=8765;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tk=p=>"৳"+(Number(p||0)/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const paisa=v=>Math.round(parseFloat(v||0)*100)||0;
const qtyFmt=m=>{const q=m/1000;return Number.isInteger(q)?q:q.toFixed(3).replace(/0+$/,"").replace(/\.$/,"")};
async function api(path,opt={}){
  const r=await fetch(path,{headers:{"Content-Type":"application/json"},...opt});
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.error||"Something went wrong.");
  return d;
}
const post=(p,b)=>api(p,{method:"POST",body:JSON.stringify(b||{})});
function toast(msg,err){const t=$("#toast");t.textContent=msg;t.className="show"+(err?" err":"");setTimeout(()=>t.className="",3400)}
function modal(html){$("#modal-card").innerHTML=html;$("#modal").classList.remove("hidden")}
function closeModal(){$("#modal").classList.add("hidden")}
$("#modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal()});
function dhakaClock(){
  try{return new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dhaka",weekday:"long",day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date())}
  catch(e){return new Date().toLocaleString()}
}
function datalist(id,items){return `<datalist id="${id}">${(items||[]).map(x=>`<option value="${esc(x)}">`).join("")}</datalist>`}
const debounce=(fn,ms=450)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}};
const saveDraft=debounce((kind,payload)=>{post("/api/draft",{kind,payload}).catch(()=>{})},450);

/* ---------------- entry: signup first, then blank login ---------------- */
async function boot(){
  const s=await api("/api/status"); TODAY=s.today;
  if(s.first_run) return signupView();
  if(!s.user) return loginView(s.shop_name);
  await enter();
}
function signupView(){
  app.innerHTML=`<div class="center"><div class="card auth">
    <div class="logo">U</div><h1>Admin Sign Up</h1>
    <p class="sub">Set up your shop. Everything starts from Admin.</p>
    <label>Shop name</label><input id="shop" placeholder="Your shop name" autofocus>
    <label>Shop address</label><input id="addr">
    <label>Phone</label><input id="phone">
    <label>Branch name</label><input id="branch" value="Main Branch">
    <label>Your name (Admin)</label><input id="name">
    <label>Username</label><input id="user" autocomplete="username">
    <label>Password</label><input id="pass" type="password" autocomplete="new-password">
    <p class="small muted">From Admin Panel you will create manager/employee accounts, branches, categories and products. Everything starts from here.</p>
    <button class="primary" style="width:100%" onclick="doSignup()">Create Admin Account</button></div></div>`;
}
async function doSignup(){
  try{
    const d=await post("/api/signup",{shop_name:$("#shop").value,shop_address:$("#addr").value,shop_phone:$("#phone").value,
      branch_name:$("#branch").value,admin_name:$("#name").value,username:$("#user").value,password:$("#pass").value});
    modal(`<h2>Save your Recovery Key</h2>
      <p>If Admin password is lost, this key is the only way back. Print it and keep it in 2 safe places. It will not be shown again.</p>
      <div class="recovery">${esc(d.recovery_key)}</div>
      <div class="row" style="margin-top:16px"><button onclick="window.print()">Print</button>
      <button class="primary" onclick="closeModal();enter()">I saved it — Enter Admin Panel</button></div>`);
  }catch(e){toast(e.message,true)}
}
function loginView(shop){
  app.innerHTML=`<div class="center"><div class="card auth">
    <div class="logo">U</div><h1>${esc(shop||"Universal Retail POS")}</h1><p class="sub">${esc(dhakaClock())}</p>
    <label>Username</label><input id="user" autocomplete="username" autofocus>
    <label>Password</label><input id="pass" type="password" autocomplete="current-password"
      onkeydown="if(event.key==='Enter')doLogin()">
    <button class="primary" style="width:100%;margin-top:18px" onclick="doLogin()">Log In</button>
    <button class="ghost" style="width:100%" onclick="recoverView()">Forgot Admin password?</button></div></div>`;
}
async function doLogin(){
  try{await post("/api/login",{username:$("#user").value,password:$("#pass").value});await enter()}
  catch(e){toast(e.message,true)}
}
function recoverView(){
  modal(`<h2>Admin Password Recovery</h2><p class="muted">Use the Recovery Key saved at sign up.</p>
    <label>Admin username</label><input id="r-user">
    <label>Recovery Key</label><input id="r-key" placeholder="XXXX-XXXX-XXXX-XXXX">
    <label>New password</label><input id="r-pass" type="password">
    <div class="row" style="margin-top:16px"><button onclick="closeModal()">Cancel</button>
    <button class="primary" onclick="doRecover()">Set New Password</button></div>`);
}
async function doRecover(){
  try{await post("/api/recover",{username:$("#r-user").value,recovery_key:$("#r-key").value,new_password:$("#r-pass").value});
    closeModal();toast("Password changed. Please log in.");boot()}catch(e){toast(e.message,true)}
}
async function lock(){try{await post("/api/logout")}catch(e){} ME=null;boot()}

/* ---------------- shell ---------------- */
async function enter(){
  const me=await api("/api/me"); ME=me.user; SHOP=me.shop; TODAY=me.today;
  DEVICE_ID=me.device_id||""; LAN_IPS=me.lan_ips||[]; PORT=me.port||8765;
  LOOK=await api("/api/lookups");
  document.body.classList.toggle("lowend",SHOP.performance_mode==="lowend");
  if(ME.role==="cashier") return billingView();
  adminView("dashboard");
}
function topbar(extra=""){
  return `<div class="topbar"><div class="logo">U</div><b>${esc(SHOP.shop_name||"Universal Retail POS")}</b>
    <span class="muted small">${esc(dhakaClock())}</span><div class="spacer"></div>${extra}
    <span class="small">${esc(ME.name)} · ${esc(ME.designation||ME.role)}</span>
    <button onclick="lock()">Lock</button></div>`;
}
const ADMIN_PAGES=[["dashboard","Dashboard"],["products","Products / Inventory"],["customers","Customers / Dealers"],
  ["records","Records / History"],["accounting","Accounting"],["employees","Employees"],["settings","Settings"]];
function adminView(page){
  const pages=ADMIN_PAGES.filter(([k])=>
    k==="dashboard"||k==="records"||ME.permissions[k==="products"?"inventory":k==="customers"?"accounting":k]);
  app.innerHTML=topbar(`<button class="primary" onclick="billingView()">Open Billing Panel</button>`)+
   `<div class="layout"><nav class="sidebar">${pages.map(([k,n])=>
     `<button class="${k===page?"active":""}" onclick="adminView('${k}')">${n}</button>`).join("")}</nav>
    <main class="main" id="main"><p class="muted">Loading…</p></main></div>`;
  ({dashboard:pageDashboard,products:pageProducts,customers:pageCustomers,records:pageRecords,
    accounting:pageAccounting,employees:pageEmployees,settings:pageSettings}[page]||pageDashboard)();
}

/* ---------------- dashboard / accounting ---------------- */
async function pageDashboard(){
  const d=await api(`/api/dashboard?from=${TODAY}&to=${TODAY}`), x=d.dashboard;
  $("#main").innerHTML=`<h1>Dashboard</h1><p class="muted">Today · ${esc(dhakaClock())}</p>
   <div class="grid">
    ${[["Sales today",tk(x.sales_paisa),x.bills+" bills"],["Gross profit",tk(x.gross_profit_paisa),""],
       ["Net profit",tk(x.net_profit_paisa),"after shop expense"],["Cash received",tk(x.cash_received_paisa),""],
       ["Baki / Due",tk(x.due_paisa),""],["Stock value",tk(x.stock_value_paisa),x.products+" products"]]
      .map(([n,v,s])=>`<div class="card"><div class="muted small">${n}</div><div class="kpi">${v}</div><div class="muted small">${s}</div></div>`).join("")}
   </div>
   <h2 style="margin-top:26px">Today's Alerts</h2><p class="muted small">Low stock, expiry, fast and slow products for today.</p>
   ${d.alerts.length?d.alerts.map(a=>`<div class="alert">${esc(a.message)}</div>`).join(""):'<div class="card">No alerts today.</div>'}`;
}
async function pageAccounting(){
  const [d,e]=await Promise.all([api(`/api/dashboard?from=${TODAY.slice(0,8)}01&to=${TODAY}`),api("/api/expenses")]);
  const x=d.dashboard, month=TODAY.slice(0,7);
  $("#main").innerHTML=`<h1>Accounting</h1><p class="muted">This month (${month}) · Retail + paikari hisab</p>
   <div class="grid">${[["Sales",x.sales_paisa],["Gross profit",x.gross_profit_paisa],["Shop expense",x.shop_expense_paisa],
     ["Net shop profit",x.net_profit_paisa],["Personal / cha-nasta",x.personal_expense_paisa],["Cash received",x.cash_received_paisa]]
     .map(([n,v])=>`<div class="card"><div class="muted small">${n}</div><div class="kpi">${tk(v)}</div></div>`).join("")}</div>

   <div class="card" style="margin-top:18px"><h2>Add Expense</h2>
    <div class="row"><div><label>Type</label><select id="ex-kind"><option value="shop">Shop Expense</option><option value="personal">Personal Expense</option></select></div>
    <div><label>Category (custom add: just type new)</label><input id="ex-cat" list="dl-expcat" placeholder="Rent / Cha-Nasta / new…">${datalist("dl-expcat",LOOK.expense_category)}</div>
    <div><label>Amount ৳</label><input id="ex-amt" type="number" step="0.01"></div>
    <div><label>Method</label><input id="ex-method" list="dl-pay" value="Cash">${datalist("dl-pay",LOOK.payment_method)}</div>
    <div><label>Date</label><input id="ex-date" type="date" value="${TODAY}"></div></div>
    <label>Note</label><input id="ex-note">
    <button class="primary" style="margin-top:14px" onclick="addExpense()">Save Expense</button>
    <span class="muted small" id="ex-draft"></span></div>

   <div class="grid" style="margin-top:18px">
    <div class="card"><h3>Monthly Rent / Bills</h3>
      ${e.recurring.map(r=>`<div class="row"><span>${esc(r.name)} · ${tk(r.amount_paisa)} · day ${r.due_day}
        ${r.last_paid_month===month?'<span class="badge">Paid</span>':'<span class="badge warn">Due</span>'}</span>
        <button class="fixed" onclick="payRecurring(${r.id})">Mark Paid</button></div>`).join("")||'<p class="muted">None yet.</p>'}
      <label>Name</label><input id="rc-name" placeholder="Shop Rent">
      <div class="row"><div><label>Amount ৳</label><input id="rc-amt" type="number"></div>
      <div><label>Due day (1 = month start, 30 = month end)</label><input id="rc-day" type="number" value="1"></div></div>
      <button style="margin-top:12px" onclick="addRecurring()">Add Monthly</button></div>
    <div class="card"><h3>Loan</h3>
      ${e.loans.map(l=>`<div class="row"><span>${esc(l.lender)} · paid ${tk(l.paid_paisa)} / ${tk(l.total_paisa)}
        · remaining <b>${tk(l.total_paisa-l.paid_paisa)}</b></span>
        <button class="fixed" onclick="payLoan(${l.id})">Pay</button></div>`).join("")||'<p class="muted">No loan.</p>'}
      <label>Lender</label><input id="ln-name"><div class="row">
      <div><label>Total loan ৳</label><input id="ln-total" type="number"></div>
      <div><label>Monthly installment ৳</label><input id="ln-inst" type="number"></div></div>
      <button style="margin-top:12px" onclick="addLoan()">Add Loan</button></div>
   </div>
   <h2 style="margin-top:24px">Expenses</h2>
   <table><tr><th>Date</th><th>Type</th><th>Category</th><th>Method</th><th class="num">Amount</th></tr>
   ${e.expenses.map(x=>`<tr><td>${x.business_date}</td><td>${x.kind}</td><td>${esc(x.category)}</td><td>${esc(x.method)}</td><td class="num">${tk(x.amount_paisa)}</td></tr>`).join("")}</table>
   <div class="row" style="margin-top:16px">
     <button onclick="location.href='/api/export?kind=sales&from=${TODAY}&to=${TODAY}'">Day Hisab Excel</button>
     <button onclick="location.href='/api/export?kind=sales&from=${month}-01&to=${TODAY}'">Month Hisab Excel</button>
     <button onclick="location.href='/api/export?kind=expenses&from=${month}-01&to=${TODAY}'">Expenses Excel</button>
     ${ME.permissions.settings?`<button class="danger" onclick="closeMonth()">Close Month ${month}</button>`:""}
   </div>`;
  // restore expense draft (power-cut recovery)
  const dr=await api("/api/draft?kind=expense");
  if(dr.draft&&dr.draft.cat){$("#ex-cat").value=dr.draft.cat;$("#ex-amt").value=dr.draft.amt||"";
    $("#ex-note").value=dr.draft.note||"";$("#ex-draft").textContent="Recovered draft from before — continue from here."}
  ["ex-cat","ex-amt","ex-note"].forEach(id=>$("#"+id).addEventListener("input",()=>
    saveDraft("expense",{cat:$("#ex-cat").value,amt:$("#ex-amt").value,note:$("#ex-note").value})));
}
async function addExpense(){try{await post("/api/expenses",{kind:$("#ex-kind").value,category:$("#ex-cat").value,
  amount_paisa:paisa($("#ex-amt").value),method:$("#ex-method").value,business_date:$("#ex-date").value,note:$("#ex-note").value});
  toast("Expense saved.");pageAccounting()}catch(e){toast(e.message,true)}}
async function addRecurring(){try{await post("/api/recurring",{name:$("#rc-name").value,category:$("#rc-name").value,
  amount_paisa:paisa($("#rc-amt").value),due_day:$("#rc-day").value});pageAccounting()}catch(e){toast(e.message,true)}}
async function payRecurring(id){try{await post(`/api/recurring/${id}/pay`);toast("Paid and added to expenses.");pageAccounting()}catch(e){toast(e.message,true)}}
async function addLoan(){try{await post("/api/loans",{lender:$("#ln-name").value,total_paisa:paisa($("#ln-total").value),
  installment_paisa:paisa($("#ln-inst").value)});pageAccounting()}catch(e){toast(e.message,true)}}
async function payLoan(id){const a=prompt("Loan payment amount ৳");if(!a)return;
  try{await post(`/api/loans/${id}/pay`,{amount_paisa:paisa(a)});pageAccounting()}catch(e){toast(e.message,true)}}
async function closeMonth(){if(!confirm("Close this month? Old month will lock. Admin can unlock from Settings."))return;
  try{await post("/api/month/close",{month:TODAY.slice(0,7)});toast("Month closed/locked.")}catch(e){toast(e.message,true)}}

/* ---------------- products / inventory ---------------- */
async function pageProducts(){
  const d=await api("/api/products");
  $("#main").innerHTML=`<h1>Products / Inventory Entry</h1>
   <div class="card"><h2>Add Product</h2><p class="muted small">Custom add everywhere: type a new category/brand/unit/supplier and it will be added. Barcode blank = auto-generate.</p>
    <div class="row"><div><label>Product name</label><input id="p-name"></div>
    <div><label>Category</label><input id="p-cat" list="dl-cat">${datalist("dl-cat",LOOK.category)}</div>
    <div><label>Brand</label><input id="p-brand" list="dl-brand">${datalist("dl-brand",LOOK.brand)}</div>
    <div><label>Unit</label><input id="p-unit" list="dl-unit" value="pcs">${datalist("dl-unit",LOOK.unit)}</div></div>
    <div class="row"><div><label>Supplier</label><input id="p-sup" list="dl-sup">${datalist("dl-sup",LOOK.supplier)}</div>
    <div><label>Barcode (blank = auto)</label><input id="p-bar"></div>
    <div><label>Expiry date</label><input id="p-exp" type="date"></div></div>
    <div class="row"><div><label>Cost ৳</label><input id="p-cost" type="number" step="0.01"></div>
    <div><label>Retail price ৳</label><input id="p-retail" type="number" step="0.01"></div>
    <div><label>Paikari / wholesale ৳</label><input id="p-whole" type="number" step="0.01"></div>
    <div><label>Stock qty</label><input id="p-stock" type="number" step="0.001"></div>
    <div><label>Low-stock alert below</label><input id="p-reorder" type="number" step="0.001"></div></div>
    <button class="primary" style="margin-top:14px" onclick="addProduct()">Save Product</button>
    <span class="muted small" id="p-draft"></span></div>
   <h2 style="margin-top:24px">Stock</h2>
   <table><tr><th>Product</th><th>Category</th><th>Barcode</th><th class="num">Stock</th><th class="num">Retail</th><th class="num">Paikari</th><th></th></tr>
   ${d.products.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.category)}</td><td>${esc(p.barcode)}</td>
     <td class="num">${qtyFmt(p.stock_milli)} ${esc(p.unit)}</td><td class="num">${tk(p.retail_paisa)}</td>
     <td class="num">${tk(p.wholesale_paisa)}</td>
     <td><button onclick="labelPrint('${esc(p.name)}','${esc(p.barcode)}',${p.retail_paisa})">Label</button></td></tr>`).join("")}</table>`;
  const dr=await api("/api/draft?kind=product");
  if(dr.draft&&dr.draft.name){$("#p-name").value=dr.draft.name;$("#p-cat").value=dr.draft.cat||"";
    $("#p-retail").value=dr.draft.retail||"";$("#p-stock").value=dr.draft.stock||"";
    $("#p-draft").textContent="Recovered draft from before — continue from here.";$("#p-name").focus()}
  ["p-name","p-cat","p-retail","p-stock"].forEach(id=>$("#"+id).addEventListener("input",()=>
    saveDraft("product",{name:$("#p-name").value,cat:$("#p-cat").value,retail:$("#p-retail").value,stock:$("#p-stock").value})));
}
async function addProduct(){
  try{const d=await post("/api/products",{name:$("#p-name").value,category:$("#p-cat").value,brand:$("#p-brand").value,
    unit:$("#p-unit").value,supplier:$("#p-sup").value,barcode:$("#p-bar").value,expiry:$("#p-exp").value,
    cost_paisa:paisa($("#p-cost").value),retail_paisa:paisa($("#p-retail").value),wholesale_paisa:paisa($("#p-whole").value),
    stock_milli:Math.round(parseFloat($("#p-stock").value||0)*1000),reorder_milli:Math.round(parseFloat($("#p-reorder").value||0)*1000)});
    toast(`Saved. Barcode: ${d.product.barcode}`);LOOK=await api("/api/lookups");pageProducts();
  }catch(e){toast(e.message,true)}
}
function labelPrint(name,barcode,price){
  const bars=barcode.split("").map(d=>`<span style="display:inline-block;width:${2+Number(d)%3}px;height:44px;background:#000;margin-right:2px"></span>`).join("");
  modal(`<div class="receipt c"><b>${esc(name)}</b><br>${tk(price)}<br><div style="margin:8px 0">${bars}</div>${esc(barcode)}</div>
   <div class="row" style="margin-top:14px"><button onclick="closeModal()">Close</button>
   <button class="primary" onclick="window.print()">Print Label</button></div>`);
}

/* ---------------- customers / records ---------------- */
async function pageCustomers(){
  const d=await api("/api/customers");
  $("#main").innerHTML=`<h1>Customers / Dealers</h1>
   <div class="card"><h2>Add Customer / Dealer</h2>
    <div class="row"><div><label>Name</label><input id="c-name"></div>
    <div><label>Type (custom)</label><input id="c-type" list="dl-ctype" value="retail">${datalist("dl-ctype",LOOK.customer_type||["retail","dealer"])}</div>
    <div><label>Phone</label><input id="c-phone"></div><div><label>bKash/Nagad</label><input id="c-bkash"></div>
    <div><label>Credit limit ৳ (0 = no limit)</label><input id="c-limit" type="number"></div></div>
    <button class="primary" style="margin-top:14px" onclick="addCustomer()">Save</button></div>
   <table style="margin-top:18px"><tr><th>Name</th><th>Type</th><th>Phone</th><th class="num">Baki / Due</th><th></th></tr>
   ${d.customers.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.type)}</td><td>${esc(c.phone)}</td>
     <td class="num">${tk(c.due_paisa)}</td>
     <td>${c.due_paisa?`<button onclick="collectDue(${c.id})">Collect Due</button>`:""}</td></tr>`).join("")}</table>`;
}
async function addCustomer(){try{await post("/api/customers",{name:$("#c-name").value,type:$("#c-type").value,
  phone:$("#c-phone").value,bkash:$("#c-bkash").value,credit_limit_paisa:paisa($("#c-limit").value)});
  toast("Customer saved.");pageCustomers()}catch(e){toast(e.message,true)}}
async function collectDue(id){const a=prompt("Due collection amount ৳");if(!a)return;
  const m=prompt("Payment method","Cash")||"Cash";
  try{const d=await post("/api/due/collect",{customer_id:id,amount_paisa:paisa(a),method:m});
  toast(`Collected ${tk(d.collected_paisa)}. Due left ${tk(d.due_paisa)}`);pageCustomers()}catch(e){toast(e.message,true)}}

async function pageRecords(){
  $("#main").innerHTML=`<h1>Records / History</h1><p class="muted">Every invoice number is kept. Cancelled bills are not erased.</p>
   <div class="row"><input id="r-q" placeholder="Search invoice number or customer…" onkeydown="if(event.key==='Enter')loadRecords()">
   <button class="fixed primary" onclick="loadRecords()">Search</button></div><div id="r-list" style="margin-top:16px"></div>`;
  loadRecords();
}
async function loadRecords(){
  const q=$("#r-q")?$("#r-q").value:"";
  const d=await api("/api/sales?q="+encodeURIComponent(q));
  $("#r-list").innerHTML=`<table><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Type</th><th>Status</th><th class="num">Grand</th><th class="num">Due</th><th></th></tr>
   ${d.sales.map(s=>`<tr><td><b>${esc(s.invoice_no)}</b></td><td>${s.business_date}</td><td>${esc(s.customer_name||"Walk-in")}</td>
    <td>${s.sale_type}</td><td><span class="badge ${s.status==="cancelled"?"bad":s.status==="due"?"warn":""}">${s.status}</span></td>
    <td class="num">${tk(s.grand_paisa)}</td><td class="num">${tk(s.due_paisa)}</td>
    <td><button onclick="viewSale(${s.id})">View</button></td></tr>`).join("")}</table>`;
}
async function viewSale(id){
  const d=await api("/api/sales/"+id); showReceipt(d.sale,true);
}
function showReceipt(s,fromRecord){
  const canCancel=ME&&ME.permissions.accounting&&s.status!=="cancelled";
  modal(`<div class="receipt"><div class="c"><b style="font-size:18px">${esc(SHOP.shop_name||"")}</b><br>
    ${esc(SHOP.shop_address||"")}<br>${esc(SHOP.shop_phone||"")}</div><hr>
    Invoice <span class="r">${esc(s.invoice_no)}</span><br>Date <span class="r">${s.business_date}</span><br>
    Customer <span class="r">${esc(s.customer_name||"Walk-in Customer")}</span><hr>
    ${s.items.map(i=>`${esc(i.name)}<span class="r">${tk(i.net_paisa)}</span><br>&nbsp;&nbsp;${qtyFmt(i.qty_milli)} × ${tk(i.unit_paisa)}<br>`).join("")}
    <hr>Subtotal <span class="r">${tk(s.subtotal_paisa)}</span><br>
    ${s.discount_paisa?`Discount <span class="r">-${tk(s.discount_paisa)}</span><br>`:""}
    <b>Grand Total <span class="r">${tk(s.grand_paisa)}</span></b><br>
    Paid <span class="r">${tk(s.paid_given_paisa)}</span><br>
    Change Back <span class="r">${tk(s.change_paisa)}</span><br>
    ${s.due_paisa?`Due / Baki <span class="r">${tk(s.due_paisa)}</span><br>`:""}
    Payment <span class="r">${s.payments.map(p=>esc(p.method)+" "+tk(p.amount_paisa)).join(", ")||"—"}</span>
    ${s.status==="cancelled"?'<hr><div class="c"><b>CANCELLED</b></div>':""}
    <hr><div class="c">${esc(SHOP.receipt_footer||"Thank you! Please come again.")}</div></div>
   <div class="row" style="margin-top:16px"><button onclick="closeModal()">Close</button>
    ${canCancel?`<button class="danger" onclick="cancelSale(${s.id})">Cancel Bill</button>`:""}
    <button class="primary" onclick="window.print()">Print</button></div>`);
}
async function cancelSale(id){const r=prompt("Cancel reason");if(r===null)return;
  try{await post(`/api/sales/${id}/cancel`,{reason:r});closeModal();toast("Bill cancelled. Record kept, stock returned.");loadRecords()}
  catch(e){toast(e.message,true)}}

/* ---------------- employees / settings ---------------- */
async function pageEmployees(){
  const d=await api("/api/employees");
  $("#main").innerHTML=`<h1>Employees</h1><p class="muted">Admin creates accounts here. Employees see only their branch and own history.</p>
   <div class="card"><h2>Add Employee</h2>
    <div class="row"><div><label>Name</label><input id="e-name"></div>
    <div><label>Designation (custom)</label><input id="e-desig" list="dl-desig">${datalist("dl-desig",LOOK.designation)}</div>
    <div><label>Role</label><select id="e-role"><option value="cashier">Cashier (billing only)</option><option value="manager">Manager (delegated control)</option></select></div>
    <div><label>Branch</label><select id="e-branch">${d.branches.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join("")}</select></div></div>
    <div class="row"><div><label>Username</label><input id="e-user"></div>
    <div><label>Password (tell the employee)</label><input id="e-pass" type="text"></div></div>
    <button class="primary" style="margin-top:14px" onclick="addEmployee()">Create Account</button></div>
   <table style="margin-top:18px"><tr><th>Name</th><th>Username</th><th>Designation</th><th>Role</th><th>Branch</th></tr>
   ${d.employees.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.username)}</td><td>${esc(e.designation)}</td><td>${e.role}</td>
     <td>${esc((d.branches.find(b=>b.id===e.branch_id)||{}).name||"")}</td></tr>`).join("")}</table>`;
}
async function addEmployee(){try{await post("/api/employees",{name:$("#e-name").value,designation:$("#e-desig").value,
  role:$("#e-role").value,branch_id:$("#e-branch").value,username:$("#e-user").value,password:$("#e-pass").value});
  toast("Employee account created.");pageEmployees()}catch(e){toast(e.message,true)}}

async function pageSettings(){
  const phoneLinks=LAN_IPS.length?LAN_IPS.map(ip=>`http://${ip}:${PORT}`).join("<br>"):"Start the software with the Windows launcher, then this address will show here.";
  $("#main").innerHTML=`<h1>Settings</h1>
   <div class="card"><h2>Shop & Receipt</h2>
    <label>Shop name</label><input id="s-name" value="${esc(SHOP.shop_name||"")}">
    <label>Address</label><input id="s-addr" value="${esc(SHOP.shop_address||"")}">
    <label>Phone</label><input id="s-phone" value="${esc(SHOP.shop_phone||"")}">
    <label>Receipt footer (custom)</label><input id="s-footer" value="${esc(SHOP.receipt_footer||"Thank you! Please come again.")}">
    <label>Performance</label><select id="s-perf"><option value="normal">Normal (smooth animation)</option>
      <option value="lowend" ${SHOP.performance_mode==="lowend"?"selected":""}>Low-End PC mode (less animation, faster)</option></select>
    <button class="primary" style="margin-top:14px" onclick="saveSettings()">Save Settings</button></div>

   <div class="card" style="margin-top:18px"><h2>Phone Use</h2>
    <p class="muted">Keep this PC on and connect the phone to the same Wi-Fi. Open this address in the phone browser,
    then log in with your own username and password. Add it to the phone home screen for one-tap opening.</p>
    <div class="recovery" style="font-size:19px;letter-spacing:0">${phoneLinks}</div>
    <p class="muted small">Employee accounts work the same on phone: billing only, own history only.
    If Windows Firewall asks, allow Universal Retail POS on the private network.</p></div>

   <div class="card" style="margin-top:18px"><h2>Connection & Cloud (Future)</h2>
    <p class="muted">This PC is the server and all data is saved here. The software works fully without internet.
    Cloud is arranged for the future and is <b>off</b> — nothing is uploaded anywhere.</p>
    <div class="row"><div><label>Cloud sync</label>
      <select id="s-cloud" disabled><option value="off" selected>Off — data stays on this PC</option>
      <option value="on">On (future cloud version)</option></select></div>
    <div><label>Device name</label><input id="s-device" value="${esc(SHOP.device_name||"Main PC")}"></div>
    <div><label>Device ID</label><input value="${esc(DEVICE_ID)}" readonly></div></div>
    <label>Future cloud server address</label><input id="s-cloud-url" placeholder="https://your-cloud-server.example" value="${esc(SHOP.cloud_server_url||"")}">
    <div class="row"><div><label>Future cloud account</label><input id="s-cloud-account" value="${esc(SHOP.cloud_account||"")}"></div>
    <div><label>Workspace / shop ID</label><input id="s-cloud-workspace" value="${esc(SHOP.cloud_workspace||"")}"></div></div>
    <p class="muted small">Branch invoice prefixes (like MAIN-1001) keep bill numbers separate, so branches can merge later without clash.
    You can already move records between PCs with a sync bundle file.</p>
    <div class="row">
      <button onclick="location.href='/api/sync/export'">Export Sync Bundle</button>
      <label class="fixed" style="margin:0">Import Sync Bundle
        <input type="file" accept=".json,application/json" onchange="importBundle(this)" style="margin-top:6px"></label>
    </div></div>

   <div class="card" style="margin-top:18px"><h2>Branch</h2>
    <div class="row"><div><label>New branch name</label><input id="b-name"></div>
    <div><label>Invoice prefix</label><input id="b-prefix" placeholder="MAIN"></div>
    <button class="fixed" onclick="addBranch()">Add Branch</button></div></div>
   <div class="card" style="margin-top:18px"><h2>Backup, Export & Privacy</h2>
    <p class="muted">Database auto-backs up daily in the <b>data/backups</b> folder (last 14 days).
    No AI, no tracking. If power goes, completed entries and unfinished drafts are recovered.</p>
    <div class="row"><button onclick="location.href='/api/backup'">Download Database Backup</button>
    <button onclick="location.href='/api/export?kind=products'">Products Excel</button>
    <button onclick="unlockMonth()">Unlock Month</button></div></div>
   <div class="card" style="margin-top:18px"><h2>Audit Log</h2><div id="audit">Loading…</div></div>`;
  const a=await api("/api/audit");
  $("#audit").innerHTML=`<table><tr><th>Time</th><th>Who</th><th>Action</th><th>Detail</th></tr>
   ${a.audit.slice(0,40).map(x=>`<tr><td>${esc(x.created_at)}</td><td>${esc(x.user_name||"")}</td><td>${esc(x.action)}</td><td>${esc(x.detail)}</td></tr>`).join("")}</table>`;
}
async function importBundle(input){
  const file=input.files[0]; if(!file)return;
  try{
    const bundle=JSON.parse(await file.text());
    const d=await post("/api/sync/import",{bundle});
    const added=Object.values(d.result.added).reduce((a,b)=>a+b,0);
    toast(`Sync bundle imported. ${added} new records added, duplicates skipped.`);
    LOOK=await api("/api/lookups");
  }catch(e){toast(e.message,true)}
  input.value="";
}
async function saveSettings(){try{await post("/api/settings",{shop_name:$("#s-name").value,shop_address:$("#s-addr").value,
  shop_phone:$("#s-phone").value,receipt_footer:$("#s-footer").value,performance_mode:$("#s-perf").value,device_name:$("#s-device").value,cloud_server_url:$("#s-cloud-url").value,cloud_account:$("#s-cloud-account").value,cloud_workspace:$("#s-cloud-workspace").value});
  toast("Settings saved.");enter()}catch(e){toast(e.message,true)}}
async function addBranch(){try{await post("/api/branches",{name:$("#b-name").value,prefix:$("#b-prefix").value});
  toast("Branch added.");LOOK=await api("/api/lookups")}catch(e){toast(e.message,true)}}
async function unlockMonth(){const m=prompt("Month to unlock (YYYY-MM)",TODAY.slice(0,7));if(!m)return;
  try{await post("/api/month/unlock",{month:m});toast("Month unlocked.")}catch(e){toast(e.message,true)}}

/* ---------------- Billing Panel (NO sidebar, NO Admin option) ---------------- */
let CART=[], RESULTS=[], SEL=0, CUSTOMERS=[], RECEIVED_SEL=-1;
async function billingView(tab="bill"){
  CUSTOMERS=(await api("/api/customers")).customers;
  app.innerHTML=topbar(`<div class="tabs">
      <button class="${tab==="bill"?"active":""}" onclick="billingView('bill')">Bill</button>
      <button class="${tab==="history"?"active":""}" onclick="billingView('history')">My Billing History</button></div>`)
    +`<main class="main" id="main"></main>`;
  if(tab==="history") return billingHistory();
  $("#main").innerHTML=`<div class="pos">
   <div class="card">
    <div class="row"><div><label>Sale type</label><select id="sale-type" onchange="renderCart()">
      <option value="retail">Retail</option><option value="wholesale">Paikari / Wholesale</option></select></div>
     <div><label>Customer</label><select id="customer"><option value="">Walk-in Customer</option>
      ${CUSTOMERS.map(c=>`<option value="${c.id}">${esc(c.name)} (${esc(c.type)})${c.due_paisa?" · due "+tk(c.due_paisa):""}</option>`).join("")}</select></div></div>
    <label>Product Name / Barcode</label>
    <div class="searchwrap"><input id="search" placeholder="Type product name or scan barcode…" autocomplete="off">
      <div class="results" id="results" style="display:none"></div></div>
    <p class="muted small">Arrow Up/Down select · Enter add · Numpad + / − quantity · Enter step-by-step to payment</p>
    <div id="cart"></div>
   </div>
   <div class="card">
    <div class="muted small">Grand Total</div><div class="total" id="grand">৳0.00</div>
    <label>Discount ৳</label><input id="bill-disc" type="number" step="0.01" value="0" oninput="renderTotals()">
    <label>Payment Method</label>
    <input id="method" list="dl-pay2" value="Cash">${datalist("dl-pay2",LOOK.payment_method)}
    <label>Amount — customer gave ৳</label><input id="amount" type="number" step="0.01">
    <div id="received"></div>
    <div class="row" style="margin-top:12px"><div>Change Back<div class="total" id="change" style="font-size:22px">৳0.00</div></div>
     <div>Due / Baki<div class="total" id="due" style="font-size:22px">৳0.00</div></div></div>
    <button class="primary" id="settle" style="width:100%;padding:16px;font-size:17px;margin-top:14px" onclick="settle()">Settle · Done</button>
    <p class="muted small" id="draft-note"></p>
   </div></div>`;
  const search=$("#search");
  search.addEventListener("input",debounce(async()=>{
    const q=search.value.trim();
    if(!q){$("#results").style.display="none";return}
    RESULTS=(await api("/api/products?q="+encodeURIComponent(q))).products; SEL=0; renderResults();
  },160));
  search.addEventListener("keydown",e=>{
    if(e.key==="ArrowDown"){e.preventDefault();SEL=Math.min(SEL+1,RESULTS.length-1);renderResults()}
    else if(e.key==="ArrowUp"){e.preventDefault();SEL=Math.max(SEL-1,0);renderResults()}
    else if(e.key==="Enter"){e.preventDefault();
      if(RESULTS[SEL]) addToCart(RESULTS[SEL]);
      else if(CART.length) $("#method").focus();
    }
    else if(e.key==="+"||e.key==="Add"){adjustLast(1)}
    else if(e.key==="-"||e.key==="Subtract"){adjustLast(-1)}
  });
  // Enter step-by-step: Method (Cash default, no popup) -> Amount -> Received/Settle
  $("#method").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("#amount").focus();$("#amount").select()}});
  $("#amount").addEventListener("input",renderTotals);
  $("#amount").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();RECEIVED_SEL=0;renderTotals();$("#settle").focus()}});
  // Recover unfinished bill draft (power cut / crash)
  const dr=await api("/api/draft?kind=pos");
  if(dr.draft&&dr.draft.cart&&dr.draft.cart.length){
    CART=dr.draft.cart; $("#sale-type").value=dr.draft.sale_type||"retail";
    if(dr.draft.customer) $("#customer").value=dr.draft.customer;
    $("#draft-note").textContent="Recovered unfinished bill from before — continue from here.";
  }
  renderCart(); search.focus();
}
function renderResults(){
  const box=$("#results");
  if(!RESULTS.length){box.innerHTML='<div>No product found. Check name/barcode.</div>';box.style.display="block";return}
  const whole=$("#sale-type").value==="wholesale";
  box.innerHTML=RESULTS.map((p,i)=>`<div class="${i===SEL?"sel":""}" onclick="addToCart(RESULTS[${i}])">
    <span>${esc(p.name)} <span class="small">· stock ${qtyFmt(p.stock_milli)} ${esc(p.unit)}</span></span>
    <b>${tk(whole&&p.wholesale_paisa?p.wholesale_paisa:p.retail_paisa)}</b></div>`).join("");
  box.style.display="block";
}
function addToCart(p){
  const whole=$("#sale-type").value==="wholesale";
  const found=CART.find(i=>i.product_id===p.id);
  if(found) found.qty_milli+=1000;
  else CART.push({product_id:p.id,name:p.name,unit:p.unit,stock_milli:p.stock_milli,qty_milli:1000,
    unit_paisa:whole&&p.wholesale_paisa?p.wholesale_paisa:p.retail_paisa,discount_paisa:0});
  $("#search").value="";$("#results").style.display="none";RESULTS=[];
  renderCart();$("#search").focus();
}
function adjustLast(d){if(!CART.length)return;const i=CART[CART.length-1];
  i.qty_milli=Math.max(0,i.qty_milli+d*1000);if(!i.qty_milli)CART.pop();renderCart()}
function cartTotals(){
  const sub=CART.reduce((a,i)=>a+Math.round(i.qty_milli*i.unit_paisa/1000),0);
  const lineDisc=CART.reduce((a,i)=>a+(i.discount_paisa||0),0);
  const billDisc=paisa($("#bill-disc")?$("#bill-disc").value:0);
  return {sub,grand:Math.max(0,sub-lineDisc-billDisc)};
}
function renderCart(){
  const box=$("#cart"); if(!box)return;
  if(!CART.length){box.innerHTML='<p class="muted" style="padding:34px 0;text-align:center">Bill area is empty.<br>Search a product above to start.</p>'}
  else box.innerHTML=`<table><tr><th>Product</th><th>Tran. Qty</th><th>In Stock</th><th>M.R.P</th><th>Adjust M.R.P (total)</th><th>Disc. ৳</th><th class="num">Net Total</th><th></th></tr>
   ${CART.map((i,idx)=>{const net=Math.round(i.qty_milli*i.unit_paisa/1000)-(i.discount_paisa||0);
     return `<tr><td>${esc(i.name)}</td>
     <td><input style="width:76px" type="number" step="0.001" value="${qtyFmt(i.qty_milli)}" onchange="setQty(${idx},this.value)"></td>
     <td>${qtyFmt(i.stock_milli)}</td><td>${tk(i.unit_paisa)}</td>
     <td><input style="width:96px" type="number" step="0.01" value="${(Math.round(i.qty_milli*i.unit_paisa/1000)/100).toFixed(2)}" onchange="setAdjust(${idx},this.value)"></td>
     <td><input style="width:76px" type="number" step="0.01" value="${(i.discount_paisa/100).toFixed(2)}" onchange="setDisc(${idx},this.value)"></td>
     <td class="num"><b>${tk(net)}</b></td>
     <td><button onclick="CART.splice(${idx},1);renderCart()">✕</button></td></tr>`}).join("")}</table>`;
  renderTotals();
  saveDraft("pos",{cart:CART,sale_type:$("#sale-type").value,customer:$("#customer").value});
}
function setQty(idx,v){CART[idx].qty_milli=Math.max(0,Math.round(parseFloat(v||0)*1000));renderCart()}
function setAdjust(idx,v){const i=CART[idx];if(i.qty_milli>0)i.unit_paisa=Math.round(paisa(v)*1000/i.qty_milli);renderCart()}
function setDisc(idx,v){CART[idx].discount_paisa=paisa(v);renderCart()}
function renderTotals(){
  const {grand}=cartTotals(), amt=paisa($("#amount")?$("#amount").value:0);
  if($("#grand"))$("#grand").textContent=tk(grand);
  if($("#change"))$("#change").textContent=tk(Math.max(0,amt-grand));
  if($("#due"))$("#due").textContent=tk(Math.max(0,grand-amt));
  const rec=$("#received");
  if(rec) rec.innerHTML=amt?`<label>Received</label>
    <div class="payline ${RECEIVED_SEL===0?"sel":""}" onclick="RECEIVED_SEL=0;renderTotals()">
      ${esc($("#method").value||"Cash")} · <b>${tk(amt)}</b></div>`:"";
}
async function settle(){
  if(!CART.length)return toast("Bill is empty — add a product first.",true);
  const amt=paisa($("#amount").value);
  try{
    const d=await post("/api/sales",{sale_type:$("#sale-type").value,
      customer_id:$("#customer").value||null,discount_paisa:paisa($("#bill-disc").value),
      items:CART.map(i=>({product_id:i.product_id,qty_milli:i.qty_milli,unit_paisa:i.unit_paisa,discount_paisa:i.discount_paisa||0})),
      payments:amt?[{method:$("#method").value||"Cash",amount_paisa:amt}]:[]});
    CART=[];RECEIVED_SEL=-1;showReceipt(d.sale);
    const note=$("#draft-note"); if(note)note.textContent="";
    billingView("bill");
  }catch(e){toast(e.message,true)}
}
async function billingHistory(){
  const d=await api("/api/sales");
  $("#main").innerHTML=`<h1>My Billing History</h1><p class="muted">Only your bills, your branch.</p>
   <table><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Status</th><th class="num">Grand</th><th class="num">Due</th><th></th></tr>
   ${d.sales.map(s=>`<tr><td><b>${esc(s.invoice_no)}</b></td><td>${s.business_date}</td><td>${esc(s.customer_name||"Walk-in")}</td>
    <td>${s.status}</td><td class="num">${tk(s.grand_paisa)}</td><td class="num">${tk(s.due_paisa)}</td>
    <td><button onclick="viewSale(${s.id})">View / Reprint</button></td></tr>`).join("")}</table>`;
}
boot().catch(e=>{app.innerHTML=`<div class="center"><div class="card auth"><h1>Cannot start</h1><p>${esc(e.message)}</p></div></div>`});
