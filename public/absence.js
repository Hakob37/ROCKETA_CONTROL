window.openAbsence = async function () {
  const content = document.getElementById('dashboardContent');

  content.innerHTML = `
    <h3>Բացակայությունների կառավարում</h3>
    <p>Գրանցիր բացակայությունը և նշիր ադմինի որոշումը։</p>

    <form id="absenceForm">
      <label>Առաքիչ</label>
      <select id="absenceCourier" required>
        <option value="">Ընտրել առաքիչին</option>
      </select>

      <label>Բացակայության ամսաթիվ</label>
      <input id="absenceDate" type="date" required>

      <label>Պատճառ</label>
      <select id="absenceReason" required>
        <option value="">Ընտրել պատճառը</option>
        <option>Հիվանդություն / վատ ինքնազգացողություն</option>
        <option>Ընտանեկան արտակարգ իրավիճակ</option>
        <option>Տրանսպորտային միջոցի խափանում</option>
        <option>Ճանապարհատրանսպորտային պատահար</option>
        <option>Այլ արտակարգ կամ անձնական պատճառ</option>
        <option>Առանց զգուշացման աշխատանքի չներկայանալ</option>
      </select>

      <label>Մեկնաբանություն</label>
      <textarea id="absenceComment" rows="3"></textarea>

      <p id="absenceEvidenceNotice">
        Ապացույցների վերբեռնումը կակտիվացվի Firebase Storage-ը միացնելուց հետո։
      </p>

      <button type="submit">Գրանցել բացակայությունը</button>
    </form>

    <p id="absenceMessage"></p>
    <hr>
    <h3>Բացակայությունների պատմություն</h3>
    <div id="absenceRecords">Բեռնում...</div>
  `;

  const courierSelect = document.getElementById('absenceCourier');
  const message = document.getElementById('absenceMessage');
  const records = document.getElementById('absenceRecords');

  const reasonSelect = document.getElementById('absenceReason');
  reasonSelect.addEventListener('change', () => {
    const required = [
      'Հիվանդություն / վատ ինքնազգացողություն',
      'Տրանսպորտային միջոցի խափանում',
      'Ճանապարհատրանսպորտային պատահար'
    ].includes(reasonSelect.value);

    document.getElementById('absenceEvidenceNotice').textContent = required
      ? 'Այս պատճառի համար ապացույցը պարտադիր կլինի։ Վերբեռնումը դեռ հասանելի չէ։'
      : 'Ապացույցների վերբեռնումը կակտիվացվի Firebase Storage-ը միացնելուց հետո։';
  });

  async function loadRecords() {
    const snapshot = await db.collection('absences')
      .orderBy('createdAt', 'desc').limit(100).get();

    if (snapshot.empty) {
      records.textContent = 'Գրանցված բացակայություններ դեռ չկան։';
      return;
    }

    records.innerHTML = '';

    snapshot.forEach(doc => {
      const item = doc.data();
      const card = document.createElement('div');
      card.style.cssText = 'border:1px solid #555;padding:12px;margin:10px 0;border-radius:8px';

      const title = document.createElement('strong');
      title.textContent = `${item.courierName} — ${item.date}`;

      const details = document.createElement('p');
      const evidenceText = item.evidenceRequired
        ? `Ապացույց՝ ${item.evidenceStatus || 'չի կցվել'}`
        : 'Ապացույց՝ պարտադիր չէ';
      const fineText = item.fine ? `Տուգանք՝ ${item.fine} դրամ` : 'Տուգանք՝ չկա';
      const blockText = item.blockEndAt?.toDate
        ? `Արգելափակման ավարտ՝ ${item.blockEndAt.toDate().toLocaleString('hy-AM')}`
        : 'Արգելափակում՝ չկա';

      details.textContent = `${item.reason} | ${item.comment || 'Մեկնաբանություն չկա'} | Կարգավիճակ՝ ${item.status} | ${evidenceText} | ${fineText} | ${blockText}`;

      card.append(title, details);
      if (item.moreInfoRequest) {
        const requestInfo = document.createElement('p');
        requestInfo.textContent = `Պահանջվող լրացուցիչ տեղեկություն՝ ${item.moreInfoRequest}`;
        requestInfo.style.cssText = 'color:#ffb347;font-weight:bold';
        card.appendChild(requestInfo);
      }


      if (item.reason === 'Առանց զգուշացման աշխատանքի չներկայանալ' && item.status === 'pending') {
        const warning = document.createElement('p');
        warning.textContent = '⚠ ՉՆԵՐԿԱՅԱՑԱՎ ԱՌԱՆՑ ԶԳՈՒՇԱՑՄԱՆ — սպասում է ադմինի որոշմանը';
        warning.style.cssText = 'color:#ff5555;font-weight:bold';
        card.appendChild(warning);
      }


      if (item.status === 'pending') {
        const excused = document.createElement('button');
        excused.textContent = 'Հարգելի բացակայություն';
        excused.onclick = () => reviewAbsence(doc.id, 'excused');

        const unexcused = document.createElement('button');
        unexcused.textContent = 'Անհարգելի բացակայություն';
        unexcused.onclick = () => reviewAbsence(doc.id, 'unexcused');

        const more = document.createElement('button');
        more.textContent = 'Պահանջել լրացուցիչ տեղեկություն';
        more.onclick = () => {
          const request = prompt('Ի՞նչ լրացուցիչ տեղեկություն կամ ապացույց է անհրաժեշտ առաքիչից։');
          if (!request || !request.trim()) return;
          reviewAbsence(doc.id, 'more_info', request.trim());
        };

        card.append(excused, unexcused, more);
      }

      records.appendChild(card);
    });
  }

  async function reviewAbsence(id, decision, request = '') {
    if (!confirm('Հաստատո՞ւմ ես այս որոշումը։')) return;

    const update = {
      status: decision,
      reviewedAt: firebase.firestore.FieldValue.serverTimestamp(),
      reviewedBy: auth.currentUser.uid
    };

    if (decision === 'more_info') {
      if (!request.trim()) {
        alert('Նշիր պահանջվող լրացուցիչ տեղեկությունը։');
        return;
      }
      update.moreInfoRequest = request.trim();
      update.moreInfoRequestedAt = firebase.firestore.FieldValue.serverTimestamp();
    }

    const absenceRef = db.collection('absences').doc(id);
    if (decision === 'unexcused') {
      const currentAbsence = await absenceRef.get();
      const courierId = currentAbsence.data()?.courierId;

      if (!courierId) {
        alert('Առաքիչի տվյալը չի գտնվել։ Որոշումը չի կատարվել։');
        return;
      }

      const existingRecords = await db.collection('absences')
        .where('courierId', '==', courierId)
        .get();

      const now = Date.now();
      const activeBlock = existingRecords.docs.find(doc => {
        if (doc.id === id) return false;
        const data = doc.data();
        return data.status === 'unexcused'
          && data.blockEndAt?.toDate
          && data.blockEndAt.toDate().getTime() > now;
      });

      if (activeBlock) {
        alert('Այս առաքիչն արդեն ունի գործող 72-ժամյա արգելափակում։');
        return;
      }
    }


    if (decision === 'unexcused') {
      const result = await window.approveUnexcusedAbsenceWithPoints(id);
      if (result.alreadyApproved) {
        alert('Այս բացակայությունն արդեն հաստատված է։');
      } else if (result.applied) {
        alert(`Որոշումը հաստատվեց։ Առաքիչի միավորները՝ ${result.after}։`);
      }
      await loadRecords();
      return;
    }

    await absenceRef.update(update);
    await loadRecords();
  }

  try {
    const couriers = await db.collection('couriers').get();

    couriers.forEach(doc => {
      const courier = doc.data();
      const option = document.createElement('option');
      option.value = doc.id;
      option.textContent = `${courier.name || ''} ${courier.surname || ''}`.trim();
      courierSelect.appendChild(option);
    });

    await loadRecords();
  } catch (error) {
    records.textContent = 'Տվյալները բեռնել չհաջողվեց։ ' + error.message;
  }

  document.getElementById('absenceForm').addEventListener('submit', async event => {
    event.preventDefault();

    const courierId = courierSelect.value;
    const courierName = courierSelect.options[courierSelect.selectedIndex]?.text || '';

    if (!courierId || !reasonSelect.value) {
      message.textContent = 'Լրացրու պարտադիր դաշտերը։';
      return;
    }

    const evidenceRequired = [
      'Հիվանդություն / վատ ինքնազգացողություն',
      'Տրանսպորտային միջոցի խափանում',
      'Ճանապարհատրանսպորտային պատահար'
    ].includes(reasonSelect.value);

    if (evidenceRequired) {
      message.textContent = 'Այս բացակայության համար ապացույցը պարտադիր է։ Ֆայլերի կցումը հասանելի կլինի Firebase Storage-ը միացնելուց հետո։ Հայտը դեռ չի գրանցվել։';
      return;
    }

    try {
      await db.collection('absences').add({
        courierId,
        courierName,
        date: document.getElementById('absenceDate').value,
        reason: reasonSelect.value,
        comment: document.getElementById('absenceComment').value.trim(),
        status: 'pending',
        evidenceRequired: [
          'Հիվանդություն / վատ ինքնազգացողություն',
          'Տրանսպորտային միջոցի խափանում',
          'Ճանապարհատրանսպորտային պատահար'
        ].includes(reasonSelect.value),
        evidenceStatus: 'not_uploaded',
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        createdBy: auth.currentUser.uid
      });

      message.textContent = 'Բացակայությունը գրանցվեց՝ սպասում է ադմինի որոշմանը։';
      event.target.reset();
      await loadRecords();
    } catch (error) {
      message.textContent = 'Գրանցման սխալ՝ ' + error.message;
    }
  });
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-page="absence"]');
  if (!button) return;

  event.stopImmediatePropagation();
  event.preventDefault();
  window.openAbsence();
}, true);
