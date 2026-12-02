(() => {
  const root = document.getElementById('publicApplications');
  if (!root) return;

  const forms = {
    courier: {
      title: 'Առաքիչ դառնալու դիմում',
      fields: [
        ['name', 'Անուն, ազգանուն', 'text', true],
        ['phone', 'Հեռախոսահամար', 'tel', true],
        ['vehicle', 'Տրանսպորտի տեսակ', 'select', true, ['Մոպեդ', 'Էլեկտրական հեծանիվ', 'Հեծանիվ', 'Մեքենա']],
        ['experience', 'Առաքման աշխատանքի փորձ', 'select', true, ['Փորձ չունեմ', 'Մինչև 6 ամիս', '6 ամսից ավելի']],
        ['availability', 'Աշխատանքի նախընտրելի ժամերը', 'text', true],
        ['comment', 'Լրացուցիչ տեղեկություն', 'textarea', false]
      ]
    },
    employee: {
      title: 'Կառավարող աշխատակից դառնալու դիմում',
      fields: [
        ['name', 'Անուն, ազգանուն', 'text', true],
        ['phone', 'Հեռախոսահամար', 'tel', true],
        ['position', 'Ինչ պաշտոնի համար եք դիմում', 'text', true],
        ['experience', 'Աշխատանքային փորձ', 'textarea', true],
        ['availability', 'Աշխատանքի հասանելի ժամերը', 'text', true],
        ['comment', 'Լրացուցիչ տեղեկություն', 'textarea', false]
      ]
    },
    partner: {
      title: 'Գործընկեր դառնալու դիմում',
      fields: [
        ['businessName', 'Ընկերության / ռեստորանի անվանում', 'text', true],
        ['contactName', 'Կոնտակտային անձի անուն, ազգանուն', 'text', true],
        ['phone', 'Հեռախոսահամար', 'tel', true],
        ['address', 'Գործունեության հասցե', 'text', true],
        ['businessType', 'Գործունեության տեսակ', 'text', true],
        ['delivery', 'Ունե՞ք սեփական առաքում', 'select', true, ['Այո', 'Ոչ', 'Մասամբ']],
        ['comment', 'Համագործակցության առաջարկ / մանրամասներ', 'textarea', false]
      ]
    },
    current_courier: {
      title: 'Գործող առաքիչի դիմում',
      fields: [
        ['name', 'Անուն, ազգանուն', 'text', true],
        ['phone', 'Հեռախոսահամար', 'tel', true],
        ['requestType', 'Դիմումի տեսակ', 'select', true, ['Արձակուրդ', 'Գրաֆիկի փոփոխություն', 'Աշխատանքային այլ հարց']],
        ['startDate', 'Սկսելու ամսաթիվ', 'date', false],
        ['endDate', 'Ավարտի ամսաթիվ', 'date', false],
        ['details', 'Դիմումի մանրամասներ', 'textarea', true]
      ]
    }
  };

  root.innerHTML = `
    <section style="margin-top:25px;padding:18px;background:#171717;border:1px solid #444;border-radius:12px;color:#fff">
      <h2 style="color:#ff6600;margin-top:0">Դիմումներ ROCKETA DELIVERY-ին</h2>
      <p style="color:#ccc">Ընտրեք դիմումի տեսակը՝ ձևը լրացնելու համար։</p>
      <select id="publicApplicationType" style="width:100%;padding:12px;margin:10px 0;border-radius:7px">
        <option value="">Ընտրել դիմումի տեսակը</option>
        <option value="courier">Առաքիչ դառնալու դիմում</option>
        <option value="employee">Կառավարող աշխատակից դառնալու դիմում</option>
        <option value="partner">Գործընկեր դառնալու դիմում</option>
        <option value="current_courier">Գործող առաքիչի դիմում</option>
      </select>
      <div id="publicApplicationForm"></div>
    </section>
  `;

  const typeSelect = document.getElementById('publicApplicationType');
  const formRoot = document.getElementById('publicApplicationForm');

  typeSelect.addEventListener('change', () => {
    const config = forms[typeSelect.value];
    if (!config) {
      formRoot.innerHTML = '';
      return;
    }

    formRoot.innerHTML = `
      <h3 style="color:#ff6600">${config.title}</h3>
      <form id="draftApplicationForm">
        ${config.fields.map(([name, label, type, required, options]) => {
          let field = '';
          if (type === 'select') {
            field = `<select name="${name}" ${required ? 'required' : ''} style="width:100%;padding:11px;margin:6px 0 14px;border-radius:6px">
              <option value="">Ընտրել</option>
              ${options.map(option => `<option value="${option}">${option}</option>`).join('')}
            </select>`;
          } else if (type === 'textarea') {
            field = `<textarea name="${name}" ${required ? 'required' : ''} rows="3" style="width:100%;padding:11px;margin:6px 0 14px;border-radius:6px"></textarea>`;
          } else {
            field = `<input name="${name}" type="${type}" ${required ? 'required' : ''} style="width:100%;padding:11px;margin:6px 0 14px;border-radius:6px">`;
          }
          return `<label style="display:block;color:#ddd">${label}${required ? ' *' : ''}${field}</label>`;
        }).join('')}
        <p style="color:#ffb080;font-size:13px">Լրացրեք բոլոր պարտադիր դաշտերը և ուղարկեք դիմումը։</p>
        <button type="submit" style="width:100%;padding:13px;background:#ff6600;color:#fff;border:0;border-radius:7px">Ուղարկել դիմումը</button>
      </form>
    `;

    const applicationForm = formRoot.querySelector('#draftApplicationForm');
    applicationForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      if (!applicationForm.reportValidity()) return;

      const button = applicationForm.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Ուղարկվում է...';

      const payload = Object.fromEntries(new FormData(applicationForm));
      payload.category = typeSelect.value;
      payload.website = '';

      try {
        await fetch('https://script.google.com/macros/s/AKfycbw6PjxBZPXJUYfT9Mh6e_JyeVaFQaooioFV_EaX3RWqRnj_6xjFIlNucvsTa0hOcXCwDw/exec', {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify(payload)
        });

        formRoot.innerHTML = '<p style="color:#7CFC98">Դիմումն ուղարկելու հարցումն ուղարկվեց։ Խնդրում ենք կապի սպասել։</p>';
      } catch (error) {
        button.disabled = false;
        button.textContent = 'Կրկին փորձել';
        alert('Չհաջողվեց ուղարկել դիմումը։ Ստուգեք ինտերնետ կապը և փորձեք կրկին։');
      }
    });
  });
})();
