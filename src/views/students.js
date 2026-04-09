// ============================================================
// students.js — View de Gerenciamento de Alunos
// ============================================================
import {
  listStudents, createStudent, updateStudent, deleteStudent, getStudent,
  addStudentInstitution, updateStudentInstitution, deleteStudentInstitution, checkStudentEmail
} from '../services/studentService.js';
import { avatarHTML, formatMoney, loadingHTML, emptyHTML, renderPagination, inputClass, labelHTML } from '../utils/uiHelpers.js';
import { formatDate } from '../utils/dateHelpers.js';
import { getStatusBadgeHTML } from '../utils/statusHelpers.js';

const PAGE_SIZE = 10;
let currentPage = 1;
let currentSearch = '';

// Faculdades extras no formulário (temporário, antes de salvar)
let _extraInstitutions = [];

export async function renderStudents(container) {
  const role = window.currentRole || 'aluno';

  // Aluno não tem acesso à lista de alunos
  if (role === 'aluno') {
    if (window.navigate) navigate('meus-trabalhos');
    return;
  }

  const canEdit = ['admin', 'secretaria', 'academico'].includes(role);

  container.innerHTML = `
    <div class="p-8 space-y-6 max-w-7xl mx-auto">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 class="text-3xl font-black tracking-tight">Diretório de Alunos</h2>
          <p class="text-slate-500 mt-1">Gerencie e acompanhe seus alunos.</p>
        </div>
        ${canEdit ? `<button onclick="openStudentModal()" class="bg-primary hover:bg-blue-600 text-white font-semibold text-sm px-5 py-2.5 rounded-xl flex items-center gap-2 transition-all shadow-lg shadow-primary/20">
          <span class="material-symbols-outlined text-lg">person_add</span>Adicionar Aluno
        </button>` : `<span class="text-xs font-semibold text-slate-400 bg-slate-100 px-3 py-1.5 rounded-xl">Modo visualização</span>`}
      </div>
      <div id="students-table-wrapper">${loadingHTML('Carregando alunos...')}</div>
    </div>`;

  window._viewSearch = (q) => { currentSearch = q; currentPage = 1; loadStudents(); };
  window.openStudentModal = (id) => canEdit ? openStudentForm(id) : null;
  window.deleteStudentAction = canEdit ? confirmDeleteStudent : () => showToast('Sem permissão para excluir.', 'error');
  window.viewStudentProfile = viewStudent;
  window._studentsCanEdit = canEdit;

  await loadStudents();
}

async function loadStudents() {
  const wrapper = document.getElementById('students-table-wrapper');
  if (!wrapper) return;
  try {
    const { data, count } = await listStudents({ search: currentSearch, page: currentPage, limit: PAGE_SIZE });
    renderTable(data, count, wrapper);
  } catch(e) {
    wrapper.innerHTML = `<p class="text-rose-500 p-4">Erro: ${e.message}</p>`;
  }
}

