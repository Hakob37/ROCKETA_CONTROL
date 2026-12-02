(() => {
  const ADMIN_UID = 'pTMMVwQ5oGWtWcCFW6oTSBDrDch2';
  const db = firebase.firestore();

  const categories = {
    courier: 'Առաքիչ դառնալու դիմումներ',
    employee: 'Կառավարող աշխատակից դառնալու դիմումներ',
    partner: 'Գործընկեր դառնալու դիմումներ',
    current_courier: 'Գործող առաքիչների դիմումներ'
  };

  const statuses = {
    new: 'Նոր',
    reviewing: 'Դիտարկվում է',
    more_info: 'Լրացուցիչ տեղեկություն է պահանջվում',
    approved: 'Հաստատված է',
    rejected: 'Մերժված է'
  };

  window.openApplications = async function () {
    const user = firebase.auth().currentUser;
    if (!user || user.uid !== ADMIN_UID) {
      alert('Մուտքի թույլտվություն չկա։');
      return;
    }

    const content = document.getElementById('dashboardContent');
    content.innerHTML = `
      <h3>Դիմումներ</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:15px 0">
        <select id="applicationCategory" style="padding:10px;flex:1;min-width:180px">
          <option value="">Բոլոր տեսակները</option>
          <option value="courier">Առաքիչ դառնալու</option>
          <option value="employee">Կառավարող աշխատակից</option>
          <option value="partner">Գործընկեր</option>
          <option value="current_courier">Գործող առաքիչ</option>
        </select>
        <select id="applicationStatus" style="padding:10px;flex:1;min-width:180px">
          <option value="">Բոլոր կարգավիճակները</option>
          <option value="new">Նոր</option>
          <option value="reviewing">Դիտարկվում է</option>
          <option value="more_info">Լրացուցիչ տեղեկություն է պահանջվում</option>
          <option value="approved">Հաստատված է</option>
          <option value="rejected">Մերժված է</option>
        </select>
        <button id="refreshApplications" style="padding:10px;background:#ff6600;color:white;border:0;border-radius:6px">Թարմացնել</button>
      </div>
      <div id="applicationsRecords">Բեռնվում է...</div>
    `;

    const records = document.getElementById('applicationsRecords');

    async function loadApplications() {
      records.textContent = 'Բեռնվում է...';

      try {
        const snapshot = await db.collection('applications').limit(100).get();
        const categoryFilter = document.getElementById('applicationCategory').value;
        const statusFilter = document.getElementById('applicationStatus').value;

        let items = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        items.sort((a, b) => {
          const aTime = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
          const bTime = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
          return bTime - aTime;
        });

        items = items.filter(item => {
          const category = item.category || item.type || '';
          const status = item.status || 'new';
          return (!categoryFilter || category === categoryFilter)
            && (!statusFilter || status === statusFilter);
        });

        records.innerHTML = '';

        if (!items.length) {
          records.textContent = 'Այս ընտրությամբ դիմումներ չկան։';
          return;
        }

        for (const item of items) {
          const card = document.createElement('div');
          card.style.cssText = 'border:1px solid #555;border-radius:8px;padding:12px;margin:12px 0';

          const category = item.category || item.type || '';
          const status = item.status || 'new';

          const title = document.createElement('strong');
          title.textContent = item.applicantName || item.name || 'Անանուն դիմող';

          const info = document.createElement('p');
          info.textContent =
            `${categories[category] || category || 'Տեսակը նշված չէ'} | ` +
            `${statuses[status] || status} | Հեռախոս՝ ${item.phone || 'նշված չէ'}`;

          const date = document.createElement('p');
          const created = item.createdAt?.toDate
            ? item.createdAt.toDate().toLocaleString('hy-AM')
            : 'Ամսաթիվը նշված չէ';
          date.textContent = `Ստեղծվել է՝ ${created}`;

          const details = document.createElement('p');
          details.textContent = item.details || item.message || item.comment || 'Մանրամասներ չկան';

          const actions = document.createElement('div');
          actions.style.cssText = 'display:flex;gap:7px;flex-wrap:wrap;margin-top:10px';

          const makeButton = (label, action) => {
            const button = document.createElement('button');
            button.textContent = label;
            button.style.cssText = 'padding:8px;background:#333;color:white;border:1px solid #777;border-radius:5px';
            button.addEventListener('click', action);
            actions.appendChild(button);
          };

          makeButton('Դիտել պատմությունը', async () => {
            let historyBox = card.querySelector('.application-history');
            if (historyBox) {
              historyBox.remove();
              return;
            }

            historyBox = document.createElement('div');
            historyBox.className = 'application-history';
            historyBox.textContent = 'Բեռնվում է...';
            card.appendChild(historyBox);

            try {
              const history = await db.collection('applications')
                .doc(item.id).collection('history')
                .orderBy('createdAt', 'desc').limit(30).get();

              historyBox.innerHTML = '';
              if (history.empty) {
                historyBox.textContent = 'Գործողությունների պատմություն դեռ չկա։';
                return;
              }

              history.forEach(entry => {
                const data = entry.data();
                const line = document.createElement('p');
                const time = data.createdAt?.toDate
                  ? data.createdAt.toDate().toLocaleString('hy-AM')
                  : '';
                line.textContent =
                  `${time} | ${statuses[data.status] || data.action || 'Մեկնաբանություն'} | ${data.note || ''}`;
                historyBox.appendChild(line);
              });
            } catch (error) {
              historyBox.textContent = 'Պատմությունը բեռնել չհաջողվեց։';
              console.error(error);
            }
          });

          makeButton('Դիտարկվում է', () => updateApplication(item.id, 'reviewing'));
          makeButton('Հաստատել', () => updateApplication(item.id, 'approved'));
          makeButton('Մերժել', () => updateApplication(item.id, 'rejected'));
          makeButton('Պահանջել տեղեկություն', async () => {
            const note = prompt('Ի՞նչ լրացուցիչ տեղեկություն է անհրաժեշտ։');
            if (note && note.trim()) {
              await updateApplication(item.id, 'more_info', note.trim());
            }
          });
          makeButton('Ներքին մեկնաբանություն', async () => {
            const note = prompt('Գրիր ներքին մեկնաբանությունը։');
            if (note && note.trim()) {
              await updateApplication(item.id, null, note.trim());
            }
          });

          card.append(title, info, date, details, actions);
          records.appendChild(card);
        }
      } catch (error) {
        console.error(error);
        records.textContent = 'Դիմումները բեռնել չհաջողվեց։ Ստուգիր Firestore-ի հասանելիությունը։';
      }
    }

    async function updateApplication(id, newStatus, note = '') {
      if (!confirm('Հաստատո՞ւմ ես այս գործողությունը։')) return;

      try {
        const batch = db.batch();
        const ref = db.collection('applications').doc(id);
        const historyRef = ref.collection('history').doc();

        const historyData = {
          action: newStatus ? 'status_change' : 'internal_comment',
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          createdBy: user.uid,
          note: note || ''
        };

        if (newStatus) {
          historyData.status = newStatus;
          batch.update(ref, {
            status: newStatus,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedBy: user.uid,
            ...(newStatus === 'more_info' ? { moreInfoRequest: note } : {})
          });
        } else {
          batch.update(ref, {
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedBy: user.uid
          });
        }

        batch.set(historyRef, historyData);
        await batch.commit();
        alert('Գործողությունը պահպանվեց։');
        await loadApplications();
      } catch (error) {
        console.error(error);
        alert('Չհաջողվեց պահպանել։ Ստուգիր Firestore-ի կանոնները։');
      }
    }

    document.getElementById('applicationCategory')
      .addEventListener('change', loadApplications);
    document.getElementById('applicationStatus')
      .addEventListener('change', loadApplications);
    document.getElementById('refreshApplications')
      .addEventListener('click', loadApplications);

    await loadApplications();
  };

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-page="applications"]');
    if (!button) return;

    event.stopImmediatePropagation();
    event.preventDefault();
    window.openApplications();
  }, true);
})();
