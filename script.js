/* =====================================================
   Faktura – script.js
   ===================================================== */

const STORAGE_KEY = 'faktura_data';

// ── helpers ──────────────────────────────────────────
const $ = id => document.getElementById(id);
const val = id => ($(id) ? $(id).value.trim() : '');
const setVal = (id, v) => { if ($(id)) $(id).value = v ?? ''; };

function fmtMoney(n) {
  return n.toLocaleString('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' Kč';
}

function fmtDate(iso) {
  if (!iso) return '–';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

// ── item rows ─────────────────────────────────────────
let items = [{ desc: '', qty: 1, unit: 'ks', price: 0, vat: 21 }];

function renderItemInputs() {
  const list = $('items-list');
  list.innerHTML = `
    <div class="item-row-header">
      <span>Popis</span><span>Množ.</span><span>Jedn.</span>
      <span>Cena/j.</span><span>DPH%</span><span></span>
    </div>`;

  items.forEach((item, i) => {
    const row = document.createElement('div');
    row.className = 'item-row';
    row.innerHTML = `
      <input type="text"   value="${escHtml(item.desc)}"  placeholder="Popis" data-i="${i}" data-f="desc" />
      <input type="number" value="${item.qty}"             min="0"              data-i="${i}" data-f="qty"  />
      <input type="text"   value="${escHtml(item.unit)}"  placeholder="ks"     data-i="${i}" data-f="unit" />
      <input type="number" value="${item.price}"           min="0" step="0.01"  data-i="${i}" data-f="price"/>
      <select data-i="${i}" data-f="vat">
        ${[0,10,15,21].map(r => `<option value="${r}" ${item.vat==r?'selected':''}>${r}</option>`).join('')}
      </select>
      <button class="remove-item" data-i="${i}" title="Odebrat">×</button>`;
    list.appendChild(row);
  });

  // events
  list.querySelectorAll('input, select').forEach(el => {
    el.addEventListener('input', e => {
      const i = +e.target.dataset.i;
      const f = e.target.dataset.f;
      items[i][f] = f === 'desc' || f === 'unit' ? e.target.value : +e.target.value;
      renderInvoice();
    });
  });

  list.querySelectorAll('.remove-item').forEach(btn => {
    btn.addEventListener('click', e => {
      items.splice(+e.target.dataset.i, 1);
      renderItemInputs();
      renderInvoice();
    });
  });
}

function escHtml(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
}

// ── render preview ────────────────────────────────────
function renderInvoice() {
  const isVat = $('inv-vat').checked;
  const inv = $('invoice');

  // toggle VAT columns
  isVat ? inv.classList.remove('no-vat') : inv.classList.add('no-vat');

  // header
  const num = val('inv-number') || '–';
  $('p-inv-number').textContent = 'č. ' + num;
  $('p-inv-date').textContent    = fmtDate(val('inv-date'));
  $('p-inv-due').textContent     = fmtDate(val('inv-due'));
  $('p-inv-vs').textContent      = val('inv-vs') || '–';
  $('p-inv-payment').textContent = val('inv-payment') || '–';

  // supplier
  setText('p-sup-name',    val('sup-name')    || '–');
  setText('p-sup-address', val('sup-address') || '–');
  setText('p-sup-ico',     val('sup-ico')     || '–');
  setText('p-sup-dic',     val('sup-dic')     || '–');
  setText('p-sup-bank',    val('sup-bank')    || '–');
  setText('p-sup-email',   val('sup-email')   || '–');
  setText('p-sup-phone',   val('sup-phone')   || '–');
  setText('p-sup-name-footer', val('sup-name') || '–');
  $('p-sup-dic-line').style.display = val('sup-dic') ? '' : 'none';

  // client
  setText('p-cli-name',    val('cli-name')    || '–');
  setText('p-cli-address', val('cli-address') || '–');
  setText('p-cli-ico',     val('cli-ico')     || '–');
  setText('p-cli-dic',     val('cli-dic')     || '–');
  $('p-cli-dic-line').style.display = val('cli-dic') ? '' : 'none';

  // items table
  const tbody = $('p-items');
  tbody.innerHTML = '';

  if (!items.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#aaa;">Žádné položky.</td></tr>';
  }

  let subtotal = 0;
  const vatBuckets = {}; // vat% → {base, vatAmt}

  items.forEach(item => {
    const lineBase = item.qty * item.price;
    const vatAmt   = isVat ? lineBase * item.vat / 100 : 0;
    const lineTotal = lineBase + vatAmt;
    subtotal += lineTotal;

    if (isVat) {
      if (!vatBuckets[item.vat]) vatBuckets[item.vat] = { base: 0, vatAmt: 0 };
      vatBuckets[item.vat].base   += lineBase;
      vatBuckets[item.vat].vatAmt += vatAmt;
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escHtml(item.desc) || '<em style="color:#aaa">–</em>'}</td>
      <td>${item.qty}</td>
      <td>${escHtml(item.unit)}</td>
      <td>${fmtMoney(item.price)}</td>
      <td class="vat-col">${item.vat} %</td>
      <td>${fmtMoney(lineTotal)}</td>`;
    tbody.appendChild(tr);
  });

  // summary
  const vatRows = $('vat-rows');
  vatRows.innerHTML = '';

  if (isVat) {
    // základ + DPH breakdown
    let totalBase = 0, totalVat = 0;
    Object.entries(vatBuckets).sort((a,b)=>+a[0]-+b[0]).forEach(([rate, { base, vatAmt }]) => {
      totalBase += base;
      totalVat  += vatAmt;
      vatRows.innerHTML += `
        <div class="summary-row"><span>Základ DPH ${rate} %</span><span>${fmtMoney(base)}</span></div>
        <div class="summary-row"><span>DPH ${rate} %</span><span>${fmtMoney(vatAmt)}</span></div>`;
    });
    if (Object.keys(vatBuckets).length > 1) {
      vatRows.innerHTML += `<div class="summary-row"><span>Základ celkem</span><span>${fmtMoney(totalBase)}</span></div>`;
      vatRows.innerHTML += `<div class="summary-row"><span>DPH celkem</span><span>${fmtMoney(totalVat)}</span></div>`;
    }
  }

  $('p-total').textContent = fmtMoney(subtotal);

  // note
  const note = val('inv-note');
  $('p-note-block').style.display = note ? '' : 'none';
  $('p-note').textContent = note;
}

function setText(id, txt) {
  const el = $(id);
  if (el) el.textContent = txt;
}

// ── save / load ───────────────────────────────────────
function collectData() {
  return {
    supName:    val('sup-name'),    supAddress: val('sup-address'),
    supIco:     val('sup-ico'),     supDic:     val('sup-dic'),
    supBank:    val('sup-bank'),    supEmail:   val('sup-email'),
    supPhone:   val('sup-phone'),
    cliName:    val('cli-name'),    cliAddress: val('cli-address'),
    cliIco:     val('cli-ico'),     cliDic:     val('cli-dic'),
    invNumber:  val('inv-number'),  invDate:    val('inv-date'),
    invDue:     val('inv-due'),     invVs:      val('inv-vs'),
    invPayment: val('inv-payment'), invVat:     $('inv-vat').checked,
    invNote:    val('inv-note'),
    items: items.map(i => ({ ...i }))
  };
}

function applyData(d) {
  if (!d) return;
  setVal('sup-name',    d.supName);    setVal('sup-address', d.supAddress);
  setVal('sup-ico',     d.supIco);     setVal('sup-dic',     d.supDic);
  setVal('sup-bank',    d.supBank);    setVal('sup-email',   d.supEmail);
  setVal('sup-phone',   d.supPhone);
  setVal('cli-name',    d.cliName);    setVal('cli-address', d.cliAddress);
  setVal('cli-ico',     d.cliIco);     setVal('cli-dic',     d.cliDic);
  setVal('inv-number',  d.invNumber);  setVal('inv-date',    d.invDate);
  setVal('inv-due',     d.invDue);     setVal('inv-vs',      d.invVs);
  setVal('inv-payment', d.invPayment);
  $('inv-vat').checked = !!d.invVat;
  setVal('inv-note',    d.invNote);
  items = (d.items && d.items.length) ? d.items : [{ desc: '', qty: 1, unit: 'ks', price: 0, vat: 21 }];
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(collectData()));
  showToast('Údaje uloženy ✓');
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) applyData(JSON.parse(raw));
  } catch(e) { /* ignore */ }
}

function resetData() {
  if (!confirm('Opravdu chcete smazat všechna data?')) return;
  localStorage.removeItem(STORAGE_KEY);
  location.reload();
}

// ── toast ─────────────────────────────────────────────
function showToast(msg) {
  let t = document.querySelector('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    document.body.appendChild(t);
    Object.assign(t.style, {
      position:'fixed', bottom:'24px', right:'24px',
      background:'#059669', color:'#fff',
      padding:'10px 18px', borderRadius:'8px',
      fontSize:'14px', fontWeight:'600',
      boxShadow:'0 4px 12px rgba(0,0,0,.2)',
      zIndex:'9999', transition:'opacity .3s'
    });
  }
  t.textContent = msg;
  t.style.opacity = '1';
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2500);
}

// ── init ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // set default dates
  const today = new Date().toISOString().slice(0,10);
  const due   = new Date(Date.now() + 14*24*60*60*1000).toISOString().slice(0,10);
  if (!$('inv-date').value) $('inv-date').value = today;
  if (!$('inv-due').value)  $('inv-due').value  = due;

  loadData();
  renderItemInputs();
  renderInvoice();

  // live update on any input change
  document.querySelectorAll('.form-panel input, .form-panel select, .form-panel textarea')
    .forEach(el => el.addEventListener('input', renderInvoice));
  document.querySelectorAll('.form-panel input[type="checkbox"]')
    .forEach(el => el.addEventListener('change', renderInvoice));

  $('add-item').addEventListener('click', () => {
    items.push({ desc: '', qty: 1, unit: 'ks', price: 0, vat: 21 });
    renderItemInputs();
    renderInvoice();
  });

  $('btn-save').addEventListener('click', saveData);
  $('btn-reset').addEventListener('click', resetData);
  $('btn-print').addEventListener('click', () => window.print());
});