function renderTable(students, total, wrapper) {
  if (students.length === 0 && !currentSearch) {
    wrapper.innerHTML = emptyHTML('Nenhum aluno cadastrado', 'Clique em "Adicionar Aluno" para começar.', 'school');
    return;
  }

  const rows = students.length === 0
    ? `<tr><td colspan="7" class="px-6 py-12 text-center text-slate-400">Nenhum resultado encontrado.</td></tr>`
    : students.map(s => {
        const wCount = s.works?.[0]?.count ?? s.works?.length ?? 0;
        return `<tr class="hover:bg-slate-50 transition-colors">
          <td class="px-6 py-4">
            <div class="flex items-center gap-3">
              ${avatarHTML(s.name, 'size-8', 'text-xs')}
              <span class="text-sm font-medium">${s.name}</span>
            </div>
          </td>
          <td class="px-6 py-4 text-sm text-slate-500">${s.email || '—'}</td>
          <td class="px-6 py-4 text-sm text-slate-500">${s.phone || '—'}</td>
          <td class="px-6 py-4">
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">${s.course || '—'}</span>
          </td>
          <td class="px-6 py-4 text-sm text-slate-500">${s.institution || '—'}</td>
          <td class="px-6 py-4">
            <div class="flex items-center gap-2">
              <div class="w-20 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div class="bg-primary h-full rounded-full" style="width:${Math.min(wCount*10,100)}%"></div>
              </div>
              <span class="text-xs font-bold text-slate-700">${wCount}</span>
            </div>
          </td>
          <td class="px-6 py-4 text-right">
            <div class="flex items-center justify-end gap-1 text-slate-400">
              <button onclick="viewStudentProfile('${s.id}')" title="Ver perfil" class="p-1.5 hover:text-primary transition-colors rounded-lg hover:bg-primary/5"><span class="material-symbols-outlined text-xl">visibility</span></button>
              ${window._studentsCanEdit ? `
              <button onclick="openStudentModal('${s.id}')" title="Editar" class="p-1.5 hover:text-primary transition-colors rounded-lg hover:bg-primary/5"><span class="material-symbols-outlined text-xl">edit</span></button>
              <button onclick="deleteStudentAction('${s.id}','${s.name.replace(/'/g,"\\'")}')" title="Excluir" class="p-1.5 hover:text-rose-500 transition-colors rounded-lg hover:bg-rose-50"><span class="material-symbols-outlined text-xl">delete</span></button>` : ''}
            </div>
          </td>
        </tr>`;
      }).join('');

  wrapper.innerHTML = `
    <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead><tr class="bg-slate-50 border-b border-slate-200">
            <th class="px-6 py-4 text-sm font-semibold text-slate-700">Nome</th>
            <th class="px-6 py-4 text-sm font-semibold text-slate-700">Email</th>
            <th class="px-6 py-4 text-sm font-semibold text-slate-700">Telefone</th>
            <th class="px-6 py-4 text-sm font-semibold text-slate-700">Curso</th>
            <th class="px-6 py-4 text-sm font-semibold text-slate-700">Instituição</th>
            <th class="px-6 py-4 text-sm font-semibold text-slate-700">Trabalhos</th>
            <th class="px-6 py-4 text-sm font-semibold text-slate-700 text-right">Ações</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">${rows}</tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t border-slate-100 flex items-center justify-between">
        <p class="text-sm text-slate-500">Exibindo ${students.length} de ${total} alunos</p>
        ${renderPagination(currentPage, total, PAGE_SIZE, (p) => { currentPage = p; loadStudents(); })}
      </div>
    </div>`;
}

// ─── Helpers de senha ───────────────────────────────────────
function togglePasswordVisibility(inputId, btnId) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    if (btn) btn.innerHTML = '<span class="material-symbols-outlined text-lg">visibility_off</span>';
  } else {
    input.type = 'password';
    if (btn) btn.innerHTML = '<span class="material-symbols-outlined text-lg">visibility</span>';
  }
}

function passwordFieldHTML(labelText, inputId, btnId, placeholder = '') {
  return `
    <div>
      ${labelHTML(labelText)}
      <div class="relative flex items-center">
        <input id="${inputId}" type="password" class="${inputClass()} pr-10" placeholder="${placeholder}"/>
        <button type="button" id="${btnId}" onclick="togglePwd('${inputId}','${btnId}')"
          class="absolute right-2.5 text-slate-400 hover:text-slate-600 transition-colors">
          <span class="material-symbols-outlined text-lg">visibility</span>
        </button>
      </div>
    </div>`;
}

function copyToClipboard(text, label = 'Texto') {
  navigator.clipboard.writeText(text).then(() => showToast(`${label} copiado!`, 'success'));
}

// ─── Formulário de criação/edição ───────────────────────────
function openStudentForm(id = null) {
  _extraInstitutions = [];
  const isEdit = !!id;

  const body = buildStudentFormBody(id);
  const footer = `
    <button onclick="closeModal()" class="border border-slate-200 text-slate-600 font-semibold text-sm px-5 py-2 rounded-xl hover:bg-slate-50 transition-all">Cancelar</button>
    <button id="sf-save" onclick="saveStudent('${id||''}')" class="bg-primary hover:bg-blue-600 text-white font-semibold text-sm px-5 py-2 rounded-xl transition-all shadow-lg shadow-primary/20">
      ${isEdit ? 'Salvar Alterações' : 'Criar Aluno'}
    </button>`;

  openModal(isEdit ? 'Editar Aluno' : 'Novo Aluno', body, footer);

  // Expõe helpers globais usados no HTML inline
  window.togglePwd = togglePasswordVisibility;
  window.addExtraInstitution = addExtraInstitutionField;
  window.removeExtraInstitution = removeExtraInstitutionField;

  // Se editando, preenche os dados
  if (isEdit) {
    getStudent(id).then(s => {
      if (!s) return;
      document.getElementById('sf-name').value              = s.name              || '';
      document.getElementById('sf-email').value             = s.email             || '';
      document.getElementById('sf-phone').value             = s.phone             || '';
      document.getElementById('sf-course').value            = s.course            || '';
      document.getElementById('sf-institution').value       = s.institution       || '';
      document.getElementById('sf-ava-login').value         = s.ava_login         || '';
      document.getElementById('sf-ava-password').value      = s.ava_password      || '';
      document.getElementById('sf-prof-regente').value      = s.professor_regente  || '';
      document.getElementById('sf-prof-mediador').value     = s.professor_mediador || '';
      document.getElementById('sf-notes').value             = s.notes             || '';

      // Preenche faculdades extras existentes
      const institutions = s.student_institutions || [];
      institutions.forEach(inst => {
        addExtraInstitutionField(inst);
      });
    }).catch(() => {});
  }

  window.saveStudent = async (sid) => {
    const errEl = document.getElementById('sf-error');
    errEl.classList.add('hidden');
    const name = document.getElementById('sf-name').value.trim();
    if (!name) { errEl.textContent = 'Nome é obrigatório.'; errEl.classList.remove('hidden'); return; }

    const emailInput = document.getElementById('sf-email').value.trim();

    const data = {
      name,
      email:              emailInput,
      phone:              document.getElementById('sf-phone').value.trim(),
      course:             document.getElementById('sf-course').value.trim(),
      institution:        document.getElementById('sf-institution').value.trim(),
      ava_login:          document.getElementById('sf-ava-login').value.trim(),
      ava_password:       document.getElementById('sf-ava-password').value.trim(),
      professor_regente:  document.getElementById('sf-prof-regente').value.trim(),
      professor_mediador: document.getElementById('sf-prof-mediador').value.trim(),
      notes:              document.getElementById('sf-notes').value.trim(),
    };

    const btn = document.getElementById('sf-save');
    btn.disabled = true; btn.textContent = 'Salvando...';

    try {
      if (emailInput) {
        const isDuplicateEmail = await checkStudentEmail(emailInput, sid || null);
        if (isDuplicateEmail) {
          throw new Error('Este email já está cadastrado para outro aluno.');
        }
      }
      let studentId = sid;
      if (sid) {
        await updateStudent(sid, data);
      } else {
        const created = await createStudent(data);
        studentId = created.id;
      }

      // Salvar/atualizar faculdades extras
      const extraItems = document.querySelectorAll('.extra-institution-item');
      for (const item of extraItems) {
        const instId    = item.dataset.instId || null;
        const instName  = item.querySelector('.ei-institution').value.trim();
        if (!instName) continue;

        const payload = {
          student_id:         studentId,
          institution_name:   instName,
          course:             item.querySelector('.ei-course').value.trim(),
          ava_login:          item.querySelector('.ei-ava-login').value.trim(),
          ava_password:       item.querySelector('.ei-ava-password').value.trim(),
          professor_regente:  item.querySelector('.ei-prof-regente').value.trim(),
          professor_mediador: item.querySelector('.ei-prof-mediador').value.trim(),
        };

        if (instId) {
          await updateStudentInstitution(instId, payload);
        } else {
          await addStudentInstitution(payload);
        }
      }

      // Remover faculdades marcadas para exclusão
      for (const delId of window._deletedInstitutions || []) {
        await deleteStudentInstitution(delId);
      }
      window._deletedInstitutions = [];

      closeModal();
      showToast(sid ? 'Aluno atualizado!' : 'Aluno criado com sucesso!', 'success');
      await loadStudents();
    } catch(e) {
      errEl.textContent = e.message; errEl.classList.remove('hidden');
      btn.disabled = false; btn.textContent = sid ? 'Salvar Alterações' : 'Criar Aluno';
    }
  };
}

function buildStudentFormBody(id) {
  return `
    <div class="space-y-5">
      <div id="sf-error" class="hidden text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-lg"></div>
      <!-- Info básica -->
      <div>
        <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Informações Pessoais</p>
        <div class="grid grid-cols-2 gap-4">
          <div class="col-span-2">
            ${labelHTML('Nome Completo', true)}
            <input id="sf-name" type="text" class="${inputClass()}" placeholder="João da Silva" required/>
          </div>
          <div>
            ${labelHTML('Email')}
            <input id="sf-email" type="email" class="${inputClass()}" placeholder="joao@email.com"/>
          </div>
          <div>
            ${labelHTML('Telefone')}
            <input id="sf-phone" type="text" class="${inputClass()}" placeholder="(11) 99999-9999"/>
          </div>
        </div>
      </div>

      <!-- Faculdade principal -->
      <div class="bg-slate-50 rounded-xl p-4 space-y-3 border border-slate-200">
        <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
          <span class="material-symbols-outlined text-sm">school</span> Faculdade Principal
        </p>
        <div class="grid grid-cols-2 gap-4">
          <div>
            ${labelHTML('Curso')}
            <input id="sf-course" type="text" class="${inputClass()}" placeholder="Administração"/>
          </div>
          <div>
            ${labelHTML('Instituição')}
            <input id="sf-institution" type="text" class="${inputClass()}" placeholder="USP"/>
          </div>
          <div>
            ${labelHTML('Login AVA')}
            <input id="sf-ava-login" type="text" class="${inputClass()}" placeholder="joao.silva@faculdade.edu.br"/>
          </div>
          ${passwordFieldHTML('Senha AVA', 'sf-ava-password', 'sf-ava-pwd-btn', '••••••••')}
          <div>
            ${labelHTML('Professor Regente')}
            <input id="sf-prof-regente" type="text" class="${inputClass()}" placeholder="Prof. Nome Sobrenome"/>
          </div>
          <div>
            ${labelHTML('Professor Mediador')}
            <input id="sf-prof-mediador" type="text" class="${inputClass()}" placeholder="Prof. Nome Sobrenome"/>
          </div>
        </div>
      </div>

      <!-- Faculdades extras -->
      <div>
        <div class="flex items-center justify-between mb-2">
          <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <span class="material-symbols-outlined text-sm">add_circle</span> Faculdades Adicionais
          </p>
          <button type="button" onclick="addExtraInstitution()"
            class="text-xs font-semibold text-primary hover:text-blue-700 flex items-center gap-1 transition-colors">
            <span class="material-symbols-outlined text-base">add</span> Adicionar Faculdade
          </button>
        </div>
        <div id="extra-institutions-list" class="space-y-3"></div>
      </div>

      <!-- Observações -->
      <div>
        ${labelHTML('Observações')}
        <textarea id="sf-notes" rows="3" class="${inputClass()}" placeholder="Anotações sobre o aluno..."></textarea>
      </div>

    </div>`;
}

let _extraInstCounter = 0;
function addExtraInstitutionField(prefill = null) {
  if (!window._deletedInstitutions) window._deletedInstitutions = [];
  const list = document.getElementById('extra-institutions-list');
  if (!list) return;

  const idx   = ++_extraInstCounter;
  const instId = prefill?.id || '';

  const div = document.createElement('div');
  div.className = 'extra-institution-item bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3 relative';
  if (instId) div.dataset.instId = instId;

  div.innerHTML = `
    <button type="button" onclick="removeExtraInstitution(this,'${instId}')"
      class="absolute top-3 right-3 text-slate-400 hover:text-rose-500 transition-colors">
      <span class="material-symbols-outlined text-lg">close</span>
    </button>
    <p class="text-xs font-semibold text-blue-700 uppercase tracking-wider">Faculdade ${idx}</p>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Instituição *</label>
        <input type="text" class="ei-institution ${inputClass()}" placeholder="Nome da Faculdade" value="${prefill?.institution_name || ''}"/>
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Curso</label>
        <input type="text" class="ei-course ${inputClass()}" placeholder="Ex: Direito" value="${prefill?.course || ''}"/>
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Login AVA</label>
        <input type="text" class="ei-ava-login ${inputClass()}" placeholder="login@faculdade.edu.br" value="${prefill?.ava_login || ''}"/>
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Senha AVA</label>
        <div class="relative flex items-center">
          <input type="password" class="ei-ava-password ${inputClass()} pr-10" placeholder="••••••••" value="${prefill?.ava_password || ''}"/>
          <button type="button" onclick="this.previousElementSibling.type = this.previousElementSibling.type==='password'?'text':'password'; this.querySelector('span').textContent = this.previousElementSibling.type==='password'?'visibility':'visibility_off'"
            class="absolute right-2.5 text-slate-400 hover:text-slate-600 transition-colors">
            <span class="material-symbols-outlined text-lg">visibility</span>
          </button>
        </div>
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Professor Regente</label>
        <input type="text" class="ei-prof-regente ${inputClass()}" placeholder="Prof. Nome" value="${prefill?.professor_regente || ''}"/>
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Professor Mediador</label>
        <input type="text" class="ei-prof-mediador ${inputClass()}" placeholder="Prof. Nome" value="${prefill?.professor_mediador || ''}"/>
      </div>
    </div>`;

  list.appendChild(div);
}

function removeExtraInstitutionField(btn, instId) {
  const item = btn.closest('.extra-institution-item');
  if (!item) return;
  // Se já está salvo no banco, marca para deletar
  if (instId) {
    if (!window._deletedInstitutions) window._deletedInstitutions = [];
    window._deletedInstitutions.push(instId);
  }
  item.remove();
}

// ─── Confirmar exclusão ─────────────────────────────────────
async function confirmDeleteStudent(id, name) {
  openModal('Excluir Aluno', `
    <div class="text-center py-4">
      <span class="material-symbols-outlined text-5xl text-rose-400">delete</span>
      <p class="font-semibold text-slate-800 mt-3">Excluir "${name}"?</p>
      <p class="text-sm text-slate-500 mt-1">Esta ação não pode ser desfeita. Todos os trabalhos vinculados perderão o aluno.</p>
    </div>`,
    `<button onclick="closeModal()" class="border border-slate-200 text-slate-600 font-semibold text-sm px-5 py-2 rounded-xl hover:bg-slate-50">Cancelar</button>
     <button onclick="doDeleteStudent('${id}')" class="bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm px-5 py-2 rounded-xl transition-all">Excluir</button>`
  );
  window.doDeleteStudent = async (sid) => {
    try { await deleteStudent(sid); closeModal(); showToast('Aluno excluído.', 'success'); await loadStudents(); }
    catch(e) { showToast(e.message, 'error'); }
  };
}

// ─── Perfil do aluno ────────────────────────────────────────
async function viewStudent(id) {
  openModal('Perfil do Aluno', '<div class="flex justify-center py-8"><div class="w-6 h-6 border-2 border-primary border-t-transparent rounded-full spin"></div></div>');
  try {
    const s = await getStudent(id);
    const works = s.works || [];
    const institutions = s.student_institutions || [];

    const worksHTML = works.length === 0
      ? '<p class="text-slate-400 text-sm text-center py-4">Nenhum trabalho vinculado.</p>'
      : works.map(w => `
          <div class="flex items-center justify-between py-2.5 border-b border-slate-50 last:border-0">
            <div>
              <p class="text-sm font-medium">${w.title}</p>
              <p class="text-xs text-slate-500">${w.subject || '—'} · ${formatDate(w.delivery_date)}</p>
            </div>
            ${getStatusBadgeHTML(w.status)}
          </div>`).join('');

    // Card de dados AVA de uma faculdade
    function institutionCardHTML(label, inst) {
      const hasData = inst.ava_login || inst.ava_password || inst.professor_regente || inst.professor_mediador;
      if (!hasData && !inst.institution_name) return '';
      return `
        <div class="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 space-y-3">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-blue-600 text-base">school</span>
            <p class="text-xs font-bold text-blue-700 uppercase tracking-wide">${label}</p>
          </div>
          ${inst.institution_name ? `<p class="text-sm font-semibold text-slate-800">${inst.institution_name}${inst.course ? ` · <span class="text-slate-500 font-normal">${inst.course}</span>` : ''}</p>` : ''}
          ${inst.ava_login ? `
            <div class="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-blue-100">
              <div>
                <p class="text-xs text-slate-500">Login AVA</p>
                <p class="text-sm font-mono font-medium">${inst.ava_login}</p>
              </div>
              <button onclick="copyToClipboard('${inst.ava_login.replace(/'/g,"\\'")}','Login AVA')" title="Copiar login"
                class="text-slate-400 hover:text-primary transition-colors">
                <span class="material-symbols-outlined text-base">content_copy</span>
              </button>
            </div>` : ''}
          ${inst.ava_password ? `
            <div class="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-blue-100">
              <div class="flex-1 min-w-0">
                <p class="text-xs text-slate-500">Senha AVA</p>
                <p class="text-sm font-mono font-medium" id="pwd-display-${inst.id || 'main'}">${'•'.repeat(Math.min((inst.ava_password||'').length, 10))}</p>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button onclick="toggleViewPwd('${inst.id || 'main'}','${inst.ava_password.replace(/'/g,"\\'")}','${('•'.repeat(Math.min((inst.ava_password||'').length, 10)))}', this)"
                  title="Mostrar/ocultar senha" class="text-slate-400 hover:text-primary transition-colors">
                  <span class="material-symbols-outlined text-base">visibility</span>
                </button>
                <button onclick="copyToClipboard('${inst.ava_password.replace(/'/g,"\\'")}','Senha AVA')" title="Copiar senha"
                  class="text-slate-400 hover:text-primary transition-colors">
                  <span class="material-symbols-outlined text-base">content_copy</span>
                </button>
              </div>
            </div>` : ''}
          ${inst.professor_regente ? `
            <div class="flex items-center gap-3 bg-white rounded-lg px-3 py-2 border border-blue-100">
              <span class="material-symbols-outlined text-base text-indigo-400">person</span>
              <div>
                <p class="text-xs text-slate-500">Professor Regente</p>
                <p class="text-sm font-medium">${inst.professor_regente}</p>
              </div>
            </div>` : ''}
          ${inst.professor_mediador ? `
            <div class="flex items-center gap-3 bg-white rounded-lg px-3 py-2 border border-blue-100">
              <span class="material-symbols-outlined text-base text-violet-400">supervisor_account</span>
              <div>
                <p class="text-xs text-slate-500">Professor Mediador</p>
                <p class="text-sm font-medium">${inst.professor_mediador}</p>
              </div>
            </div>` : ''}
        </div>`;
    }

    // Card da faculdade principal do aluno
    const mainInstCard = institutionCardHTML('Faculdade Principal', {
      id: 'main',
      institution_name: s.institution,
      course: s.course,
      ava_login: s.ava_login,
      ava_password: s.ava_password,
      professor_regente: s.professor_regente,
      professor_mediador: s.professor_mediador,
    });

    const extraInstitutionsHTML = institutions.map((inst, i) =>
      institutionCardHTML(`Faculdade Adicional ${i + 1}`, inst)
    ).join('');

    document.getElementById('modal-body').innerHTML = `
      <div class="space-y-5">
        <!-- Cabeçalho -->
        <div class="flex items-center gap-4">
          ${avatarHTML(s.name, 'size-14', 'text-xl')}
          <div>
            <h4 class="font-bold text-lg">${s.name}</h4>
            <p class="text-sm text-slate-500">${s.email || ''} ${s.phone ? '· '+s.phone : ''}</p>
          </div>
        </div>

        ${s.notes ? `
        <div class="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <p class="text-xs text-amber-700 font-semibold uppercase tracking-wide mb-1">Observações</p>
          <p class="text-sm text-slate-700">${s.notes}</p>
        </div>` : ''}

        <!-- Faculdade principal -->
        ${mainInstCard}

        <!-- Faculdades adicionais -->
        ${extraInstitutionsHTML}

        <!-- Trabalhos -->
        <div>
          <h5 class="font-semibold text-sm mb-2">Trabalhos (${works.length})</h5>
          <div>${worksHTML}</div>
        </div>
      </div>`;

    // Expõe helpers para o modal
    window.copyToClipboard = copyToClipboard;
    window.toggleViewPwd = (key, realPwd, masked, btn) => {
      const el = document.getElementById(`pwd-display-${key}`);
      if (!el) return;
      const isHidden = el.textContent.startsWith('•');
      el.textContent = isHidden ? realPwd : masked;
      const icon = btn.querySelector('span');
      if (icon) icon.textContent = isHidden ? 'visibility_off' : 'visibility';
    };

  } catch(e) {
    document.getElementById('modal-body').innerHTML = `<p class="text-rose-500">${e.message}</p>`;
  }
}
