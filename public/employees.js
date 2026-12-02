window.openManagementEmployees = async function () {
  const content = document.getElementById('dashboardContent');

  content.innerHTML = `
    <h3>Աշխատակիցներ</h3>
    <form id="employeeForm">
      <input id="empName" placeholder="Անուն" required>
      <input id="empSurname" placeholder="Ազգանուն" required>
      <input id="empPhone" placeholder="Հեռախոսահամար" required>
      <input id="empPosition" placeholder="Պաշտոն" required>
      <select id="empStatus">
        <option value="active">Աշխատում է</option>
        <option value="inactive">Ժամանակավորապես չի աշխատում</option>
      </select>
      <button type="submit">ԱՎԵԼԱՑՆԵԼ</button>
    </form>
    <p id="employeeMessage"></p>
    <div id="employeeList"></div>
  `;

  const db = firebase.firestore();
  const form = document.getElementById('employeeForm');
  const message = document.getElementById('employeeMessage');
  const list = document.getElementById('employeeList');

  async function loadEmployees() {
    list.textContent = 'Բեռնվում է...';

    try {
      const snapshot = await db.collection('employees')
        .orderBy('createdAt', 'desc').get();

      list.innerHTML = '';

      snapshot.forEach(doc => {
        const employee = doc.data();
        const item = document.createElement('div');
        item.className = 'dashboard-item';

        const name = document.createElement('strong');
        name.textContent = employee.name + ' ' + employee.surname;

        const details = document.createElement('p');
        details.textContent =
          employee.phone + ' | ' + employee.position;

        const status = document.createElement('p');
        status.textContent =
          employee.status === 'active' ? 'Աշխատում է' : 'Չի աշխատում';

        item.append(name, details, status);
        list.appendChild(item);
      });

      if (snapshot.empty) {
        list.textContent = 'Աշխատակիցներ դեռ չկան։';
      }
    } catch (error) {
      list.textContent = 'Տվյալները բեռնել չհաջողվեց։';
      console.error(error);
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    try {
      await db.collection('employees').add({
        name: document.getElementById('empName').value.trim(),
        surname: document.getElementById('empSurname').value.trim(),
        phone: document.getElementById('empPhone').value.trim(),
        position: document.getElementById('empPosition').value.trim(),
        status: document.getElementById('empStatus').value,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      message.textContent = 'Աշխատակիցը հաջողությամբ ավելացվեց։';
      form.reset();
      await loadEmployees();
    } catch (error) {
      message.textContent = 'Չհաջողվեց պահպանել տվյալները։';
      console.error(error);
    }
  });

  await loadEmployees();
};

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-page="employees"]');
  if (!button) return;

  event.stopImmediatePropagation();
  event.preventDefault();
  window.openEmployees();
}, true);

window.openEmployees = function () {
  const content = document.getElementById('dashboardContent');

  content.innerHTML = `
    <h3>Անձնակազմ</h3>
    <div class="dashboard-grid">
      <button class="dashboard-item" id="managementEmployees">
        Կառավարող աշխատակիցներ
      </button>
      <button class="dashboard-item" id="courierEmployees">
        Առաքիչներ
      </button>
    </div>
  `;

  document.getElementById('managementEmployees')
    .addEventListener('click', () => window.openManagementEmployees());

  document.getElementById('courierEmployees')
    .addEventListener('click', () => window.openCouriers());
};
