window.openCouriers = async function () {
  const content = document.getElementById('dashboardContent');

  content.innerHTML = `
    <h3>Առաքիչներ</h3>
    <form id="courierForm">
      <input id="courierName" placeholder="Անուն" required>
      <input id="courierSurname" placeholder="Ազգանուն" required>
      <input id="courierPhone" placeholder="Հեռախոսահամար" required>
      <select id="courierTransport" required>
        <option value="">Տրանսպորտի տեսակ</option>
        <option value="Մոպեդ">Մոպեդ</option>
        <option value="Էլեկտրական հեծանիվ">Էլեկտրական հեծանիվ</option>
        <option value="Հեծանիվ">Հեծանիվ</option>
        <option value="Մեքենա">Մեքենա</option>
      </select>
      <select id="courierStatus">
        <option value="active">Աշխատում է</option>
        <option value="inactive">Ժամանակավորապես չի աշխատում</option>
      </select>
      <button type="submit">ԱՎԵԼԱՑՆԵԼ ԱՌԱՔԻՉ</button>
    </form>
    <p id="courierMessage"></p>
    <div id="courierList"></div>
  `;

  const db = firebase.firestore();
  const form = document.getElementById('courierForm');
  const message = document.getElementById('courierMessage');
  const list = document.getElementById('courierList');

  async function loadCouriers() {
    list.textContent = 'Բեռնվում է...';

    try {
      const snapshot = await db.collection('couriers')
        .orderBy('createdAt', 'desc').get();

      list.innerHTML = '';

      snapshot.forEach(doc => {
        const courier = doc.data();
        const item = document.createElement('div');
        item.className = 'dashboard-item';

        const name = document.createElement('strong');
        name.textContent = courier.name + ' ' + courier.surname;

        const details = document.createElement('p');
        details.textContent =
          courier.phone + ' | ' + courier.transport;

        const currentPoints = Number.isFinite(Number(courier.points))
          ? Number(courier.points)
          : window.ROCKETA_POINTS_CONFIG.initialPoints;

        const points = document.createElement('p');
        const monitoring = courier.pointsStatus === 'monitoring'
          || currentPoints < window.ROCKETA_POINTS_CONFIG.monitoringThreshold;
        points.textContent = `Միավորներ՝ ${currentPoints}/120 · ${
          monitoring ? 'Ուշադրության կարիք ունի' : 'Նորմալ'
        }`;
        points.style.fontWeight = 'bold';
        points.style.color = monitoring ? '#dc2626' : '#16a34a';

        const fineBalance = Number(courier.fineBalance) || 0;
        const finePaid = Number(courier.finePaid) || 0;
        const fineTotal = Number(courier.fineTotal) || (fineBalance + finePaid);

        const fines = document.createElement('div');
        fines.style.padding = '10px';
        fines.style.margin = '8px 0';
        fines.style.border = '1px solid #888';
        fines.style.borderRadius = '8px';

        const totalLine = document.createElement('p');
        totalLine.textContent = `Ընդհանուր տուգանքներ՝ ${fineTotal.toLocaleString('hy-AM')} դրամ`;

        const paidLine = document.createElement('p');
        paidLine.textContent = `Վճարված՝ ${finePaid.toLocaleString('hy-AM')} դրամ`;
        paidLine.style.color = '#16a34a';

        const balanceLine = document.createElement('p');
        balanceLine.textContent = `Չմարված՝ ${fineBalance.toLocaleString('hy-AM')} դրամ`;
        balanceLine.style.fontWeight = 'bold';
        balanceLine.style.color = fineBalance > 0 ? '#dc2626' : '#16a34a';

        fines.append(totalLine, paidLine, balanceLine);

        const paymentButton = document.createElement('button');
        paymentButton.type = 'button';
        paymentButton.textContent = 'ԳՐԱՆՑԵԼ ՏՈՒԳԱՆՔԻ ՎՃԱՐՈՒՄԸ';

        const paymentPanel = document.createElement('div');
        paymentPanel.style.display = 'none';
        paymentPanel.style.padding = '10px';
        paymentPanel.style.margin = '8px 0';
        paymentPanel.style.border = '1px solid #FF6600';
        paymentPanel.style.borderRadius = '8px';

        const paymentForm = document.createElement('form');

        const paymentAmount = document.createElement('input');
        paymentAmount.type = 'number';
        paymentAmount.min = '1';
        paymentAmount.step = '1';
        paymentAmount.max = String(fineBalance);
        paymentAmount.placeholder = 'Վճարման գումար (դրամ)';
        paymentAmount.required = true;
        paymentAmount.style.width = '100%';

        const paymentNote = document.createElement('input');
        paymentNote.type = 'text';
        paymentNote.placeholder = 'Նշում (պարտադիր չէ)';
        paymentNote.style.width = '100%';

        const paymentSubmit = document.createElement('button');
        paymentSubmit.type = 'submit';
        paymentSubmit.textContent = 'ՀԱՍՏԱՏԵԼ ՎՃԱՐՈՒՄԸ';

        const paymentCancel = document.createElement('button');
        paymentCancel.type = 'button';
        paymentCancel.textContent = 'ՉԵՂԱՐԿԵԼ';
        paymentCancel.addEventListener('click', () => {
          paymentPanel.style.display = 'none';
        });

        paymentForm.append(
          paymentAmount, paymentNote, paymentSubmit, paymentCancel
        );
        paymentPanel.appendChild(paymentForm);

        paymentButton.addEventListener('click', () => {
          paymentPanel.style.display =
            paymentPanel.style.display === 'none' ? 'block' : 'none';
        });

        paymentForm.addEventListener('submit', async event => {
          event.preventDefault();

          const amount = Number(paymentAmount.value);

          if (!Number.isInteger(amount) || amount <= 0) {
            alert('Մուտքագրիր ճիշտ դրական ամբողջ գումար։');
            return;
          }

          if (amount > fineBalance) {
            alert('Վճարման գումարը չի կարող գերազանցել չմարված տուգանքը։');
            return;
          }

          if (!confirm(
            `${courier.name} ${courier.surname}-ի համար գրանցե՞լ ` +
            `${amount.toLocaleString('hy-AM')} դրամ վճարում։`
          )) return;

          paymentSubmit.disabled = true;

          try {
            const paymentRef = db.collection('courierFinePayments').doc();
            const admin = firebase.auth().currentUser;

            await db.runTransaction(async transaction => {
              const freshDoc = await transaction.get(doc.ref);

              if (!freshDoc.exists) {
                throw new Error('Առաքիչը չի գտնվել։');
              }

              const freshCourier = freshDoc.data();
              const balance = Number(freshCourier.fineBalance) || 0;
              const paidBefore = Number(freshCourier.finePaid) || 0;

              if (amount > balance) {
                throw new Error('Մնացորդը փոխվել է։ Թարմացրու էջը և փորձիր կրկին։');
              }

              const total = Number(freshCourier.fineTotal) || (balance + paidBefore);

              transaction.update(doc.ref, {
                fineBalance: balance - amount,
                finePaid: paidBefore + amount,
                fineTotal: total
              });

              transaction.set(paymentRef, {
                courierId: doc.id,
                courierName: `${freshCourier.name || ''} ${freshCourier.surname || ''}`.trim(),
                amount,
                note: paymentNote.value.trim(),
                adminUid: admin ? admin.uid : '',
                adminEmail: admin ? (admin.email || '') : '',
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
              });
            });

            alert('Վճարումը հաջողությամբ գրանցվեց։');
            await loadCouriers();
          } catch (error) {
            alert(error.message || 'Չհաջողվեց գրանցել վճարումը։');
            console.error('Տուգանքի վճարման սխալը:', error);
            paymentSubmit.disabled = false;
          }
        });

        const paymentHistoryButton = document.createElement('button');
        paymentHistoryButton.type = 'button';
        paymentHistoryButton.textContent = 'ԴԻՏԵԼ ՎՃԱՐՈՒՄՆԵՐԻ ՊԱՏՄՈՒԹՅՈՒՆԸ';

        const paymentHistoryContainer = document.createElement('div');
        paymentHistoryContainer.style.display = 'none';

        paymentHistoryButton.addEventListener('click', async () => {
          if (paymentHistoryContainer.style.display !== 'none') {
            paymentHistoryContainer.style.display = 'none';
            return;
          }

          paymentHistoryContainer.style.display = 'block';
          paymentHistoryContainer.textContent = 'Բեռնվում է վճարումների պատմությունը...';

          try {
            const paymentSnapshot = await db.collection('courierFinePayments')
              .where('courierId', '==', doc.id)
              .get();

            const records = [];
            paymentSnapshot.forEach(paymentDoc => records.push(paymentDoc.data()));

            records.sort((a, b) => {
              const timeA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
              const timeB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
              return timeB - timeA;
            });

            paymentHistoryContainer.innerHTML = '';

            const heading = document.createElement('h4');
            heading.textContent = 'Տուգանքների վճարումների պատմություն';
            paymentHistoryContainer.appendChild(heading);

            if (!records.length) {
              const empty = document.createElement('p');
              empty.textContent = 'Վճարումներ դեռ գրանցված չեն։';
              paymentHistoryContainer.appendChild(empty);
            }

            records.forEach(record => {
              const entry = document.createElement('div');
              entry.style.padding = '10px';
              entry.style.margin = '8px 0';
              entry.style.border = '1px solid #888';
              entry.style.borderRadius = '8px';

              const date = record.createdAt?.toDate
                ? record.createdAt.toDate().toLocaleString('hy-AM')
                : 'Ամսաթիվը նշված չէ';

              const amountLine = document.createElement('strong');
              amountLine.textContent =
                `Վճարված՝ ${Number(record.amount || 0).toLocaleString('hy-AM')} դրամ`;

              const dateLine = document.createElement('p');
              dateLine.textContent = `Ամսաթիվ՝ ${date}`;

              const adminLine = document.createElement('p');
              adminLine.textContent =
                `Գրանցել է՝ ${record.adminEmail || record.adminUid || 'Նշված չէ'}`;

              entry.append(amountLine, dateLine, adminLine);

              if (record.note) {
                const noteLine = document.createElement('p');
                noteLine.textContent = `Նշում՝ ${record.note}`;
                entry.appendChild(noteLine);
              }

              paymentHistoryContainer.appendChild(entry);
            });
          } catch (error) {
            paymentHistoryContainer.textContent =
              'Չհաջողվեց բեռնել վճարումների պատմությունը։';
            console.error(error);
          }
        });

        const historyButton = document.createElement('button');
        historyButton.textContent = 'ԴԻՏԵԼ ՄԻԱՎՈՐՆԵՐԻ ՊԱՏՄՈՒԹՅՈՒՆԸ';
        historyButton.type = 'button';

        const historyContainer = document.createElement('div');
        historyContainer.style.display = 'none';

        historyButton.addEventListener('click', async () => {
          if (historyContainer.style.display !== 'none') {
            historyContainer.style.display = 'none';
            return;
          }

          historyContainer.style.display = 'block';
          historyContainer.innerHTML = '<p>Բեռնվում է պատմությունը...</p>';
          historyButton.disabled = true;

          try {
            const historySnapshot = await db.collection('courierPointHistory')
              .where('courierId', '==', doc.id)
              .get();

            const records = [];
            historySnapshot.forEach(historyDoc => {
              records.push(historyDoc.data());
            });

            records.sort((a, b) => {
              const timeA = a.createdAt?.toDate
                ? a.createdAt.toDate().getTime() : 0;
              const timeB = b.createdAt?.toDate
                ? b.createdAt.toDate().getTime() : 0;
              return timeB - timeA;
            });

            historyContainer.innerHTML = '';

            const heading = document.createElement('h4');
            heading.textContent = 'Միավորների փոփոխությունների պատմություն';
            historyContainer.appendChild(heading);

            if (records.length === 0) {
              const empty = document.createElement('p');
              empty.textContent = 'Այս առաքիչի համար դեռ պատմություն չկա։';
              historyContainer.appendChild(empty);
            }

            records.forEach(record => {
              const entry = document.createElement('div');
              entry.style.padding = '10px';
              entry.style.margin = '8px 0';
              entry.style.border = '1px solid #888';
              entry.style.borderRadius = '8px';

              const date = record.createdAt?.toDate
                ? record.createdAt.toDate().toLocaleString('hy-AM')
                : 'Ամսաթիվը նշված չէ';

              const change = Number(record.change || 0);
              const changeLine = document.createElement('strong');
              changeLine.textContent =
                `Փոփոխություն՝ ${change > 0 ? '+' : ''}${change} միավոր`;
              changeLine.style.color = change > 0 ? '#16a34a'
                : change < 0 ? '#dc2626' : 'inherit';

              const reason = document.createElement('p');
              reason.textContent = `Պատճառ՝ ${record.reason || 'Նշված չէ'}`;

              const balance = document.createElement('p');
              balance.textContent =
                `Միավորներ՝ ${record.pointsBefore ?? '—'} → ${record.pointsAfter ?? '—'}`;

              const dateLine = document.createElement('small');
              dateLine.textContent = date;

              entry.append(changeLine, reason, balance, dateLine);
              historyContainer.appendChild(entry);
            });
          } catch (error) {
            console.error('Միավորների պատմության բեռնման սխալը:', error);
            historyContainer.textContent =
              'Չհաջողվեց բեռնել պատմությունը։ Ստուգիր կապը և Firestore-ի կանոնները։';
          } finally {
            historyButton.disabled = false;
          }
        });

        const status = document.createElement('p');
        status.textContent =
          courier.status === 'active' ? 'Աշխատում է' : 'Չի աշխատում';

        const editButton = document.createElement('button');
        editButton.textContent = 'ԽՄԲԱԳՐԵԼ';

        editButton.addEventListener('click', () => {
          const editForm = document.createElement('form');

          const nameInput = document.createElement('input');
          nameInput.value = courier.name || '';
          nameInput.placeholder = 'Անուն';
          nameInput.required = true;

          const surnameInput = document.createElement('input');
          surnameInput.value = courier.surname || '';
          surnameInput.placeholder = 'Ազգանուն';
          surnameInput.required = true;

          const phoneInput = document.createElement('input');
          phoneInput.value = courier.phone || '';
          phoneInput.placeholder = 'Հեռախոսահամար';
          phoneInput.required = true;

          const transportSelect = document.createElement('select');
          ['Մոպեդ', 'Էլեկտրական հեծանիվ', 'Հեծանիվ', 'Մեքենա']
            .forEach(value => {
              const option = document.createElement('option');
              option.value = value;
              option.textContent = value;
              transportSelect.appendChild(option);
            });
          transportSelect.value = courier.transport || 'Մոպեդ';

          const statusSelect = document.createElement('select');
          [
            { value: 'active', label: 'Աշխատում է' },
            { value: 'inactive', label: 'Ժամանակավորապես չի աշխատում' }
          ].forEach(entry => {
            const option = document.createElement('option');
            option.value = entry.value;
            option.textContent = entry.label;
            statusSelect.appendChild(option);
          });
          statusSelect.value = courier.status || 'active';

          const saveButton = document.createElement('button');
          saveButton.type = 'submit';
          saveButton.textContent = 'ՊԱՀՊԱՆԵԼ';

          const cancelButton = document.createElement('button');
          cancelButton.type = 'button';
          cancelButton.textContent = 'ՉԵՂԱՐԿԵԼ';
          cancelButton.addEventListener('click', loadCouriers);

          editForm.append(
            nameInput, surnameInput, phoneInput,
            transportSelect, statusSelect, saveButton, cancelButton
          );

          item.appendChild(editForm);

          editForm.addEventListener('submit', async event => {
            event.preventDefault();
            saveButton.disabled = true;

            try {
              await doc.ref.update({
                name: nameInput.value.trim(),
                surname: surnameInput.value.trim(),
                phone: phoneInput.value.trim(),
                transport: transportSelect.value,
                status: statusSelect.value
              });

              message.textContent = 'Առաքիչի տվյալները թարմացվեցին։';
              await loadCouriers();
            } catch (error) {
              message.textContent = 'Չհաջողվեց թարմացնել տվյալները։';
              console.error(error);
              saveButton.disabled = false;
            }
          });
        });


        const rewardButton = document.createElement('button');
        rewardButton.type = 'button';
        rewardButton.textContent = 'ԽՐԱԽՈՒՍԵԼ';

        const rewardPanel = document.createElement('div');
        rewardPanel.style.display = 'none';
        rewardPanel.style.marginTop = '10px';
        rewardPanel.style.padding = '12px';
        rewardPanel.style.border = '1px solid #FF6600';
        rewardPanel.style.borderRadius = '8px';

        const rewardForm = document.createElement('form');

        const rewardSelect = document.createElement('select');
        rewardSelect.required = true;
        [
          { value: '', label: 'Ընտրիր խրախուսման տեսակը' },
          { value: 'cleanMonth', label: 'Մեկ ամիս առանց խախտումների (+10)' },
          { value: 'highPerformance', label: 'Բարձր կատարողական (+5)' },
          { value: 'timelyObligations', label: 'Պարտավորությունների ժամանակին կատարում (+3)' }
        ].forEach(entry => {
          const option = document.createElement('option');
          option.value = entry.value;
          option.textContent = entry.label;
          rewardSelect.appendChild(option);
        });

        const monthInput = document.createElement('input');
        monthInput.type = 'month';
        monthInput.required = true;
        monthInput.placeholder = 'Ընտրիր ամիսը';

        const monthLabel = document.createElement('label');
        monthLabel.textContent = 'Ամիս՝ ';
        monthLabel.appendChild(monthInput);

        const noViolationsLabel = document.createElement('label');
        const noViolationsCheckbox = document.createElement('input');
        noViolationsCheckbox.type = 'checkbox';
        noViolationsCheckbox.required = true;
        noViolationsLabel.append(
          noViolationsCheckbox,
          document.createTextNode(' Հաստատում եմ՝ այդ ամսում խախտում չի եղել')
        );

        const recordInput = document.createElement('input');
        recordInput.type = 'text';
        recordInput.placeholder = 'Գրառման եզակի ID / հաշվետվության համար';
        recordInput.required = true;

        const reasonInput = document.createElement('input');
        reasonInput.type = 'text';
        reasonInput.placeholder = 'Պատճառ կամ լրացուցիչ նշում (ըստ ցանկության)';

        const rewardSubmit = document.createElement('button');
        rewardSubmit.type = 'submit';
        rewardSubmit.textContent = 'ՀԱՍՏԱՏԵԼ ԽՐԱԽՈՒՍՈՒՄԸ';

        const rewardCancel = document.createElement('button');
        rewardCancel.type = 'button';
        rewardCancel.textContent = 'ՉԵՂԱՐԿԵԼ';
        rewardCancel.addEventListener('click', () => {
          rewardPanel.style.display = 'none';
          rewardForm.reset();
          updateRewardFields();
        });

        function updateRewardFields() {
          const cleanMonth = rewardSelect.value === 'cleanMonth';
          monthLabel.style.display = cleanMonth ? 'block' : 'none';
          noViolationsLabel.style.display = cleanMonth ? 'block' : 'none';
          recordInput.style.display = cleanMonth ? 'none' : 'block';
          monthInput.required = cleanMonth;
          noViolationsCheckbox.required = cleanMonth;
          recordInput.required = !cleanMonth;
        }

        rewardSelect.addEventListener('change', updateRewardFields);
        updateRewardFields();

        rewardForm.append(
          rewardSelect,
          monthLabel,
          noViolationsLabel,
          recordInput,
          reasonInput,
          rewardSubmit,
          rewardCancel
        );
        rewardPanel.appendChild(rewardForm);

        rewardButton.addEventListener('click', () => {
          rewardPanel.style.display =
            rewardPanel.style.display === 'none' ? 'block' : 'none';
        });

        rewardForm.addEventListener('submit', async event => {
          event.preventDefault();

          const rewardType = rewardSelect.value;
          const rewardNames = {
            cleanMonth: 'Մեկ ամիս առանց խախտումների (+10)',
            highPerformance: 'Բարձր կատարողական (+5)',
            timelyObligations: 'Պարտավորությունների ժամանակին կատարում (+3)'
          };

          if (!rewardNames[rewardType]) return;

          if (!confirm(
            `Հաստատո՞ւմ ես «${rewardNames[rewardType]}» խրախուսումը՝ ` +
            `${courier.name} ${courier.surname}-ի համար։`
          )) return;

          rewardSubmit.disabled = true;

          try {
            await window.awardCourierReward({
              courierId: doc.id,
              rewardType,
              month: rewardType === 'cleanMonth' ? monthInput.value : undefined,
              confirmedNoViolations:
                rewardType === 'cleanMonth' ? noViolationsCheckbox.checked : undefined,
              recordId: rewardType !== 'cleanMonth'
                ? recordInput.value.trim() : undefined,
              reason: reasonInput.value.trim()
            });

            message.textContent = 'Խրախուսումը հաջողությամբ գրանցվեց։';
            await loadCouriers();
          } catch (error) {
            alert(error.message || 'Չհաջողվեց գրանցել խրախուսումը։');
            console.error('Խրախուսման սխալը:', error);
            rewardSubmit.disabled = false;
          }
        });

        item.append(
          name, details, points, fines,
          paymentButton, paymentPanel,
          paymentHistoryButton, paymentHistoryContainer,
          historyButton, historyContainer,
          rewardButton, rewardPanel,
          status, editButton
        );
        list.appendChild(item);
      });

      if (snapshot.empty) {
        list.textContent = 'Առաքիչներ դեռ չկան։';
      }
    } catch (error) {
      list.textContent = 'Տվյալները բեռնել չհաջողվեց։';
      console.error(error);
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();

    const courierAuth = window.ROCKETA_COURIER_AUTH;
    if (!courierAuth) {
      message.textContent = 'Առաքիչների Auth համակարգը հասանելի չէ։';
      return;
    }

    const phone = document.getElementById('courierPhone').value.trim();
    const phoneDigits = phone.replace(/\\D/g, '');
    if (phoneDigits.length < 8) {
      message.textContent = 'Ստուգիր հեռախոսահամարը։';
      return;
    }

    const loginUsername = 'courier_' + phoneDigits;
    const loginEmail = loginUsername + '@rocketa.test';
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    const randomValues = new Uint32Array(16);
    crypto.getRandomValues(randomValues);
    const temporaryPassword = Array.from(randomValues, n =>
      alphabet[n % alphabet.length]
    ).join('');

    let createdUser = null;

    try {
      const credential = await courierAuth.createUserWithEmailAndPassword(
        loginEmail,
        temporaryPassword
      );
      createdUser = credential.user;

      await db.collection('couriers').add({
        name: document.getElementById('courierName').value.trim(),
        surname: document.getElementById('courierSurname').value.trim(),
        phone,
        transport: document.getElementById('courierTransport').value,
        status: document.getElementById('courierStatus').value,
        authUid: createdUser.uid,
        loginUsername,
        loginEmail,
        points: window.ROCKETA_POINTS_CONFIG.initialPoints,
        pointsStatus: 'normal',
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      await courierAuth.signOut();

      message.textContent =
        'Առաքիչը և նրա մուտքի հաշիվը հաջողությամբ ստեղծվեցին։\\n' +
        'Մուտքանուն՝ ' + loginUsername + '\\n' +
        'Մուտքի էլ․ հասցե՝ ' + loginEmail + '\\n' +
        'Ժամանակավոր գաղտնաբառ՝ ' + temporaryPassword +
        '\\nՊահպանիր այս տվյալները և փոխանցիր առաքիչին։';
      message.style.whiteSpace = 'pre-line';
      message.style.fontWeight = 'bold';
      form.reset();
      await loadCouriers();
    } catch (error) {
      if (createdUser) {
        try {
          await createdUser.delete();
        } catch (cleanupError) {
          console.error('Թեստային հաշվի մաքրման սխալը:', cleanupError);
        }
      }
      try {
        await courierAuth.signOut();
      } catch (_) {}

      message.textContent = error.code === 'auth/email-already-in-use'
        ? 'Այս հեռախոսահամարի համար մուտքանուն արդեն գոյություն ունի։'
        : 'Չհաջողվեց ստեղծել առաքիչի հաշիվը։ ' + (error.message || '');
      console.error(error);
    }
  });

  await loadCouriers();
};
