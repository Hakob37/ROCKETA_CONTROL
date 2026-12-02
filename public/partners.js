(() => {
  'use strict';

  const db = firebase.firestore();

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const money = value => `${Number(value || 0).toLocaleString('hy-AM')} ֏`;

  async function renderPartners() {
    const root = document.getElementById('dashboardContent');
    if (!root) {
      console.error('Գործընկերների բաժնի dashboardContent տարրը չի գտնվել։');
      return;
    }

    root.innerHTML = `
      <h3>Գործընկերների և ռեստորանների կառավարում</h3>

      <div style="display:grid;gap:12px;max-width:650px">
        <h4>Նոր գործընկեր / ռեստորան</h4>
        <form id="partnerForm" style="display:grid;gap:10px">
          <input id="pName" required placeholder="Ռեստորանի / գործընկերոջ անունը">
          <input id="pContact" placeholder="Պատասխանատու անձ">
          <input id="pPhone" placeholder="Հեռախոսահամար">
          <input id="pAddress" placeholder="Հասցե">
          <textarea id="pNote" rows="2" placeholder="Նշումներ"></textarea>
          <button type="submit" style="padding:12px;background:#ff6600;color:white;border:0;border-radius:8px">
            ԱՎԵԼԱՑՆԵԼ ԳՈՐԾԸՆԿԵՐ
          </button>
          <p id="partnerMessage"></p>
        </form>

        <hr>
        <h4>Գործընկերների ցանկ</h4>
        <div id="partnersList">Բեռնվում է...</div>

        <hr>
        <h4>POS տերմինալների ստացում ռեստորաններից</h4>
        <form id="terminalForm" style="display:grid;gap:10px">
          <select id="terminalPartner" required>
            <option value="">Ընտրիր ռեստորանը</option>
          </select>
          <input id="terminalRestaurantContact" required placeholder="Ռեստորանից հանձնողի անունը">
          <input id="terminalRocketaReceiver" required placeholder="ROCKETA-ից ընդունողի անունը">
          <label>Տերմինալի ստացման ամսաթիվ</label>
          <input id="terminalDate" type="date" required>
          <button type="submit" style="padding:12px;background:#ff6600;color:white;border:0;border-radius:8px">
            ԳՐԱՆՑԵԼ ՍՏԱՑՈՒՄԸ
          </button>
          <p id="terminalMessage"></p>
        </form>

        <h4>Չվերադարձված POS տերմինալներ</h4>
        <div id="terminalsList">Բեռնվում է...</div>

        <hr>
        <h4>Ռեստորանին վերադարձվող կանխիկ գումար</h4>
        <form id="cashForm" style="display:grid;gap:10px">
          <select id="cashPartner" required>
            <option value="">Ընտրիր գործընկերոջը</option>
          </select>
          <input id="cashAmount" type="number" min="1" step="1" required placeholder="Գումար՝ AMD">
          <input id="cashOrder" placeholder="Պատվերի համար (ըստ ցանկության)">
          <textarea id="cashNote" rows="2" placeholder="Նշումներ"></textarea>
          <button type="submit" style="padding:12px;background:#ff6600;color:white;border:0;border-radius:8px">
            ԳՐԱՆՑԵԼ ՊԱՐՏԱՎՈՐՈՒԹՅՈՒՆԸ
          </button>
          <p id="cashMessage"></p>
        </form>
        <h4>Չվճարված գումարներ</h4>
        <div id="cashList">Բեռնվում է...</div>

        <hr>
        <h4>Պատվերի պատրաստման ժամանակի գրանցում</h4>
        <form id="orderForm" style="display:grid;gap:10px">
          <select id="orderPartner" required>
            <option value="">Ընտրիր ռեստորանը</option>
          </select>
          <input id="orderCode" required placeholder="Պատվերի համար / Gootax ID">
          <input id="prepMinutes" type="number" min="1" max="240" required placeholder="Պատրաստման ժամանակ՝ րոպե">
          <button type="submit" style="padding:12px;background:#ff6600;color:white;border:0;border-radius:8px">
            ՍԿՍԵԼ ԺԱՄԱՆԱԿԻ ՀԱՇՎԱՐԿԸ
          </button>
          <p id="orderMessage"></p>
        </form>
        <h4>Ընթացիկ պատվերներ և ուշացումներ</h4>
        <div id="ordersList">Բեռնվում է...</div>
      </div>
    `;

    const partnersSnap = await db.collection('partners').orderBy('name').get();
    const partners = partnersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    const partnerOptions = partners.map(p =>
      `<option value="${esc(p.id)}">${esc(p.name)}</option>`
    ).join('');

    ['terminalPartner', 'cashPartner', 'orderPartner'].forEach(id => {
      document.getElementById(id).innerHTML =
        '<option value="">Ընտրիր գործընկերոջը</option>' + partnerOptions;
    });

    document.getElementById('partnerForm').addEventListener('submit', async e => {
      e.preventDefault();
      const button = e.submitter;
      button.disabled = true;
      try {
        await db.collection('partners').add({
          name: document.getElementById('pName').value.trim(),
          contact: document.getElementById('pContact').value.trim(),
          phone: document.getElementById('pPhone').value.trim(),
          address: document.getElementById('pAddress').value.trim(),
          note: document.getElementById('pNote').value.trim(),
          status: 'active',
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          createdBy: firebase.auth().currentUser?.uid || 'admin'
        });
        await renderPartners();
      } catch (error) {
        document.getElementById('partnerMessage').textContent = 'Չհաջողվեց պահպանել․ ' + error.message;
        button.disabled = false;
      }
    });

    document.getElementById('terminalForm').addEventListener('submit', async e => {
      e.preventDefault();
      const button = e.submitter;
      button.disabled = true;
      try {
        const partnerId = document.getElementById('terminalPartner').value;
        const selectedPartner = partners.find(p => p.id === partnerId);
        const partnerLabel = selectedPartner?.name || 'Գործընկեր';

        const terminalRef = db.collection('partnerTerminals').doc();
        const notificationRef = db.collection('notifications').doc();
        const batch = db.batch();

        batch.set(terminalRef, {
          partnerId,
          restaurantHandoverBy: document.getElementById('terminalRestaurantContact').value.trim(),
          rocketaReceivedBy: document.getElementById('terminalRocketaReceiver').value.trim(),
          receivedAt: firebase.firestore.Timestamp.fromDate(
            new Date(document.getElementById('terminalDate').value + 'T12:00:00')
          ),
          returned: false,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        batch.set(notificationRef, {
          audience: 'admin',
          type: 'pos_terminal_pending',
          title: 'POS տերմինալը դեռ վերադարձված չէ',
          message: `${partnerLabel} գործընկերոջը POS տերմինալ է հանձնվել։ Սպասվում է վերադարձը։`,
          partnerId,
          partnerName: partnerLabel,
          terminalId: terminalRef.id,
          status: 'unread',
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          adminUid: firebase.auth().currentUser?.uid || null
        });

        await batch.commit();
        await renderPartners();
      } catch (error) {
        document.getElementById('terminalMessage').textContent = 'Չհաջողվեց պահպանել․ ' + error.message;
        button.disabled = false;
      }
    });

    document.getElementById('cashForm').addEventListener('submit', async e => {
      e.preventDefault();
      const button = e.submitter;
      button.disabled = true;
      try {
        await db.collection('partnerCashSettlements').add({
          partnerId: document.getElementById('cashPartner').value,
          amount: Number(document.getElementById('cashAmount').value),
          orderCode: document.getElementById('cashOrder').value.trim(),
          note: document.getElementById('cashNote').value.trim(),
          status: 'pending',
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          createdBy: firebase.auth().currentUser?.uid || 'admin'
        });
        await renderPartners();
      } catch (error) {
        document.getElementById('cashMessage').textContent = 'Չհաջողվեց պահպանել․ ' + error.message;
        button.disabled = false;
      }
    });

    document.getElementById('orderForm').addEventListener('submit', async e => {
      e.preventDefault();
      const button = e.submitter;
      button.disabled = true;
      try {
        const minutes = Number(document.getElementById('prepMinutes').value);
        const now = new Date();
        const deadline = new Date(now.getTime() + minutes * 60000);
        await db.collection('partnerOrders').add({
          partnerId: document.getElementById('orderPartner').value,
          orderCode: document.getElementById('orderCode').value.trim(),
          prepMinutes: minutes,
          startedAt: firebase.firestore.Timestamp.fromDate(now),
          expectedReadyAt: firebase.firestore.Timestamp.fromDate(deadline),
          status: 'preparing',
          delayMinutes: 0,
          courierArrivedAt: null,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        await renderPartners();
      } catch (error) {
        document.getElementById('orderMessage').textContent = 'Չհաջողվեց պահպանել․ ' + error.message;
        button.disabled = false;
      }
    });

    const partnerName = id => partners.find(p => p.id === id)?.name || 'Գործընկեր';

    document.getElementById('partnersList').innerHTML = partners.map(p => `
      <div style="padding:12px;border:1px solid #ddd;border-radius:8px;margin:8px 0">
        <strong>${esc(p.name)}</strong> — ${p.status === 'active' ? 'Ակտիվ' : 'Ոչ ակտիվ'}
        <p>${esc(p.contact)} · ${esc(p.phone)}</p>
        <p>${esc(p.address)}</p>
      </div>
    `).join('') || '<p>Գործընկերներ դեռ չկան։</p>';

    const terminals = await db.collection('partnerTerminals').where('returned', '==', false).get();
    document.getElementById('terminalsList').innerHTML = terminals.docs.map(doc => {
      const t = doc.data();
      const receivedDate = t.receivedAt || t.handedOverAt;
      const dateText = receivedDate && receivedDate.toDate
        ? receivedDate.toDate().toLocaleDateString('hy-AM') : '—';
      return `<div style="padding:10px;border:1px solid #ddd;border-radius:8px;margin:8px 0">
        <strong>${esc(partnerName(t.partnerId))}</strong>
        <p>Ստացման ամսաթիվ՝ ${dateText}</p>
        <p>Ռեստորանից հանձնող՝ ${esc(t.restaurantHandoverBy || 'Հին գրառում')}</p>
        <p>ROCKETA-ից ընդունող՝ ${esc(t.rocketaReceivedBy || '—')}</p>
        <button data-return-terminal="${esc(doc.id)}" style="margin:8px;padding:8px">ՆՇԵԼ ՎԵՐԱԴԱՐՁԸ</button>
      </div>`;
    }).join('') || '<p>Չվերադարձված POS տերմինալներ չկան։</p>';

    document.querySelectorAll('[data-return-terminal]').forEach(button => {
      button.addEventListener('click', async () => {
        if (!confirm('Հաստատո՞ւմ ես, որ POS տերմինալը վերադարձվել է ռեստորանին։')) return;
        const returnedTo = prompt('Ո՞վ ընդունեց տերմինալը ռեստորանում։');
        if (!returnedTo || !returnedTo.trim()) {
          alert('Մուտքագրիր ընդունողի անունը։ Վերադարձը չի գրանցվել։');
          return;
        }
        button.disabled = true;
        try {
          await db.collection('partnerTerminals').doc(button.dataset.returnTerminal).update({
            returned: true,
            returnedAt: firebase.firestore.FieldValue.serverTimestamp(),
            returnedToRestaurantBy: returnedTo.trim()
          });
          await renderPartners();
        } catch (error) {
          alert('Չհաջողվեց գրանցել վերադարձը․ ' + error.message);
          button.disabled = false;
        }
      });
    });

    const cash = await db.collection('partnerCashSettlements').where('status', '==', 'pending').get();
    document.getElementById('cashList').innerHTML = cash.docs.map(doc => {
      const item = doc.data();
      return `<div style="padding:10px;border:1px solid #ddd;border-radius:8px;margin:8px 0">
        <strong>${esc(partnerName(item.partnerId))}</strong> — ${money(item.amount)}
        <p>Պատվեր՝ ${esc(item.orderCode || '—')}</p>
        <button data-paid-cash="${esc(doc.id)}" style="padding:8px">ՆՇԵԼ ՎՃԱՐՎԱԾ</button>
      </div>`;
    }).join('') || '<p>Չվճարված գումարներ չկան։</p>';

    document.querySelectorAll('[data-paid-cash]').forEach(button => {
      button.addEventListener('click', async () => {
        if (!confirm('Հաստատո՞ւմ ես, որ գումարը վերադարձվել է ռեստորանին։')) return;
        await db.collection('partnerCashSettlements').doc(button.dataset.paidCash).update({
          status: 'paid',
          paidAt: firebase.firestore.FieldValue.serverTimestamp(),
          paidBy: firebase.auth().currentUser?.uid || 'admin'
        });
        await renderPartners();
      });
    });

    const orders = await db.collection('partnerOrders').where('status', '==', 'preparing').get();
    document.getElementById('ordersList').innerHTML = orders.docs.map(doc => {
      const o = doc.data();
      const deadline = o.expectedReadyAt?.toDate ? o.expectedReadyAt.toDate() : null;
      const delay = deadline ? Math.max(0, Math.floor((Date.now() - deadline.getTime()) / 60000)) : 0;
      return `<div style="padding:10px;border:1px solid ${delay ? '#ff6600' : '#ddd'};border-radius:8px;margin:8px 0">
        <strong>${esc(o.orderCode)}</strong> — ${esc(partnerName(o.partnerId))}
        <p>Պատրաստման ժամանակ՝ ${esc(o.prepMinutes)} րոպե</p>
        <p>${delay ? `ՈՒՇԱՑՈՒՄ՝ ${delay} րոպե` : 'Պատրաստման ժամանակը դեռ չի լրացել'}</p>
        ${!o.courierArrivedAt ? `<button data-courier-arrived="${esc(doc.id)}" style="padding:8px">ԱՌԱՔԻՉԸ ՏԵՂՈՒՄ Է</button>` : `<p>Առաքիչը տեղում է՝ ${esc(o.courierArrivedAt.toDate().toLocaleString('hy-AM'))}</p>`}
        <button data-order-ready="${esc(doc.id)}" style="padding:8px">ՊԱՏՐԱՍՏ Է</button>
      </div>`;
    }).join('') || '<p>Ընթացիկ պատվերներ չկան։</p>';

    document.querySelectorAll('[data-courier-arrived]').forEach(button => {
      button.addEventListener('click', async () => {
        await db.collection('partnerOrders').doc(button.dataset.courierArrived).update({
          courierArrivedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        await renderPartners();
      });
    });

    document.querySelectorAll('[data-order-ready]').forEach(button => {
      button.addEventListener('click', async () => {
        await db.collection('partnerOrders').doc(button.dataset.orderReady).update({
          status: 'ready',
          readyAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        await renderPartners();
      });
    });
  }

  window.renderRocketaPartners = renderPartners;
})();
