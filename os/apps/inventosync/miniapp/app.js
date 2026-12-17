// Telegram Mini App e-commerce — reads products from /api/products,
// builds a cart, calls /api/checkout to receive an invoice link.

const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

const view = document.getElementById('view');
const cartBtn = document.getElementById('cart-btn');
const cartCount = document.getElementById('cart-count');
const cartSheet = document.getElementById('cart-sheet');
const cartClose = document.getElementById('cart-close');
const cartLines = document.getElementById('cart-lines');
const cartTotal = document.getElementById('cart-total');
const checkoutBtn = document.getElementById('checkout-btn');

const state = {
  products: [],
  cart: new Map(), // id → qty
  current: null
};

// ------- bootstrap -------
init();

async function init() {
  try {
    const r = await fetch('/os/apps/inventosync/api/products');
    const data = await r.json();
    state.products = data.products || [];
    renderList();
  } catch (e) {
    view.innerHTML = `<div class="empty"><h1>Offline</h1><p>${escape(e.message)}</p></div>`;
  }
}

// ------- list -------
function renderList() {
  if (!state.products.length) {
    view.innerHTML = `<div class="empty"><h1>No products yet</h1><p>The CMS hasn't pushed any inventory yet. Configure connections in the admin and trigger a sync.</p></div>`;
    return;
  }
  view.innerHTML = `
    <div class="grid">
      ${state.products.map(p => cardHTML(p)).join('')}
    </div>
  `;
  view.querySelectorAll('[data-open]').forEach(el => {
    el.addEventListener('click', () => openDetail(el.dataset.open));
  });
  view.querySelectorAll('[data-add]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      addToCart(btn.dataset.add);
    });
  });
}

function cardHTML(p) {
  const stock = p.stock ?? 0;
  const stockBadge = stock === 0
    ? `<span class="badge out">Out</span>`
    : stock <= 5 ? `<span class="badge low">${stock} left</span>`
    : `<span class="badge ok">In stock</span>`;
  const img = p.image ? `style="background-image:url('${p.image}')"` : '';
  return `
    <div class="card" data-open="${p.id}">
      <div class="card-img" ${img}>${stockBadge}</div>
      <div class="card-body">
        <div class="card-name">${escape(p.name)}</div>
        <div class="card-price">${fmt(p.price)} ${p.currency || 'EUR'}</div>
        <button class="card-add" data-add="${p.id}" ${stock === 0 ? 'disabled' : ''}>
          ${stock === 0 ? 'unavailable' : '+ add to cart'}
        </button>
      </div>
    </div>
  `;
}

// ------- detail -------
function openDetail(id) {
  const p = state.products.find(x => x.id === id);
  if (!p) return;
  state.current = p;
  tg?.BackButton?.show();
  tg?.BackButton?.onClick(closeDetail);
  view.innerHTML = `
    <div class="detail">
      <button class="back" id="back-btn">← back</button>
      <div class="hero" style="${p.image ? `background-image:url('${p.image}')` : ''}"></div>
      <h1>${escape(p.name)}</h1>
      <div class="price">${fmt(p.price)} ${p.currency || 'EUR'} · stock ${p.stock ?? 0}</div>
      <div class="desc">${escape(p.description || 'No description provided.')}</div>
      <button class="primary" id="detail-add" ${p.stock === 0 ? 'disabled' : ''}>
        ${p.stock === 0 ? 'unavailable' : 'add to cart'}
      </button>
    </div>
  `;
  document.getElementById('back-btn').addEventListener('click', closeDetail);
  document.getElementById('detail-add').addEventListener('click', () => {
    addToCart(p.id);
  });
}
function closeDetail() {
  tg?.BackButton?.hide();
  state.current = null;
  renderList();
}

// ------- cart -------
function addToCart(id) {
  const p = state.products.find(x => x.id === id);
  if (!p) return;
  const have = state.cart.get(id) || 0;
  if (have >= (p.stock ?? 0)) return toast('Stock limit reached', true);
  state.cart.set(id, have + 1);
  renderCartCount();
  toast(`Added · ${p.name}`);
  tg?.HapticFeedback?.impactOccurred('light');
}
function renderCartCount() {
  const n = [...state.cart.values()].reduce((a, b) => a + b, 0);
  cartCount.textContent = n;
}

cartBtn.addEventListener('click', () => {
  renderCartLines();
  cartSheet.hidden = false;
});
cartClose.addEventListener('click', () => { cartSheet.hidden = true; });

function renderCartLines() {
  if (state.cart.size === 0) {
    cartLines.innerHTML = `<p class="mono" style="color:var(--muted);padding:24px 0;text-align:center;font-size:12px;text-transform:uppercase;letter-spacing:0.15em;">cart is empty</p>`;
    cartTotal.textContent = '0.00';
    checkoutBtn.disabled = true;
    return;
  }
  let total = 0; let currency = 'EUR';
  cartLines.innerHTML = [...state.cart.entries()].map(([id, qty]) => {
    const p = state.products.find(x => x.id === id);
    if (!p) return '';
    total += p.price * qty;
    currency = p.currency || currency;
    return `
      <div class="line">
        <img src="${p.image || ''}" alt="" />
        <div>
          <div class="nm">${escape(p.name)}</div>
          <div class="pr">${fmt(p.price)} ${currency} · ${p.stock ?? 0} avail</div>
        </div>
        <div class="qty">
          <button data-dec="${id}">−</button>
          <span>${qty}</span>
          <button data-inc="${id}">+</button>
        </div>
      </div>
    `;
  }).join('');
  cartTotal.textContent = `${fmt(total)} ${currency}`;
  checkoutBtn.disabled = false;
  cartLines.querySelectorAll('[data-inc]').forEach(b =>
    b.addEventListener('click', () => { addToCart(b.dataset.inc); renderCartLines(); }));
  cartLines.querySelectorAll('[data-dec]').forEach(b =>
    b.addEventListener('click', () => {
      const id = b.dataset.dec;
      const cur = state.cart.get(id) || 0;
      if (cur <= 1) state.cart.delete(id); else state.cart.set(id, cur - 1);
      renderCartCount();
      renderCartLines();
    }));
}

// ------- checkout -------
checkoutBtn.addEventListener('click', async () => {
  checkoutBtn.disabled = true;
  checkoutBtn.textContent = 'Processing…';
  try {
    const items = [...state.cart.entries()].map(([id, qty]) => ({ id, qty }));
    const r = await fetch('/os/apps/inventosync/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, initData: tg?.initData || '' })
    });
    const data = await r.json();
    if (!data.ok) throw new Error(data.error || 'checkout failed');

    // Open the Telegram-native invoice
    if (tg?.openInvoice) {
      tg.openInvoice(data.invoiceLink, (status) => {
        if (status === 'paid') {
          state.cart.clear();
          renderCartCount();
          cartSheet.hidden = true;
          toast('Payment received — thank you');
          tg?.HapticFeedback?.notificationOccurred('success');
          // Refresh stock from server
          init();
        } else if (status === 'failed') {
          toast('Payment failed', true);
        }
      });
    } else {
      window.open(data.invoiceLink, '_blank');
    }
  } catch (e) {
    toast(e.message, true);
  } finally {
    checkoutBtn.disabled = false;
    checkoutBtn.textContent = 'Checkout';
  }
});

// ------- utils -------
function fmt(n) { return (Number(n) || 0).toFixed(2); }
function escape(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function toast(msg, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}
