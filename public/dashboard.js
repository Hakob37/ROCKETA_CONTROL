const ADMIN_UID = 'pTMMVwQ5oGWtWcCFW6oTSBDrDch2';
const db = firebase.firestore();

auth.onAuthStateChanged(async (user) => {
  if (!user) return;

  if (user.uid !== ADMIN_UID) {
    alert('Այս հաշիվը չունի ադմինիստրատորի իրավունք։');
    await auth.signOut();
    return;
  }

  const userSection = document.getElementById('userSection');

  userSection.innerHTML = `
    <div class="dashboard">
      <div class="dashboard-header">
        <h2>ROCKETA CONTROL</h2>
        <p>Ադմինիստրատորի կառավարման վահանակ</p>
        <p id="adminEmail">${user.email}</p>
      </div>

      <div class="dashboard-grid">
        <button class="dashboard-item" data-page="employees">Անձնակազմ</button>
        <button class="dashboard-item" data-page="partners">Գործընկերներ</button>
        <button class="dashboard-item" data-page="applications">Դիմումներ</button>
        <button class="dashboard-item" data-page="schedule">Աշխատանքային գրաֆիկ</button>
        <button class="dashboard-item" data-page="lateness">Ուշացումներ</button>
        <button class="dashboard-item" data-page="absence">Բացակայություններ</button>
        <button class="dashboard-item" data-page="notifications">Ծանուցումներ</button>
        <button class="dashboard-item" data-page="rewards">Խրախուսումներ</button>
      </div>

      <div id="dashboardContent">
        <h3>Բարի գալուստ</h3>
        <p>Ընտրիր կառավարման բաժինը։</p>
      </div>

      <button id="logoutButton" type="button">ԴՈՒՐՍ ԳԱԼ</button>
    </div>
  `;

  userSection.querySelectorAll('[data-page]').forEach(button => {
    button.addEventListener('click', () => {
      const titles = {
        employees: 'Աշխատակիցներ',
        partners: 'Գործընկերներ',
        applications: 'Դիմումներ',
        schedule: 'Աշխատանքային գրաֆիկ',
        lateness: 'Ուշացումներ',
        absence: 'Բացակայություններ',
        notifications: 'Ծանուցումներ',
        rewards: 'Խրախուսումներ'
      };

      const content = document.getElementById('dashboardContent');
      const page = button.dataset.page;

      content.innerHTML = `<h3>${titles[page]}</h3>
        <p>Տվյալները բեռնվում են...</p>`;

      if (page === 'notifications') {
        db.collection('notifications')
          .orderBy('createdAt', 'desc')
          .limit(50)
          .get()
          .then(snapshot => {
            if (snapshot.empty) {
              content.innerHTML = `<h3>Ծանուցումներ</h3>
                <p>Պահպանված ծանուցումներ դեռ չկան։</p>`;
              return;
            }

            const escapeHtml = value => String(value ?? '').replace(
              /[&<>"']/g,
              c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])
            );

            const rows = snapshot.docs.map(doc => {
              const item = doc.data();
              const date = item.createdAt?.toDate
                ? item.createdAt.toDate().toLocaleString('hy-AM')
                : 'Ամսաթիվը հասանելի չէ';

              const readButton = item.status === 'unread'
                ? `<button type="button" data-notification-id="${escapeHtml(doc.id)}">Նշել որպես ընթերցված</button>`
                : '';

              return `<div data-notification-card style="padding:12px;margin:10px 0;border:1px solid #d97706;border-radius:8px">
                <strong>${escapeHtml(item.title || 'Ծանուցում')}</strong>
                <p>${escapeHtml(item.message || '')}</p>
                <p>Առաքիչ՝ ${escapeHtml(item.courierName || 'Նշված չէ')}</p>
                <p>Միավորներ՝ <strong>${escapeHtml(item.points ?? '—')}</strong></p>
                <p>Ամսաթիվ՝ ${escapeHtml(date)}</p>
                <p data-notification-status>Կարգավիճակ՝ ${item.status === 'unread' ? 'Չընթերցված' : 'Ընթերցված'}</p>
                ${readButton}
              </div>`;
            }).join('');

            content.innerHTML = `<h3>Ծանուցումներ</h3>
              <p>Վերջին 50 պահպանված ծանուցումները</p>${rows}`;

            content.querySelectorAll('[data-notification-id]').forEach(markButton => {
              markButton.addEventListener('click', async () => {
                const notificationId = markButton.dataset.notificationId;
                markButton.disabled = true;

                try {
                  await db.collection('notifications').doc(notificationId).update({
                    status: 'read',
                    readAt: firebase.firestore.FieldValue.serverTimestamp()
                  });

                  const card = markButton.closest('[data-notification-card]');
                  card.querySelector('[data-notification-status]').textContent =
                    'Կարգավիճակ՝ Ընթերցված';
                  markButton.remove();
                } catch (error) {
                  markButton.disabled = false;
                  alert('Չհաջողվեց նշել որպես ընթերցված։ ' + error.message);
                }
              });
            });
          })
          .catch(error => {
            content.innerHTML = `<h3>Ծանուցումներ</h3>
              <p>Տվյալները բեռնել չհաջողվեց։ ${error.message}</p>`;
          });
      } else if (page === 'rewards') {
        const escapeHtml = value => String(value ?? '').replace(
          /[&<>"']/g,
          c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])
        );

        db.collection('couriers').orderBy('name').get()
          .then(async snapshot => {
            if (snapshot.empty) {
              content.innerHTML = '<h3>Խրախուսումներ</h3><p>Առաքիչներ դեռ չկան։</p>';
              return;
            }

            const couriers = snapshot.docs.map(doc => ({
              id: doc.id,
              ...doc.data()
            }));

            const options = couriers.map(c => {
              const name = [c.name, c.surname].filter(Boolean).join(' ');
              return `<option value="${escapeHtml(c.id)}">${escapeHtml(name)}</option>`;
            }).join('');

            content.innerHTML = `
              <h3>Խրախուսումներ և միավորների կառավարում</h3>
              <p>Ընտրիր առաքիչին և հաստատիր համապատասխան գործողությունը։</p>
              <form id="pointsActionForm" style="display:grid;gap:12px;max-width:520px">
                <label>Առաքիչ</label>
                <select id="pointsCourier" required style="padding:12px">
                  ${options}
                </select>

                <label>Գործողություն</label>
                <select id="pointsAction" required style="padding:12px">
                  <option value="disciplinaryViolation">Կարգապահական խախտում (−5)</option>
                  <option value="cleanMonth">Մեկ ամիս առանց խախտումների (+10)</option>
                  <option value="highPerformance">Բարձր կատարողական (+5)</option>
                  <option value="timelyObligations">Պարտավորությունները ժամանակին կատարելու համար (+3)</option>
                </select>

                <div id="violationDateWrap">
                  <label>Խախտման ամսաթիվ</label>
                  <input id="violationDate" type="date" required style="padding:12px;width:100%">
                </div>

                <label>Պատճառ / մեկնաբանություն</label>
                <textarea id="pointsReason" rows="3" placeholder="Նշիր պատճառը կամ հաստատման հիմքը" style="padding:12px"></textarea>

                <button id="pointsSubmit" type="submit" style="padding:13px;background:#ff6600;color:white;border:0;border-radius:8px">
                  ՀԱՍՏԱՏԵԼ ԳՈՐԾՈՂՈՒԹՅՈՒՆԸ
                </button>
                <p id="pointsActionMessage"></p>
              </form>
              <hr>
              <h3>Միավորների վերջին փոփոխությունները</h3>
              <div id="pointsHistory">Բեռնվում է...</div>
            `;

            const form = document.getElementById('pointsActionForm');
            const submit = document.getElementById('pointsSubmit');
            const message = document.getElementById('pointsActionMessage');
            const actionSelect = document.getElementById('pointsAction');
            const violationDateWrap = document.getElementById('violationDateWrap');
            const violationDateInput = document.getElementById('violationDate');

            const updateViolationDateVisibility = () => {
              const visible = actionSelect.value === 'disciplinaryViolation';
              violationDateWrap.style.display = visible ? 'grid' : 'none';
              violationDateInput.required = visible;
            };

            actionSelect.addEventListener('change', updateViolationDateVisibility);
            updateViolationDateVisibility();

            form.addEventListener('submit', async event => {
              event.preventDefault();
              submit.disabled = true;
              message.textContent = 'Պահպանվում է...';

              try {
                const courierId = document.getElementById('pointsCourier').value;
                const action = document.getElementById('pointsAction').value;
                const reasonInput = document.getElementById('pointsReason').value.trim();
                const violationDate = action === 'disciplinaryViolation'
                  ? document.getElementById('violationDate').value
                  : null;

                if (action === 'disciplinaryViolation') {
                  if (!violationDate) {
                    throw new Error('Խախտման ամսաթիվը պարտադիր է։');
                  }
                  const today = new Date();
                  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                  if (violationDate > todayKey) {
                    throw new Error('Խախտման ամսաթիվը չի կարող լինել ապագայում։');
                  }
                }

                const actions = {
                  disciplinaryViolation: {
                    delta: -5,
                    source: 'disciplinaryViolation',
                    label: 'Կարգապահական խախտում'
                  },
                  cleanMonth: {
                    delta: 10,
                    source: 'cleanMonth',
                    label: 'Մեկ ամիս առանց խախտումների'
                  },
                  highPerformance: {
                    delta: 5,
                    source: 'highPerformance',
                    label: 'Բարձր կատարողական'
                  },
                  timelyObligations: {
                    delta: 3,
                    source: 'timelyObligations',
                    label: 'Պարտավորությունները ժամանակին կատարելու համար'
                  }
                };

                const selected = actions[action];
                if (action === 'disciplinaryViolation' && !reasonInput) {
                  throw new Error('Կարգապահական խախտման պատճառը պարտադիր է։');
                }

                const now = new Date();
                const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                const previousMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                const previousMonth = `${previousMonthDate.getFullYear()}-${String(previousMonthDate.getMonth() + 1).padStart(2, '0')}`;

                const recordId = action === 'disciplinaryViolation'
                  ? db.collection('courierPointHistory').doc().id
                  : `${courierId}_${action === 'cleanMonth' ? previousMonth : month}`;

                if (action === 'cleanMonth') {
                  const monthStart = new Date(previousMonthDate.getFullYear(), previousMonthDate.getMonth(), 1);
                  const monthEnd = new Date(now.getFullYear(), now.getMonth(), 1);
                  const formatDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                  const startKey = formatDate(monthStart);
                  const endKey = formatDate(monthEnd);

                  const [latenessSnapshot, absenceSnapshot, historySnapshot] = await Promise.all([
                    db.collection('lateness').where('courierId', '==', courierId).get(),
                    db.collection('absences').where('courierId', '==', courierId).get(),
                    db.collection('courierPointHistory').where('courierId', '==', courierId).get()
                  ]);

                  const hasApprovedLateness = latenessSnapshot.docs.some(doc => {
                    const record = doc.data();
                    return record.status === 'approved' &&
                      record.date >= startKey && record.date < endKey;
                  });

                  const hasUnexcusedAbsence = absenceSnapshot.docs.some(doc => {
                    const record = doc.data();
                    return record.status === 'unexcused' &&
                      record.date >= startKey && record.date < endKey;
                  });

                  const hasDisciplinaryViolation = historySnapshot.docs.some(doc => {
                    const record = doc.data();
                    if (record.source !== 'disciplinaryViolation') return false;
                    if (record.violationDate) {
                      return record.violationDate >= startKey && record.violationDate < endKey;
                    }
                    if (!record.createdAt) return false;
                    const createdAt = record.createdAt.toDate
                      ? record.createdAt.toDate()
                      : new Date(record.createdAt);
                    return createdAt >= monthStart && createdAt < monthEnd;
                  });

                  if (hasApprovedLateness || hasUnexcusedAbsence || hasDisciplinaryViolation) {
                    throw new Error(`+10 միավորը չի կարող տրվել․ ${previousMonth} ամսում առկա է հաստատված խախտում։`);
                  }
                }

                const confirmation = window.confirm(
                  `${selected.label}։ Միավորների փոփոխություն՝ ${selected.delta > 0 ? '+' : ''}${selected.delta}։ Հաստատո՞ւմ ես։`
                );
                if (!confirmation) {
                  message.textContent = 'Գործողությունը չեղարկվեց։';
                  return;
                }

                let result;

                if (action === 'disciplinaryViolation') {
                  result = await window.applyCourierPointChange({
                    courierId,
                    source: selected.source,
                    recordId,
                    delta: selected.delta,
                    reason: reasonInput || selected.label,
                    violationDate
                  });
                } else {
                  result = await window.awardCourierReward({
                    courierId,
                    rewardType: action,
                    recordId,
                    month: action === 'cleanMonth' ? previousMonth : undefined,
                    confirmedNoViolations: action === 'cleanMonth',
                    reason: reasonInput || selected.label
                  });
                }

                if (result.duplicate) {
                  message.textContent = 'Այս ամսվա այս պարգևը կամ գործողությունն արդեն գրանցված է։';
                } else if (result.applied) {
                  message.textContent = `Հաջողվեց։ Նոր միավորները՝ ${result.after}։`;
                  document.getElementById('pointsReason').value = '';
                  await loadPointsHistory();
                }
              } catch (error) {
                console.error(error);
                message.textContent = error.message || 'Գործողությունը չհաջողվեց։';
              } finally {
                submit.disabled = false;
              }
            });

            async function loadPointsHistory() {
              const historyBox = document.getElementById('pointsHistory');
              try {
                const history = await db.collection('courierPointHistory')
                  .orderBy('createdAt', 'desc')
                  .limit(50)
                  .get();

                const rows = history.docs
                  .filter(doc => couriers.some(c => c.id === doc.data().courierId))
                  .map(doc => {
                    const item = doc.data();
                    const courier = couriers.find(c => c.id === item.courierId);
                    const name = courier
                      ? [courier.name, courier.surname].filter(Boolean).join(' ')
                      : 'Առաքիչ';
                    const date = item.createdAt?.toDate
                      ? item.createdAt.toDate().toLocaleString('hy-AM')
                      : 'Ամսաթիվը հասանելի չէ';
                    const violationDateText = item.violationDate
                      ? new Date(item.violationDate + 'T00:00:00').toLocaleDateString('hy-AM')
                      : '';
                    const change = Number(item.change || 0);
                    return `<div style="padding:10px;margin:8px 0;border:1px solid #ddd;border-radius:8px">
                      <strong>${escapeHtml(name)}</strong>
                      <p>${escapeHtml(item.reason || item.source || 'Միավորների փոփոխություն')}</p>
                      <p>Փոփոխություն՝ <strong>${change > 0 ? '+' : ''}${change}</strong> | Մնացորդ՝ ${escapeHtml(item.pointsAfter ?? '—')}</p>
                      ${violationDateText ? `<p>Խախտման ամսաթիվ՝ <strong>${escapeHtml(violationDateText)}</strong></p>` : ''}
                      <small>Գրանցման ամսաթիվ՝ ${escapeHtml(date)}</small>
                    </div>`;
                  }).join('');

                historyBox.innerHTML = rows || '<p>Փոփոխությունների պատմություն դեռ չկա։</p>';
              } catch (error) {
                historyBox.textContent = 'Պատմությունը բեռնել չհաջողվեց։ ' + error.message;
              }
            }

            await loadPointsHistory();
          })
          .catch(error => {
            content.innerHTML = '<h3>Խրախուսումներ</h3>';
            const errorText = document.createElement('p');
            errorText.textContent = 'Տվյալները բեռնել չհաջողվեց։ ' + (error.message || '');
            content.appendChild(errorText);
          });
      } else if (page === 'partners') {
        content.innerHTML = '<h3>Գործընկերներ</h3><p>Բեռնվում է...</p>';
        if (typeof window.renderRocketaPartners === 'function') {
          window.renderRocketaPartners().catch(error => {
            console.error(error);
            content.innerHTML = '<h3>Գործընկերներ</h3>';
            const errorText = document.createElement('p');
            errorText.textContent = 'Տվյալները բեռնել չհաջողվեց։ ' + (error.message || '');
            content.appendChild(errorText);
          });
        } else {
          content.innerHTML = '<h3>Գործընկերներ</h3><p>Գործընկերների մոդուլը չի բեռնվել։</p>';
        }
      } else {
        content.innerHTML = `<h3>${titles[page]}</h3>
          <p>Այս բաժինը պատրաստման փուլում է։</p>`;
      }
    });
  });

  document.getElementById('logoutButton').addEventListener('click', () => {
    auth.signOut();
  });
});
