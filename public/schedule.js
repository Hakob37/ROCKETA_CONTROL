window.openSchedule = async function () {
  const content = document.getElementById('dashboardContent');
  const db = firebase.firestore();

  content.innerHTML = `
    <h3>Աշխատանքային գրաֆիկ</h3>

    <div class="dashboard-item" style="padding:16px;margin-bottom:16px;">
      <h4>Պատվերների շեմ</h4>
      <p>Երբ պատվերները գերազանցեն այս թիվը, ազատ գրաֆիկով առաքիչներին կառաջարկվի միանալ գծին։</p>
      <input id="orderThreshold" type="number" min="1"
        placeholder="Օրինակ՝ 20"
        style="padding:10px;width:100%;max-width:250px;">
      <button id="saveThreshold" class="dashboard-item" style="margin-top:10px;">
        Պահպանել շեմը
      </button>
      <p id="thresholdMessage"></p>
    </div>

    <h4>Առաքիչների աշխատանքային ռեժիմ և շաբաթական գրաֆիկ</h4>
    <div id="scheduleCouriers">Բեռնվում է...</div>

    <p style="margin-top:16px;color:#aaa;">
      Ավտոմատ ծանուցումներն ու պատվերների իրական քանակի ստուգումը կմիացվեն հաջորդ փուլում։
    </p>
  `;

  const thresholdInput = document.getElementById('orderThreshold');
  const thresholdMessage = document.getElementById('thresholdMessage');

  try {
    const settings = await db.collection('settings').doc('operations').get();
    thresholdInput.value = settings.exists
      ? settings.data().activeOrderThreshold || 20
      : 20;
  } catch (error) {
    thresholdMessage.textContent = 'Չհաջողվեց բեռնել կարգավորումը։';
  }

  document.getElementById('saveThreshold').onclick = async () => {
    const value = Number(thresholdInput.value);

    if (!Number.isInteger(value) || value < 1) {
      thresholdMessage.textContent = 'Մուտքագրիր 1-ից մեծ ամբողջ թիվ։';
      return;
    }

    try {
      await db.collection('settings').doc('operations').set({
        activeOrderThreshold: value,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      thresholdMessage.textContent = 'Շեմը հաջողությամբ պահպանվեց։';
    } catch (error) {
      thresholdMessage.textContent = 'Սխալ՝ ' + error.message;
    }
  };

  const list = document.getElementById('scheduleCouriers');
  const days = [
    ['monday', 'Երկուշաբթի'],
    ['tuesday', 'Երեքշաբթի'],
    ['wednesday', 'Չորեքշաբթի'],
    ['thursday', 'Հինգշաբթի'],
    ['friday', 'Ուրբաթ'],
    ['saturday', 'Շաբաթ'],
    ['sunday', 'Կիրակի']
  ];

  try {
    const snapshot = await db.collection('couriers')
      .orderBy('createdAt', 'desc').get();

    list.innerHTML = '';

    if (snapshot.empty) {
      list.textContent = 'Առաքիչներ դեռ գրանցված չեն։';
      return;
    }

    snapshot.forEach(doc => {
      const courier = doc.data();
      const savedSchedule = courier.weeklySchedule || {};

      const card = document.createElement('div');
      card.className = 'dashboard-item';
      card.style.cssText = 'padding:16px;margin-bottom:14px;';

      const name = document.createElement('h4');
      name.textContent = `${courier.name || ''} ${courier.surname || ''}`;

      const phone = document.createElement('p');
      phone.textContent = courier.phone || '';

      const modeLabel = document.createElement('label');
      modeLabel.textContent = 'Աշխատանքային ռեժիմ';

      const select = document.createElement('select');
      select.style.cssText = 'display:block;padding:10px;width:100%;margin:8px 0;';

      const scheduled = document.createElement('option');
      scheduled.value = 'scheduled';
      scheduled.textContent = 'Գրաֆիկով աշխատող';

      const flexible = document.createElement('option');
      flexible.value = 'flexible';
      flexible.textContent = 'Ազատ գրաֆիկով աշխատող';

      select.append(scheduled, flexible);
      select.value = courier.workMode || 'scheduled';

      const schedulePanel = document.createElement('div');
      schedulePanel.style.cssText = 'margin-top:14px;';

      const scheduleTitle = document.createElement('h4');
      scheduleTitle.textContent = 'Շաբաթական գրաֆիկ';

      const explanation = document.createElement('p');
      explanation.textContent = 'Նշիր աշխատանքային օրերը և յուրաքանչյուր օրվա ժամերը։';

      schedulePanel.append(scheduleTitle, explanation);

      const dayInputs = {};

      days.forEach(([key, dayName]) => {
        const saved = savedSchedule[key] || {};

        const row = document.createElement('div');
        row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid #555;';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = saved.enabled === true;

        const dayLabel = document.createElement('span');
        dayLabel.textContent = dayName;
        dayLabel.style.cssText = 'min-width:105px;';

        const start = document.createElement('input');
        start.type = 'time';
        start.value = saved.start || '10:30';
        start.style.cssText = 'padding:7px;';

        const end = document.createElement('input');
        end.type = 'time';
        end.value = saved.end || '22:30';
        end.style.cssText = 'padding:7px;';

        row.append(checkbox, dayLabel, start, end);
        schedulePanel.appendChild(row);

        dayInputs[key] = { checkbox, start, end };
      });

      const save = document.createElement('button');
      save.className = 'dashboard-item';
      save.style.marginTop = '14px';
      save.textContent = 'Պահպանել գրաֆիկը';

      const message = document.createElement('p');

      function toggleSchedule() {
        schedulePanel.style.display =
          select.value === 'scheduled' ? 'block' : 'none';
      }

      select.addEventListener('change', toggleSchedule);
      toggleSchedule();

      save.onclick = async () => {
        save.disabled = true;
        message.textContent = '';

        try {
          const updates = {
            workMode: select.value,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          };

          if (select.value === 'scheduled') {
            const weeklySchedule = {};
            let selectedDays = 0;

            for (const [key] of days) {
              const item = dayInputs[key];

              if (item.checkbox.checked) {
                selectedDays++;

                if (!item.start.value || !item.end.value ||
                    item.start.value >= item.end.value) {
                  throw new Error('Ստուգիր ընտրված օրերի աշխատանքի ժամերը։');
                }
              }

              weeklySchedule[key] = {
                enabled: item.checkbox.checked,
                start: item.start.value,
                end: item.end.value
              };
            }

            if (selectedDays === 0) {
              throw new Error('Ընտրիր առնվազն մեկ աշխատանքային օր։');
            }

            updates.weeklySchedule = weeklySchedule;
          }

          await doc.ref.update(updates);
          message.textContent = 'Աշխատանքային ռեժիմը և գրաֆիկը պահպանվեցին։';
        } catch (error) {
          message.textContent = 'Սխալ՝ ' + error.message;
        }

        save.disabled = false;
      };

      card.append(name, phone, modeLabel, select, schedulePanel, save, message);
      list.appendChild(card);
    });
  } catch (error) {
    list.textContent = 'Առաքիչների բեռնումը չհաջողվեց։ ' + error.message;
  }
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-page="schedule"]');
  if (!button) return;

  event.stopImmediatePropagation();
  event.preventDefault();
  window.openSchedule();
}, true);
