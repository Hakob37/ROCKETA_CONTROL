window.openLateness = async function () {
  const content = document.getElementById('dashboardContent');
  const db = firebase.firestore();

  content.innerHTML = `
    <h3>Ուշացումների կառավարում</h3>

    <div class="dashboard-item" style="padding:16px;margin-bottom:16px;">
      <h4>Գրանցել ուշացում</h4>

      <label>Առաքիչ</label>
      <select id="lateCourier" style="width:100%;padding:10px;margin:6px 0;">
        <option value="">Բեռնվում է...</option>
      </select>

      <label>Ամսաթիվ</label>
      <input id="lateDate" type="date" style="width:100%;padding:10px;margin:6px 0;">

      <label>Նախատեսված մեկնարկ</label>
      <input id="latePlanned" type="time" style="width:100%;padding:10px;margin:6px 0;">

      <label>Փաստացի մեկնարկ</label>
      <input id="lateActual" type="time" style="width:100%;padding:10px;margin:6px 0;">

      <label>Ուշացման պատճառ</label>
      <textarea id="lateReason" placeholder="Նշել պատճառը..." style="width:100%;padding:10px;margin:6px 0;"></textarea>

      <p id="lateCalculation">Ուշացում՝ 0 րոպե | Տուգանք՝ 0 դրամ</p>

      <button id="saveLateness" class="dashboard-item" style="margin-top:10px;">
        Գրանցել ուշացումը
      </button>
      <p id="lateMessage"></p>
    </div>

    <h4>Ուշացումների պատմություն</h4>
    <div id="latenessList">Բեռնվում է...</div>
  `;

  const courierSelect = document.getElementById('lateCourier');
  const dateInput = document.getElementById('lateDate');
  const plannedInput = document.getElementById('latePlanned');
  const actualInput = document.getElementById('lateActual');
  const reasonInput = document.getElementById('lateReason');
  const calculation = document.getElementById('lateCalculation');
  const message = document.getElementById('lateMessage');
  const list = document.getElementById('latenessList');

  let couriers = [];

  function calculate() {
    if (!plannedInput.value || !actualInput.value) {
      calculation.textContent = 'Ուշացում՝ 0 րոպե | Տուգանք՝ 0 դրամ';
      return { minutes: 0, fine: 0 };
    }

    const toMinutes = value => {
      const [h, m] = value.split(':').map(Number);
      return h * 60 + m;
    };

    const minutes = Math.max(
      0,
      toMinutes(actualInput.value) - toMinutes(plannedInput.value)
    );

    const fine = Math.min(1500, Math.max(0, minutes - 5) * 20);
    calculation.textContent =
      `Ուշացում՝ ${minutes} րոպե | Տուգանք՝ ${fine.toLocaleString('hy-AM')} դրամ`;

    return { minutes, fine };
  }

  async function loadCouriers() {
    const snapshot = await db.collection('couriers')
      .orderBy('createdAt', 'desc').get();

    couriers = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    courierSelect.innerHTML = '<option value="">Ընտրել առաքիչին</option>';

    couriers.forEach(courier => {
      const option = document.createElement('option');
      option.value = courier.id;
      option.textContent =
        `${courier.name || ''} ${courier.surname || ''}`.trim();
      courierSelect.appendChild(option);
    });
  }

  function loadPlannedTime() {
    const courier = couriers.find(c => c.id === courierSelect.value);
    if (!courier || !dateInput.value) return;

    const [year, month, day] = dateInput.value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    const dayKeys = [
      'sunday', 'monday', 'tuesday', 'wednesday',
      'thursday', 'friday', 'saturday'
    ];
    const dayKey = dayKeys[date.getDay()];
    const schedule = courier.weeklySchedule || {};
    const daySchedule = schedule[dayKey];

    if (courier.workMode === 'scheduled' &&
        daySchedule && daySchedule.enabled && daySchedule.start) {
      plannedInput.value = daySchedule.start;
    } else {
      plannedInput.value = '';
    }

    calculate();
  }

  async function loadRecords() {
    list.textContent = 'Բեռնվում է...';

    try {
      const snapshot = await db.collection('lateness')
        .orderBy('createdAt', 'desc').limit(100).get();

      list.innerHTML = '';

      if (snapshot.empty) {
        list.textContent = 'Ուշացումների գրառումներ դեռ չկան։';
        return;
      }

      snapshot.forEach(doc => {
        const record = doc.data();
        const card = document.createElement('div');
        card.className = 'dashboard-item';
        card.style.cssText = 'padding:14px;margin:10px 0;';

        const title = document.createElement('h4');
        title.textContent = record.courierName || 'Առաքիչ';

        const details = document.createElement('p');
        details.textContent =
          `Ամսաթիվ՝ ${record.date || '-'} | Նախատեսված՝ ${record.plannedTime || '-'} | Փաստացի՝ ${record.actualTime || '-'} | Ուշացում՝ ${record.minutes || 0} րոպե | Տուգանք՝ ${record.fine || 0} դրամ`;

        const reason = document.createElement('p');
        reason.textContent = 'Պատճառ՝ ' + (record.reason || 'Նշված չէ');

        const status = document.createElement('p');
        status.textContent =
          record.status === 'approved' ? 'Կարգավիճակ՝ Հաստատված' :
          record.status === 'cancelled' ? 'Կարգավիճակ՝ Չեղարկված' :
          'Կարգավիճակ՝ Չհաստատված';

        card.append(title, details, reason, status);

        if (record.status === 'pending') {
          const approve = document.createElement('button');
          approve.className = 'dashboard-item';
          approve.textContent = 'Հաստատել տուգանքը';

          approve.onclick = async () => {
            approve.disabled = true;
            try {
              const result = await window.approveLatenessWithPoints(doc.id);
              if (result.alreadyApproved) {
                alert('Այս ուշացումն արդեն հաստատված է։');
              } else if (result.applied) {
                alert(`Ուշացումը հաստատվեց։ Առաքիչի միավորները՝ ${result.after}։`);
              }
              await loadRecords();
            } catch (error) {
              alert('Սխալ՝ ' + error.message);
              approve.disabled = false;
            }
          };

          const cancel = document.createElement('button');
          cancel.className = 'dashboard-item';
          cancel.textContent = 'Չեղարկել գրառումը';

          cancel.onclick = async () => {
            cancel.disabled = true;
            try {
              await doc.ref.update({
                status: 'cancelled',
                reviewedAt: firebase.firestore.FieldValue.serverTimestamp()
              });
              await loadRecords();
            } catch (error) {
              alert('Սխալ՝ ' + error.message);
              cancel.disabled = false;
            }
          };

          card.append(approve, cancel);
        } else if (record.status === 'approved') {
          const repair = document.createElement('button');
          repair.className = 'dashboard-item';
          repair.textContent = 'Վերականգնել ծանուցումը';

          repair.onclick = async () => {
            repair.disabled = true;
            try {
              const result = await window.approveLatenessWithPoints(doc.id);

              if (result.notificationCreated) {
                alert('Ծանուցումը հաջողությամբ վերականգնվեց։');
              } else if (result.notificationExists) {
                alert('Այս ուշացման ծանուցումն արդեն առկա է։');
              }

              await loadRecords();
            } catch (error) {
              alert('Սխալ՝ ' + error.message);
              repair.disabled = false;
            }
          };

          card.appendChild(repair);
        }

        list.appendChild(card);
      });
    } catch (error) {
      list.textContent = 'Չհաջողվեց բեռնել պատմությունը։ ' + error.message;
    }
  }

  courierSelect.addEventListener('change', loadPlannedTime);
  dateInput.addEventListener('change', loadPlannedTime);
  plannedInput.addEventListener('input', calculate);
  actualInput.addEventListener('input', calculate);

  document.getElementById('saveLateness').onclick = async () => {
    const courier = couriers.find(c => c.id === courierSelect.value);

    if (!courier || !dateInput.value ||
        !plannedInput.value || !actualInput.value) {
      message.textContent = 'Լրացրու առաքիչը, ամսաթիվը և երկու ժամերը։';
      return;
    }

    const result = calculate();

    if (result.minutes <= 0) {
      message.textContent = 'Ուշացում չկա․ գրառումը չի պահպանվել։';
      return;
    }

    const saveButton = document.getElementById('saveLateness');
    saveButton.disabled = true;

    try {
      await db.collection('lateness').add({
        courierId: courier.id,
        courierName: `${courier.name || ''} ${courier.surname || ''}`.trim(),
        date: dateInput.value,
        plannedTime: plannedInput.value,
        actualTime: actualInput.value,
        minutes: result.minutes,
        fine: result.fine,
        reason: reasonInput.value.trim(),
        status: 'pending',
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      message.textContent = 'Ուշացումը գրանցվեց՝ սպասում է ադմինի հաստատմանը։';
      actualInput.value = '';
      reasonInput.value = '';
      calculate();
      await loadRecords();
    } catch (error) {
      message.textContent = 'Սխալ՝ ' + error.message;
    }

    saveButton.disabled = false;
  };

  try {
    await loadCouriers();
    await loadRecords();
  } catch (error) {
    message.textContent = 'Առաքիչների բեռնումը չհաջողվեց։ ' + error.message;
  }
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-page="lateness"]');
  if (!button) return;

  event.stopImmediatePropagation();
  event.preventDefault();
  window.openLateness();
}, true);
