// ============================================================
// works.js — View Kanban de Trabalhos
// ============================================================
import { listWorksForKanban, createWork, updateWork, updateWorkStatus, deleteWork, updateFee10Paid, getAcademics, archiveWork, restoreWork, listArchivedWorks } from '../services/workService.js';
import { listStudentsAll } from '../services/studentService.js';
import { createPayment, listPayments, updatePayment, deletePayment } from '../services/paymentService.js';
import { listFiles, uploadFile, deleteFile, getDownloadUrl } from '../services/fileService.js';
import { getKanbanColumns, getStatusBadgeHTML } from '../utils/statusHelpers.js';
import { formatDate, getDeadlineLabel, getDeadlineColor } from '../utils/dateHelpers.js';
import { formatMoney, loadingHTML, emptyHTML, inputClass, labelHTML, avatarHTML } from '../utils/uiHelpers.js';
import { getSecretaryFeePercentage } from '../services/settingsService.js';

let currentSearch = '';

export async function renderWorks(container) {
  const role = window.currentRole || 'admin';
  const isAcademico = role === 'academico';
  const canCreate = ['admin', 'secretaria', 'academico'].includes(role);

  try {
    window._cachedFeePercentage = await getSecretaryFeePercentage();
  } catch (_) {
    window._cachedFeePercentage = 10;
  }

  container.innerHTML = `
    <div class="flex flex-col h-full">
      <div class="px-8 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
        <div class="flex items-center gap-3">
          <h2 class="text-lg font-bold">Quadro Kanban</h2>
          <div class="h-4 w-px bg-slate-200"></div>
          <span class="text-sm text-slate-500">${isAcademico ? 'Meus Trabalhos (Visão Acadêmico)' : 'Gerenciamento de Trabalhos'}</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="relative">
            <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg">search</span>
            <input id="works-search" type="text" placeholder="Buscar por título, tipo ou aluno..." value="${currentSearch}"
              class="pl-10 pr-4 py-1.5 bg-slate-100 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary w-72 outline-none"/>
          </div>
          <button onclick="openArchivedView()" class="border border-slate-200 text-slate-600 px-4 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-2 hover:bg-slate-50 transition-all">
            <span class="material-symbols-outlined text-lg">inventory_2</span>Arquivados
          </button>
          ${canCreate ? `<button onclick="openWorkModal()" class="bg-primary text-white px-4 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all">
            <span class="material-symbols-outlined text-lg">add</span>Novo Trabalho
          </button>` : `<span class="text-xs font-semibold text-slate-400 bg-slate-100 px-3 py-1.5 rounded-xl">Modo visualização</span>`}
        </div>
      </div>
      <div id="kanban-board" class="flex-1 overflow-x-auto p-8">
        ${loadingHTML('Carregando trabalhos...')}
      </div>
    </div>`;

  window._viewSearch = (q) => {
    currentSearch = q;
    document.getElementById('works-search').value = q;
    loadKanban();
  };
  window.openWorkModal   = (id) => canCreate || (isAcademico && id) ? openWorkForm(id) : showToast('Sem permissão para criar trabalhos.', 'error');
  window.deleteWorkAction = ['admin', 'secretaria'].includes(role) ? confirmDeleteWork : () => showToast('Sem permissão para excluir.', 'error');
  window.changeStatus     = changeWorkStatus;
  window._worksRole       = role;
  window.loadKanban       = loadKanban;

  document.getElementById('works-search').addEventListener('input', (e) => {
    clearTimeout(window._wSearch);
    window._wSearch = setTimeout(() => { currentSearch = e.target.value; loadKanban(); }, 400);
  });

  await loadKanban();
}

async function loadKanban() {
  const board = document.getElementById('kanban-board');
  if (!board) return;
  const role = window._worksRole || window.currentRole || 'admin';
  try {
    let grouped;
    if (role === 'academico') {
      // Acadêmico vê apenas seus trabalhos no Kanban
      const { getMyWorks } = await import('../services/workService.js');
      const works = await getMyWorks({ search: currentSearch });
      grouped = {};
      works.forEach(w => { if (!grouped[w.status]) grouped[w.status] = []; grouped[w.status].push(w); });
    } else {
      grouped = await listWorksForKanban(currentSearch);
    }
    renderKanban(grouped, board);
  } catch(e) {
    board.innerHTML = `<p class="text-rose-500 p-4">Erro: ${e.message}</p>`;
  }
}

function renderKanban(grouped, board) {
  const cols = getKanbanColumns();
  const total = Object.values(grouped).flat().length;

  if (total === 0 && !currentSearch) {
    board.innerHTML = emptyHTML('Nenhum trabalho criado', 'Clique em "Novo Trabalho" para começar.', 'menu_book');
    return;
  }

  board.innerHTML = `<div class="flex gap-5 h-full min-w-max items-start">${cols.map(col => {
    const works = grouped[col.status] || [];
    const cards = works.map(w => renderCard(w)).join('');
    return `
      <div class="w-76 flex flex-col gap-3 min-w-[300px]">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="size-2 rounded-full ${col.dotColor}"></span>
            <h3 class="font-bold text-sm text-slate-700">${col.label}</h3>
            <span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${col.badgeClass}">${works.length}</span>
          </div>
        </div>
        <div class="flex flex-col gap-3 overflow-y-auto kanban-col h-full min-h-[150px] p-1 rounded-xl transition-colors" 
             data-status="${col.status}"
             ondragover="allowDrop(event)" 
             ondragleave="dragLeave(event)"
             ondrop="drop(event, '${col.status}')">
          ${cards || `<div class="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center text-slate-400 text-xs pointer-events-none">Nenhum item</div>`}
        </div>
      </div>`;
  }).join('')}</div>`;

  window.allowDrop = (ev) => {
    ev.preventDefault();
    const col = ev.target.closest('.kanban-col');
    if (col) col.classList.add('bg-slate-50', 'ring-2', 'ring-primary/20');
  };

  window.dragLeave = (ev) => {
    const col = ev.target.closest('.kanban-col');
    if (col) col.classList.remove('bg-slate-50', 'ring-2', 'ring-primary/20');
  };

  window.drop = (ev, newStatus) => {
    ev.preventDefault();
    const col = ev.target.closest('.kanban-col');
    if (col) col.classList.remove('bg-slate-50', 'ring-2', 'ring-primary/20');
    
    const workId = ev.dataTransfer.getData("text/plain");
    const draggedCard = document.getElementById(`card-${workId}`);
    
    if (draggedCard) {
       const oldStatus = draggedCard.getAttribute('data-status');
       if (oldStatus !== newStatus) {
         changeWorkStatus(workId, newStatus);
       }
    }
  };
  
  window.dragStart = (ev, id, status) => {
    ev.dataTransfer.setData("text/plain", id);
    ev.dataTransfer.effectAllowed = "move";
    ev.target.classList.add('opacity-50');
  };

  window.dragEnd = (ev) => {
    ev.target.classList.remove('opacity-50');
  };
}

function renderCard(w) {
  const student = w.students?.name || 'Sem aluno';
  const subjColors = ['bg-blue-50 text-blue-600','bg-purple-50 text-purple-600','bg-green-50 text-green-600',
    'bg-orange-50 text-orange-600','bg-pink-50 text-pink-600'];
  const color = subjColors[(w.subject||'').charCodeAt(0) % subjColors.length];
  const dColor = getDeadlineColor(w.delivery_date);
  const deadlineMap = { rose:'text-rose-500', amber:'text-amber-600', emerald:'text-slate-400', slate:'text-slate-400' };
  const totalPaid = (w.payments || []).filter(p => p.status === 'paid').reduce((sum, p) => sum + Number(p.amount), 0);
  const remaining = Math.max(0, (w.price || 0) - totalPaid);
  const isFullyPaid = w.price > 0 && totalPaid >= w.price;
  const isPartiallyPaid = totalPaid > 0 && totalPaid < w.price;

  return `
    <div id="card-${w.id}" data-status="${w.status}"
         draggable="true" 
         ondragstart="dragStart(event, '${w.id}', '${w.status}')" 
         ondragend="dragEnd(event)"
         class="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:shadow-md hover:border-primary/30 transition-all group cursor-grab active:cursor-grabbing">
      <div class="flex justify-between items-start mb-3">
        <span class="text-[10px] px-2 py-1 rounded font-bold uppercase tracking-tight ${color}">${w.subject || 'Geral'}</span>
        <span class="text-primary font-bold text-xs">${formatMoney(w.price)}</span>
      </div>
      <h4 class="text-sm font-bold text-slate-900 mb-1 group-hover:text-primary transition-colors line-clamp-1">${w.title}</h4>
      <p class="text-xs text-slate-500 mb-3">Aluno: ${student}</p>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-1.5 ${deadlineMap[dColor]||deadlineMap.slate}">
          <span class="material-symbols-outlined text-sm">${w.delivery_date ? 'calendar_today' : 'event_busy'}</span>
          <span class="text-[10px] font-medium">${w.delivery_date ? getDeadlineLabel(w.delivery_date) : '—'}</span>
         </div>
         <div class="flex items-center gap-1">
          <button onclick="viewWorkDetail('${w.id}')" class="p-1.5 text-slate-400 hover:text-sky-500 rounded-lg hover:bg-sky-50 transition-colors" title="Visualizar">
            <span class="material-symbols-outlined text-base">visibility</span>
          </button>
          ${w.status === 'delivered' ? `<button onclick="doArchiveWork('${w.id}','${w.title.replace(/'/g,"\\'")}')" class="p-1.5 text-slate-400 hover:text-amber-500 rounded-lg hover:bg-amber-50 transition-colors" title="Arquivar trabalho entregue"><span class="material-symbols-outlined text-base">inventory_2</span></button>` : ''}
          ${w.price > 0 ? `
          <button onclick="openPaymentModalFromCard('${w.id}')" class="p-1.5 text-slate-400 hover:text-emerald-500 rounded-lg hover:bg-emerald-50 transition-colors" title="Gerenciar Pagamentos">
            <span class="material-symbols-outlined text-base">payments</span>
          </button>` : ''}
          <button onclick="openFileModalFromCard('${w.id}', '${w.title.replace(/'/g,"\\'")}')" class="p-1.5 text-slate-400 hover:text-violet-500 rounded-lg hover:bg-violet-50 transition-colors" title="Gerenciar Arquivos">
            <span class="material-symbols-outlined text-base">folder_open</span>
          </button>
          <button onclick="openWorkModal('${w.id}')" class="p-1.5 text-slate-400 hover:text-primary rounded-lg hover:bg-primary/5 transition-colors" title="Editar">
            <span class="material-symbols-outlined text-base">edit</span>
          </button>
          <div class="relative" id="dd-${w.id}">
            <button onclick="toggleStatusMenu('${w.id}')" class="p-1.5 text-slate-400 hover:text-primary rounded-lg hover:bg-primary/5 transition-colors">
              <span class="material-symbols-outlined text-base">swap_horiz</span>
            </button>
            <div id="menu-${w.id}" class="hidden absolute right-0 bottom-8 bg-white rounded-xl shadow-xl border border-slate-200 p-1 z-50 min-w-[140px]">
              ${getKanbanColumns().filter(c => c.status !== w.status).map(c =>
                `<button onclick="changeStatus('${w.id}','${c.status}')" class="w-full text-left px-3 py-2 text-xs font-medium hover:bg-slate-50 rounded-lg flex items-center gap-2">
                  <span class="size-2 rounded-full ${c.dotColor}"></span>${c.label}
                </button>`
              ).join('')}
              <div class="border-t border-slate-100 mt-1 pt-1">
                <button onclick="deleteWorkAction('${w.id}','${w.title.replace(/'/g,"\\'")}')" class="w-full text-left px-3 py-2 text-xs font-medium text-rose-500 hover:bg-rose-50 rounded-lg flex items-center gap-2">
                  <span class="material-symbols-outlined text-sm">delete</span>Excluir
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="mt-3 border-t border-slate-50/50 pt-2 flex flex-col gap-1">
        ${isFullyPaid ? '<div class="text-[10px] font-bold text-emerald-600 flex items-center gap-1"><span class="material-symbols-outlined text-sm">check_circle</span>Totalmente Pago</div>' : ''}
        ${isPartiallyPaid ? `<div class="text-[10px] font-bold text-amber-500 flex items-center gap-1"><span class="material-symbols-outlined text-sm">error</span>Pago: ${formatMoney(totalPaid)} / Falta: ${formatMoney(remaining)}</div>` : ''}
        ${!isFullyPaid && w.price > 0 && totalPaid === 0 ? `<div class="text-[10px] font-bold text-rose-500 flex items-center gap-1"><span class="material-symbols-outlined text-sm">warning</span>Pendente de Pagamento</div>` : ''}
        ${w.price > 0 ? (() => {
          const feePct = (w.fee_percentage !== undefined && w.fee_percentage !== null) ? Number(w.fee_percentage) : (window._cachedFeePercentage || 10);
          const feeAmount = (Number(w.price) || 0) * (feePct / 100);
          return `<div class="text-[10px] font-bold flex items-center gap-1 ${w.fee_10_paid ? 'text-emerald-600' : 'text-amber-500'}">
            <span class="material-symbols-outlined text-sm">account_balance</span>
            Secretaria (${feePct}%): ${formatMoney(feeAmount)} — ${w.fee_10_paid ? (w.user_id && w.academic_id && w.user_id === w.academic_id ? 'Isento ✓' : 'Pago ✓') : 'Pendente'}
          </div>`;
        })() : ''}
      </div>
    </div>`;
}

window.toggleStatusMenu = function(id) {
  const menu = document.getElementById(`menu-${id}`);
  document.querySelectorAll('[id^="menu-"]').forEach(m => { if (m.id !== `menu-${id}`) m.classList.add('hidden'); });
  menu.classList.toggle('hidden');
  // close on outside click
  setTimeout(() => {
    const handler = (e) => { if (!e.target.closest(`#dd-${id}`)) { menu.classList.add('hidden'); document.removeEventListener('click', handler); } };
    document.addEventListener('click', handler);
  }, 0);
};

async function changeWorkStatus(id, status) {
  try {
    await updateWorkStatus(id, status);
    showToast('Status atualizado!', 'success');
    loadKanban();
  } catch(e) {
    showToast(e.message, 'error');
  }
}

window.openPaymentModalFromCard = async (workId) => {
  try {
    const { getWork } = await import('../services/workService.js');
    const w = await getWork(workId);
    
    const workPrice = w.price || 0;
    const feePaid = w.fee_10_paid === true || w.fee_10_paid === 'true';
    const feePct = (w.fee_percentage !== undefined && w.fee_percentage !== null) ? Number(w.fee_percentage) : (window._cachedFeePercentage || 10);
    const feeAmount = workPrice * (feePct / 100);
    const isExempt = w.user_id && w.academic_id && w.user_id === w.academic_id;

    const loadPayments = async () => {
      try {
        const payments = await listPayments(workId);
        const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
        const remaining = Math.max(0, workPrice - totalPaid);

        // ─── Seção da taxa de secretaria ───────────────────────────────
        const feeStatusClass  = feePaid ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200';
        const feeIconColor    = feePaid ? 'text-emerald-600' : 'text-amber-500';
        const feeTextClass    = feePaid ? 'text-emerald-700' : 'text-amber-700';
        
        let feeLabel = 'Pendente';
        if (feePaid) {
          feeLabel = isExempt ? 'Isento ✓' : 'Pago ✓';
        }
        
        const feeBtnLabel     = feePaid ? 'Marcar como Pendente' : (isExempt ? 'Marcar como Isento' : 'Marcar como Pago');
        const feeBtnClass     = feePaid
          ? 'text-xs font-bold text-slate-500 hover:text-amber-600 underline'
          : 'text-xs font-bold text-primary hover:text-blue-700 underline';

      const paymentsList = payments.length > 0 ? payments.map(p => `
        <div class="flex items-center justify-between p-3 bg-slate-50 border border-slate-100 rounded-xl mb-2">
          <div class="flex-1">
            <div class="flex items-center gap-2 mb-0.5">
              <span class="text-xs font-bold text-slate-700">${formatMoney(p.amount)}</span>
              <span class="text-[10px] uppercase font-bold text-slate-400 bg-slate-200 px-1.5 py-0.5 rounded">${p.payment_method}</span>
            </div>
            <div class="text-[10px] text-slate-500">${formatDate(p.payment_date)}</div>
          </div>
          <div class="flex items-center gap-1">
            <button onclick="editSinglePayment('${p.id}', ${p.amount}, '${p.payment_method}', '${p.payment_date}')" class="p-1.5 text-slate-400 hover:text-primary rounded-lg hover:bg-primary/5 transition-all">
              <span class="material-symbols-outlined text-base">edit</span>
            </button>
            <button onclick="deleteSinglePayment('${p.id}')" class="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 transition-all">
              <span class="material-symbols-outlined text-base">delete</span>
            </button>
          </div>
        </div>
      `).join('') : '<p class="text-center text-slate-400 text-xs py-4 italic">Nenhum pagamento registrado.</p>';

      const body = `
        <div class="space-y-6">
          <div class="grid grid-cols-2 gap-3">
            <div class="p-3 bg-blue-50 border border-blue-100 rounded-xl">
              <p class="text-[10px] text-blue-600 font-bold uppercase mb-1">Total do Trabalho</p>
              <p class="text-lg font-bold text-blue-800">${formatMoney(workPrice)}</p>
            </div>
            <div class="p-3 bg-emerald-50 border border-emerald-100 rounded-xl">
              <p class="text-[10px] text-emerald-600 font-bold uppercase mb-1">Total Pago</p>
              <p class="text-lg font-bold text-emerald-800">${formatMoney(totalPaid)}</p>
            </div>
          </div>

          <!-- Taxa de Secretaria -->
          <div class="p-4 border rounded-xl ${feeStatusClass} flex items-center justify-between">
            <div class="flex items-center gap-3">
              <span class="material-symbols-outlined ${feeIconColor}">account_balance</span>
              <div>
                <p class="text-xs font-bold text-slate-700">Taxa de Secretaria (${feePct}%)</p>
                <p class="text-lg font-bold ${feeTextClass}">${formatMoney(feeAmount)}</p>
                <p class="text-[10px] text-slate-500 mt-0.5">Status: <strong>${feeLabel}</strong></p>
              </div>
            </div>
            <button id="fee-toggle-btn" onclick="toggleFee10('${workId}', ${feePaid})" class="${feeBtnClass}">
              ${feeBtnLabel}
            </button>
          </div>

          <div>
            <div class="flex items-center justify-between mb-3">
              <h4 class="text-sm font-bold text-slate-800">Histórico de Pagamentos</h4>
              ${remaining > 0 ? `<button onclick="showNewPaymentForm('${workId}', ${remaining})" class="text-xs font-bold text-primary hover:underline flex items-center gap-1">
                <span class="material-symbols-outlined text-sm">add</span>Adicionar
              </button>` : ''}
            </div>
            <div id="payments-history-list" class="max-h-60 overflow-y-auto pr-1">
              ${paymentsList}
            </div>
          </div>

          <div id="payment-form-area" class="hidden pt-4 border-t border-slate-100">
            <!-- Form for new or edit will appear here -->
          </div>
        </div>`;

      const footer = `<button onclick="closeModal()" class="w-full bg-slate-100 text-slate-600 font-bold text-sm px-5 py-2.5 rounded-xl hover:bg-slate-200 transition-all">Fechar</button>`;

      openModal('Gerenciar Pagamentos', body, footer);
    } catch(e) {
      showToast(e.message, 'error');
    }
  };

  await loadPayments();

  // Toggle taxa de secretaria
  window.toggleFee10 = async (wId, currentPaid) => {
    const btn = document.getElementById('fee-toggle-btn');
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    try {
      await updateFee10Paid(wId, !currentPaid);
      showToast(!currentPaid ? 'Taxa de secretaria marcada como paga!' : 'Taxa de secretaria marcada como pendente.', 'success');
      // Reabrir modal com estado atualizado
      openPaymentModalFromCard(wId);
      loadKanban();
    } catch(e) { showToast(e.message, 'error'); if (btn) { btn.disabled = false; } }
  };

  // Helper local functions for the modal
  window.showNewPaymentForm = (wId, rem) => {
    const area = document.getElementById('payment-form-area');
    area.innerHTML = `
      <h5 class="text-xs font-bold text-slate-700 mb-3">Novo Pagamento</h5>
      <div class="grid grid-cols-2 gap-3 mb-3">
        <div>${labelHTML('Valor (R$)', true)}<input id="p-amount" type="number" step="0.01" max="${rem}" class="${inputClass()}" value="${rem.toFixed(2)}"/></div>
        <div>${labelHTML('Método')}<select id="p-method" class="${inputClass()}">
          <option value="pix">PIX</option><option value="transferencia">Transf.</option>
          <option value="dinheiro">Dinheiro</option><option value="cartao">Cartão</option>
        </select></div>
        <div class="col-span-2">${labelHTML('Data')}<input id="p-date" type="date" class="${inputClass()}" value="${new Date().toISOString().slice(0, 10)}"/></div>
      </div>
      <div class="flex gap-2">
        <button onclick="document.getElementById('payment-form-area').classList.add('hidden')" class="flex-1 bg-slate-100 text-slate-600 text-[10px] font-bold py-2 rounded-lg">Cancelar</button>
        <button id="btn-save-p" onclick="doSaveNewPayment('${wId}')" class="flex-1 bg-primary text-white text-[10px] font-bold py-2 rounded-lg shadow-md shadow-primary/20">Registrar</button>
      </div>
    `;
    area.classList.remove('hidden');
    area.scrollIntoView({ behavior: 'smooth' });
  };

  window.editSinglePayment = (pId, amount, method, date) => {
    const area = document.getElementById('payment-form-area');
    area.innerHTML = `
      <h5 class="text-xs font-bold text-slate-700 mb-3">Editar Pagamento</h5>
      <div class="grid grid-cols-2 gap-3 mb-3">
        <div>${labelHTML('Valor (R$)', true)}<input id="p-amount" type="number" step="0.01" class="${inputClass()}" value="${amount}"/></div>
        <div>${labelHTML('Método')}<select id="p-method" class="${inputClass()}">
          <option value="pix" ${method==='pix'?'selected':''}>PIX</option>
          <option value="transferencia" ${method==='transferencia'?'selected':''}>Transf.</option>
          <option value="dinheiro" ${method==='dinheiro'?'selected':''}>Dinheiro</option>
          <option value="cartao" ${method==='cartao'?'selected':''}>Cartão</option>
        </select></div>
        <div class="col-span-2">${labelHTML('Data')}<input id="p-date" type="date" class="${inputClass()}" value="${date ? date.slice(0,10) : ''}"/></div>
      </div>
      <div class="flex gap-2">
        <button onclick="document.getElementById('payment-form-area').classList.add('hidden')" class="flex-1 bg-slate-100 text-slate-600 text-[10px] font-bold py-2 rounded-lg">Cancelar</button>
        <button id="btn-save-p" onclick="doUpdatePayment('${pId}')" class="flex-1 bg-primary text-white text-[10px] font-bold py-2 rounded-lg shadow-md shadow-primary/20">Salvar Alterações</button>
      </div>
    `;
    area.classList.remove('hidden');
    area.scrollIntoView({ behavior: 'smooth' });
  };

  window.doSaveNewPayment = async (wId) => {
    const amount = parseFloat(document.getElementById('p-amount').value);
    if (!amount || amount <= 0) return showToast('Valor inválido', 'error');
    const btn = document.getElementById('btn-save-p'); btn.disabled = true; btn.textContent = '...';
    try {
      await createPayment({
        work_id: wId, amount,
        payment_method: document.getElementById('p-method').value,
        status: 'paid',
        payment_date: document.getElementById('p-date').value || new Date().toISOString().slice(0, 10),
      });
      showToast('Pagamento registrado!', 'success');
      loadPayments(); // Reload modal
      loadKanban();   // Reload board
    } catch(e) { showToast(e.message, 'error'); btn.disabled = false; btn.textContent = 'Registrar'; }
  };

  window.doUpdatePayment = async (pId) => {
    const amount = parseFloat(document.getElementById('p-amount').value);
    if (!amount || amount <= 0) return showToast('Valor inválido', 'error');
    const btn = document.getElementById('btn-save-p'); btn.disabled = true; btn.textContent = '...';
    try {
      await updatePayment(pId, {
        amount,
        payment_method: document.getElementById('p-method').value,
        payment_date: document.getElementById('p-date').value
      });
      showToast('Pagamento atualizado!', 'success');
      loadPayments();
      loadKanban();
    } catch(e) { showToast(e.message, 'error'); btn.disabled = false; btn.textContent = 'Salvar Alterações'; }
  };

  window.deleteSinglePayment = async (pId) => {
    if (!confirm('Excluir este pagamento? (Não pode ser desfeito)')) return;
    try {
      await deletePayment(pId);
      showToast('Pagamento removido.', 'success');
      loadPayments();
      loadKanban();
    } catch(e) { showToast(e.message, 'error'); }
  };
  } catch(globalErr) {
    showToast(globalErr.message, 'error');
  }
};

// ============================================================
// Modal de Gerenciamento de Arquivos — aberto a partir do Kanban
// ============================================================
window.openFileModalFromCard = async (workId, workTitle) => {
  const fileIconMap = (name) => {
    const ext = (name.split('.').pop() || '').toLowerCase();
    if (['pdf'].includes(ext))                    return { icon: 'picture_as_pdf', color: 'text-rose-500' };
    if (['doc','docx'].includes(ext))             return { icon: 'description',    color: 'text-blue-500' };
    if (['xls','xlsx','csv'].includes(ext))       return { icon: 'table_chart',    color: 'text-emerald-500' };
    if (['ppt','pptx'].includes(ext))             return { icon: 'slideshow',      color: 'text-orange-500' };
    if (['jpg','jpeg','png','gif','webp'].includes(ext)) return { icon: 'image',  color: 'text-purple-500' };
    if (['zip','rar','7z'].includes(ext))         return { icon: 'folder_zip',     color: 'text-amber-500' };
    return { icon: 'insert_drive_file', color: 'text-slate-400' };
  };

  const renderFileModal = async () => {
    let files = [];
    try { files = await listFiles(workId); } catch(e) {}

    const fileRows = files.length === 0
      ? `<p class="text-center text-slate-400 text-xs py-6 italic">Nenhum arquivo enviado para este trabalho.</p>`
      : files.map(f => {
          const { icon, color } = fileIconMap(f.file_name);
          const safeName = f.file_name.replace(/'/g, "\\'");
          return `
            <div class="flex items-center gap-3 p-3 bg-slate-50 border border-slate-100 rounded-xl mb-2 group hover:border-violet-200 hover:bg-violet-50/30 transition-all">
              <span class="material-symbols-outlined ${color} text-xl shrink-0">${icon}</span>
              <div class="flex-1 min-w-0">
                <p class="text-xs font-semibold text-slate-800 truncate">${f.file_name}</p>
                <p class="text-[10px] text-slate-400">${formatDate(f.uploaded_at?.slice(0,10))}</p>
              </div>
              <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onclick="downloadKanbanFile('${f.file_path}','${safeName}')" title="Download"
                  class="p-1.5 text-slate-400 hover:text-primary rounded-lg hover:bg-primary/5 transition-colors">
                  <span class="material-symbols-outlined text-base">download</span>
                </button>
                <button onclick="deleteKanbanFile('${f.id}','${f.file_path}','${safeName}')" title="Excluir"
                  class="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 transition-colors">
                  <span class="material-symbols-outlined text-base">delete</span>
                </button>
              </div>
            </div>`;
        }).join('');

    const body = `
      <div class="space-y-5">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-xs font-bold text-slate-500 uppercase tracking-widest">Trabalho</p>
            <p class="text-sm font-bold text-slate-800">${workTitle}</p>
          </div>
          <span class="text-xs font-semibold text-slate-400">${files.length} arquivo${files.length !== 1 ? 's' : ''}</span>
        </div>

        <div id="file-list-area" class="max-h-64 overflow-y-auto pr-1">
          ${fileRows}
        </div>

        <!-- Área de upload -->
        <div class="border-t border-slate-100 pt-4">
          <p class="text-xs font-bold text-slate-600 mb-2">Enviar novo arquivo</p>
          <label class="flex items-center justify-center gap-2 w-full py-4 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:border-violet-400 hover:bg-violet-50/40 transition-all text-slate-400 hover:text-violet-600">
            <span class="material-symbols-outlined">upload_file</span>
            <span class="text-sm font-semibold" id="upload-label-text">Clique para escolher um arquivo</span>
            <input type="file" id="kanban-file-input" class="hidden" onchange="onKanbanFileSelected(event)" accept="*/*"/>
          </label>
          <div id="kanban-upload-preview" class="hidden mt-3 flex items-center gap-3 p-3 bg-violet-50 border border-violet-200 rounded-xl">
            <span class="material-symbols-outlined text-violet-500 shrink-0">attach_file</span>
            <span id="kanban-selected-filename" class="text-xs font-semibold text-violet-700 flex-1 truncate"></span>
            <button id="kanban-upload-btn" onclick="doKanbanUpload('${workId}')"
              class="px-4 py-1.5 bg-violet-600 text-white text-xs font-bold rounded-lg hover:bg-violet-700 transition-colors shrink-0">
              Enviar
            </button>
          </div>
          <div id="kanban-upload-error" class="hidden mt-2 text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-lg"></div>
        </div>
      </div>`;

    const footer = `<button onclick="closeModal()" class="w-full bg-slate-100 text-slate-600 font-bold text-sm px-5 py-2.5 rounded-xl hover:bg-slate-200 transition-all">Fechar</button>`;
    openModal(`<span class="flex items-center gap-2"><span class="material-symbols-outlined text-violet-500">folder_open</span>Arquivos do Trabalho</span>`, body, footer);
  };

  await renderFileModal();

  // ── Handlers do modal ────────────────────────────────────

  window.onKanbanFileSelected = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const preview = document.getElementById('kanban-upload-preview');
    const nameEl  = document.getElementById('kanban-selected-filename');
    if (preview && nameEl) {
      nameEl.textContent = file.name;
      preview.classList.remove('hidden');
    }
    document.getElementById('kanban-upload-error')?.classList.add('hidden');
  };

  window.doKanbanUpload = async (wId) => {
    const input = document.getElementById('kanban-file-input');
    const file  = input?.files[0];
    if (!file) return;
    const btn    = document.getElementById('kanban-upload-btn');
    const errEl  = document.getElementById('kanban-upload-error');
    btn.disabled = true; btn.textContent = 'Enviando...';
    try {
      await uploadFile(wId, file);
      showToast('Arquivo enviado com sucesso!', 'success');
      await renderFileModal(); // reabrir modal atualizado
    } catch(e) {
      if (errEl) { errEl.textContent = e.message; errEl.classList.remove('hidden'); }
      btn.disabled = false; btn.textContent = 'Enviar';
    }
  };

  window.downloadKanbanFile = async (path, name) => {
    try {
      const url = await getDownloadUrl(path, 120);
      const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    } catch(e) { showToast('Erro no download: ' + e.message, 'error'); }
  };

  window.deleteKanbanFile = async (fileId, filePath, fileName) => {
    if (!confirm(`Excluir "${fileName}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await deleteFile(fileId, filePath);
      showToast('Arquivo excluído.', 'success');
      await renderFileModal();
    } catch(e) { showToast(e.message, 'error'); }
  };
};

async function openWorkForm(id = null) {

  const isEdit = !!id;
  const role = window._worksRole || window.currentRole || 'admin';
  const canEditAll = ['admin', 'secretaria'].includes(role);
  const isAcademico = role === 'academico';

  let students = [], academics = [];
  try { students = await listStudentsAll(); } catch(e) {}
  if (canEditAll) { try { academics = await getAcademics(); } catch(e) {} }

  const studentOptions = students.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
  const academicOptions = academics.map(a => `<option value="${a.id}">${a.full_name} (${a.role})</option>`).join('');
  const types = [
    { value: 'resumo', label: 'Resumo expandido' },
    { value: 'socializacao', label: 'Socialização' },
    { value: 'slides', label: 'Slides' },
    { value: 'av1', label: 'AV1' },
    { value: 'av2', label: 'AV2' },
    { value: 'av3', label: 'AV3' },
    { value: 'tcc', label: 'TCC' },
    {value: 'extensao', label: 'Projeto de Extensão'},
    {value: 'correcao', label: 'Correção de Trabalho'},
    {value: 'formatacao', label: 'Correção/Formatação de Trabalho'},
    {value: 'outros', label: 'Outros'}
  ];
  const typeOptions = types.map(t => `<option value="${t.value}">${t.label}</option>`).join('');

  // Acadêmico pode editar agora
  const isReadOnlyEdit = false;

  const body = `
    <div class="space-y-4">
      <div>
        ${labelHTML('Título', true)}
        <input id="wf-title" type="text" class="${inputClass()}" placeholder="Ex: Monografia sobre IA" ${isReadOnlyEdit ? 'disabled' : ''} required/>
      </div>
      <div class="grid grid-cols-2 gap-4">
        <div>
          ${labelHTML('Aluno')}
          <select id="wf-student" class="${inputClass()}" ${isReadOnlyEdit ? 'disabled' : ''}>
            <option value="">— Selecionar —</option>${studentOptions}
          </select>
        </div>
        <div>
          ${labelHTML('Tipo')}
          <select id="wf-type" class="${inputClass()}" ${isReadOnlyEdit ? 'disabled' : ''}>${typeOptions}</select>
        </div>
        <div>
          ${labelHTML('Matéria/Disciplina')}
          <input id="wf-subject" type="text" class="${inputClass()}" placeholder="Ex: Economia" ${isReadOnlyEdit ? 'disabled' : ''}/>
        </div>
        <div>
          ${labelHTML('Data de Entrega')}
          <input id="wf-date" type="date" class="${inputClass()}" ${isReadOnlyEdit ? 'disabled' : ''}/>
        </div>
        <div>
          ${labelHTML('Valor (R$)')}
          <input id="wf-price" type="number" min="0" step="0.01" class="${inputClass()}" placeholder="0.00" ${isReadOnlyEdit ? 'disabled' : ''}/>
        </div>
        <div>
          ${labelHTML('Status')}
          <select id="wf-status" class="${inputClass()}">
            <option value="pending">Pendente</option>
            <option value="in_progress">Em Progresso</option>
            <option value="review">Em Revisão</option>
            <option value="delivered">Entregue</option>
            <option value="cancelled">Cancelado</option>
          </select>
        </div>
        ${canEditAll && academics.length > 0 ? `
        <div class="col-span-2">
          ${labelHTML('Acadêmico Responsável')}
          <select id="wf-academic" class="${inputClass()}">
            <option value="">— Nenhum —</option>${academicOptions}
          </select>
        </div>` : '<input type="hidden" id="wf-academic" value=""/>'}
      </div>
      <div>
        ${labelHTML('Descrição')}
        <textarea id="wf-desc" rows="2" class="${inputClass()}" placeholder="Detalhes do trabalho..." ${isReadOnlyEdit ? 'disabled' : ''}></textarea>
      </div>
      <div>
        ${labelHTML('Observações')}
        <textarea id="wf-obs" rows="2" class="${inputClass()}" placeholder="Observações sobre o andamento..."></textarea>
      </div>
      ${id ? `
      <div class="pt-2 border-t border-slate-100">
        <button onclick="openPaymentModalFromCard('${id}')" class="w-full flex items-center justify-center gap-2 py-2.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl hover:bg-emerald-100 transition-all">
          <span class="material-symbols-outlined text-base">payments</span>
          Gerenciar Pagamentos / Histórico
        </button>
      </div>` : ''}
      <div id="wf-error" class="hidden text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-lg"></div>
    </div>`;

  const footer = `
    <button onclick="closeModal()" class="border border-slate-200 text-slate-600 font-semibold text-sm px-5 py-2 rounded-xl hover:bg-slate-50">Cancelar</button>
    <button id="wf-save" onclick="saveWork('${id||''}')" class="bg-primary hover:bg-blue-600 text-white font-semibold text-sm px-5 py-2 rounded-xl shadow-lg shadow-primary/20">
      ${isEdit ? 'Salvar' : 'Criar Trabalho'}
    </button>`;

  openModal(isEdit ? 'Editar Trabalho' : 'Novo Trabalho', body, footer);

  if (isEdit) {
    const { getWork } = await import('../services/workService.js');
    getWork(id).then(w => {
      if (!w) return;
      document.getElementById('wf-title').value   = w.title    || '';
      const stEl = document.getElementById('wf-student'); if (stEl) stEl.value = w.student_id || '';
      document.getElementById('wf-type').value    = w.type     || 'resumo';
      document.getElementById('wf-subject').value = w.subject  || '';
      document.getElementById('wf-date').value    = w.delivery_date ? w.delivery_date.slice(0,10) : '';
      const prEl = document.getElementById('wf-price'); if (prEl) prEl.value = w.price || '';
      document.getElementById('wf-status').value  = w.status   || 'pending';
      const descEl = document.getElementById('wf-desc'); if (descEl) descEl.value = w.description || '';
      const obsEl  = document.getElementById('wf-obs');  if (obsEl)  obsEl.value  = w.observations || '';
      const acEl   = document.getElementById('wf-academic'); if (acEl) acEl.value = w.academic_id || '';
    }).catch(() => {});
  }

  window.saveWork = async (wid) => {
    const errEl = document.getElementById('wf-error');
    errEl.classList.add('hidden');
    const title = document.getElementById('wf-title').value.trim();
    if (!canEditAll && !isAcademico) return;
    if (!title && !isAcademico) { errEl.textContent = 'Título é obrigatório.'; errEl.classList.remove('hidden'); return; }
    const data = {
      title: document.getElementById('wf-title').value.trim(),
      student_id: document.getElementById('wf-student')?.value || null,
      type:     document.getElementById('wf-type').value,
      subject:  document.getElementById('wf-subject').value?.trim(),
      delivery_date: document.getElementById('wf-date').value || null,
      price:    parseFloat(document.getElementById('wf-price')?.value) || 0,
      status:   document.getElementById('wf-status').value,
      description:  document.getElementById('wf-desc')?.value?.trim(),
      observations: document.getElementById('wf-obs')?.value?.trim(),
      academic_id:  document.getElementById('wf-academic')?.value || null,
    };
    const btn = document.getElementById('wf-save');
    btn.disabled = true; btn.textContent = 'Salvando...';
    try {
      if (wid) await updateWork(wid, data);
      else await createWork(data);
      closeModal();
      showToast(wid ? 'Trabalho atualizado!' : 'Trabalho criado!', 'success');
      loadKanban();
    } catch(e) {
      errEl.textContent = e.message; errEl.classList.remove('hidden');
      btn.disabled = false; btn.textContent = wid ? 'Salvar' : 'Criar Trabalho';
    }
  };
}

async function confirmDeleteWork(id, title) {
  openModal('Excluir Trabalho', `
    <div class="text-center py-4">
      <span class="material-symbols-outlined text-5xl text-rose-400">delete</span>
      <p class="font-semibold text-slate-800 mt-3">Excluir "${title}"?</p>
      <p class="text-sm text-slate-500 mt-1">Pagamentos e arquivos vinculados também serão excluídos.</p>
    </div>`,
    `<button onclick="closeModal()" class="border border-slate-200 text-slate-600 font-semibold text-sm px-5 py-2 rounded-xl hover:bg-slate-50">Cancelar</button>
     <button onclick="doDeleteWork('${id}')" class="bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm px-5 py-2 rounded-xl">Excluir</button>`
  );
  window.doDeleteWork = async (wid) => {
    try { await deleteWork(wid); closeModal(); showToast('Trabalho excluído.', 'success'); loadKanban(); }
    catch(e) { showToast(e.message, 'error'); }
  };
}

// ============================================================
// Modal de Visualização do Trabalho
// ============================================================
window.viewWorkDetail = async function(id) {
  openModal('Detalhes do Trabalho', '<div class="flex justify-center py-8"><div class="w-6 h-6 border-2 border-primary border-t-transparent rounded-full spin"></div></div>');
  try {
    const { getWork } = await import('../services/workService.js');
    const w = await getWork(id);
    const student = w.students;
    const payments = w.payments || [];
    const totalPaid = payments.reduce((s, p) => s + Number(p.amount), 0);
    const remaining = Math.max(0, (w.price || 0) - totalPaid);

    const typeLabels = { resumo: 'Resumo expandido', socializacao: 'Socialização', slides: 'Slides', av1: 'AV1', av2: 'AV2', av3: 'AV3', tcc: 'TCC', extensao: 'Projeto de Extensão', correcao: 'Correção de Trabalho', formatacao: 'Correção/Formatação de Trabalho' };
    const statusLabels = { pending: 'Pendente', in_progress: 'Em Progresso', review: 'Em Revisão', delivered: 'Entregue', cancelled: 'Cancelado' };
    const statusColors = { pending: 'bg-slate-100 text-slate-700', in_progress: 'bg-blue-100 text-blue-700', review: 'bg-amber-100 text-amber-700', delivered: 'bg-emerald-100 text-emerald-700', cancelled: 'bg-rose-100 text-rose-700' };

    document.getElementById('modal-body').innerHTML = `
      <div class="space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1">
            <p class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">${typeLabels[w.type] || w.type || '—'}</p>
            <h3 class="text-lg font-bold text-slate-900">${w.title}</h3>
            ${w.subject ? `<p class="text-sm text-slate-500 mt-0.5">Disciplina: ${w.subject}</p>` : ''}
          </div>
          <span class="shrink-0 px-3 py-1 rounded-full text-xs font-bold ${statusColors[w.status] || 'bg-slate-100 text-slate-700'}">${statusLabels[w.status] || w.status}</span>
        </div>

        <div class="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4 text-sm">
          <div>
            <p class="text-xs text-slate-400 mb-0.5">Aluno</p>
            <p class="font-semibold">${student?.name || '—'}</p>
            ${student?.institution ? `<p class="text-xs text-slate-400">${student.institution}</p>` : ''}
          </div>
          <div>
            <p class="text-xs text-slate-400 mb-0.5">Entrega</p>
            <p class="font-semibold">${w.delivery_date ? formatDate(w.delivery_date) : '—'}</p>
          </div>
          <div>
            <p class="text-xs text-slate-400 mb-0.5">Valor</p>
            <p class="font-semibold text-primary">${formatMoney(w.price)}</p>
          </div>
          <div>
            <p class="text-xs text-slate-400 mb-0.5">Pago / Restante</p>
            <p class="font-semibold ${remaining > 0 ? 'text-rose-500' : 'text-emerald-500'}">${formatMoney(totalPaid)} / ${formatMoney(remaining)}</p>
          </div>
        </div>

        ${w.description ? `<div><p class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Descrição</p><p class="text-sm text-slate-700 bg-slate-50 rounded-xl p-3">${w.description}</p></div>` : ''}
        ${w.observations ? `<div><p class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Observações</p><p class="text-sm text-slate-700 bg-amber-50 border border-amber-100 rounded-xl p-3">${w.observations}</p></div>` : ''}

        ${w.price > 0 ? (() => {
          const feePct = (w.fee_percentage !== undefined && w.fee_percentage !== null) ? Number(w.fee_percentage) : (window._cachedFeePercentage || 10);
          const feeVal = (Number(w.price) || 0) * (feePct / 100);
          return `<div>
            <p class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Taxa Secretaria (${feePct}%)</p>
            <div class="flex items-center gap-2 px-3 py-2 rounded-xl ${w.fee_10_paid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">
              <span class="material-symbols-outlined text-base">account_balance</span>
              <span class="text-sm font-semibold">${formatMoney(feeVal)} — ${w.fee_10_paid ? 'Pago ✓' : 'Pendente'}</span>
            </div>
          </div>`;
        })() : ''}
      </div>`;
  } catch(e) {
    document.getElementById('modal-body').innerHTML = `<p class="text-rose-500">${e.message}</p>`;
  }
};

// ============================================================
// Arquivar trabalho entregue
// ============================================================
window.doArchiveWork = function(id, title) {
  openModal('Arquivar Trabalho',
    `<div class="text-center py-4">
      <span class="material-symbols-outlined text-5xl text-amber-400">inventory_2</span>
      <p class="font-semibold text-slate-800 mt-3">Arquivar "${title}"?</p>
      <p class="text-sm text-slate-500 mt-1">O trabalho sairá do Kanban e ficará no histórico de arquivados. Você poderá restaurá-lo quando quiser.</p>
    </div>`,
    `<button onclick="closeModal()" class="border border-slate-200 text-slate-600 font-semibold text-sm px-5 py-2 rounded-xl hover:bg-slate-50">Cancelar</button>
     <button onclick="confirmArchiveWork('${id}')" class="bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm px-5 py-2 rounded-xl">Arquivar</button>`
  );
  window.confirmArchiveWork = async (wid) => {
    try {
      await archiveWork(wid);
      closeModal();
      showToast('Trabalho arquivado com sucesso!', 'success');
      loadKanban();
    } catch(e) { showToast(e.message, 'error'); }
  };
};

// ============================================================
// Tela de Trabalhos Arquivados
// ============================================================
window.openArchivedView = async function() {
  const board = document.getElementById('kanban-board');
  if (!board) return;

  let archSearch = '';

  // Desabilita a busca do Kanban enquanto a tela de arquivados está ativa
  const wsEl = document.getElementById('works-search');
  if (wsEl) wsEl.disabled = true;

  // Cria o layout UMA VEZ — arch-search fica permanente no DOM
  board.innerHTML = `
    <div class="max-w-5xl mx-auto" id="archived-view-wrapper">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h3 class="text-xl font-bold text-slate-900">Trabalhos Arquivados</h3>
          <p class="text-sm text-slate-400 mt-0.5" id="arch-count">Carregando...</p>
        </div>
        <button id="btn-voltar-kanban"
          class="flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary px-4 py-2 rounded-lg border border-slate-200 hover:border-primary/30 hover:bg-primary/5 transition-all">
          <span class="material-symbols-outlined text-base">arrow_back</span>Voltar ao Kanban
        </button>
      </div>

      <div class="relative mb-6">
        <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg">search</span>
        <input id="arch-search" type="text" placeholder="Buscar por título, tipo ou aluno..."
          class="w-full pl-10 pr-4 py-2.5 bg-slate-100 border-none rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none"/>
      </div>

      <div id="arch-cards" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div class="col-span-3 flex justify-center py-12">
          <div class="w-6 h-6 border-2 border-primary border-t-transparent rounded-full spin"></div>
        </div>
      </div>
    </div>`;

  // Botão voltar reabilita o campo de busca do Kanban
  document.getElementById('btn-voltar-kanban').addEventListener('click', () => {
    if (wsEl) { wsEl.disabled = false; wsEl.value = ''; }
    loadKanban();
  });

  // Busca com debounce — arch-search NÃO é removido do DOM, então o listener sobrevive
  document.getElementById('arch-search').addEventListener('input', (e) => {
    clearTimeout(window._archSearch);
    window._archSearch = setTimeout(() => {
      archSearch = e.target.value;
      loadArchivedCards();
    }, 400);
  });

  // Função que só atualiza a seção de cards (não remove arch-search)
  async function loadArchivedCards() {
    const cardsEl  = document.getElementById('arch-cards');
    const countEl  = document.getElementById('arch-count');
    if (!cardsEl) return;

    cardsEl.innerHTML = `<div class="col-span-3 flex justify-center py-12">
      <div class="w-6 h-6 border-2 border-primary border-t-transparent rounded-full spin"></div></div>`;

    try {
      const works = await listArchivedWorks({ search: archSearch });
      const typeLabels = { resumo: 'Resumo', socializacao: 'Socialização', slides: 'Slides', av1: 'AV1', av2: 'AV2', av3: 'AV3' };

      if (countEl) countEl.textContent = `${works.length} trabalho${works.length !== 1 ? 's' : ''} arquivado${works.length !== 1 ? 's' : ''}`;

      cardsEl.innerHTML = works.length === 0
        ? `<div class="col-span-3 text-center py-16 text-slate-400">
             <span class="material-symbols-outlined text-5xl mb-2 block">inventory_2</span>
             <p class="font-semibold">${archSearch ? 'Nenhum resultado encontrado.' : 'Nenhum trabalho arquivado.'}</p>
           </div>`
        : works.map(w => {
            const totalPaid = (w.payments || []).filter(p => p.status === 'paid').reduce((s, p) => s + Number(p.amount), 0);
            const safeTitle = (w.title || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
            return `
              <div class="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition-all">
                <div class="flex justify-between items-start mb-2">
                  <span class="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-slate-100 text-slate-600">${typeLabels[w.type] || w.type || 'Geral'}</span>
                  <span class="text-primary font-bold text-xs">${formatMoney(w.price)}</span>
                </div>
                <h4 class="text-sm font-bold text-slate-900 mb-1 line-clamp-2">${w.title}</h4>
                <p class="text-xs text-slate-500 mb-1">Aluno: ${w.students?.name || '—'}</p>
                <p class="text-xs text-slate-400 mb-3">Entrega: ${w.delivery_date ? formatDate(w.delivery_date) : '—'} · Pago: ${formatMoney(totalPaid)}</p>
                <div class="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button onclick="openRestoreModal('${w.id}','${safeTitle}')"
                    class="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors">
                    <span class="material-symbols-outlined text-sm">restore</span>Restaurar
                  </button>
                </div>
              </div>`;
          }).join('');
    } catch(e) {
      if (cardsEl) cardsEl.innerHTML = `<p class="col-span-3 text-rose-500 p-4">Erro: ${e.message}</p>`;
    }
  }

  await loadArchivedCards();

  window.openRestoreModal = function(wid, wtitle) {
    const statusOptions = [
      { value: 'pending',     label: 'Pendente' },
      { value: 'in_progress', label: 'Em Progresso' },
      { value: 'review',      label: 'Em Revisão' },
      { value: 'delivered',   label: 'Entregue' },
    ].map(s => `<option value="${s.value}">${s.label}</option>`).join('');

    openModal('Restaurar Trabalho',
      `<div class="space-y-4 py-2">
        <div class="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          <span class="material-symbols-outlined text-emerald-600">restore</span>
          <p class="text-sm font-semibold text-emerald-800">${wtitle}</p>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1.5">Restaurar com status:</label>
          <select id="restore-status" class="${inputClass()}">${statusOptions}</select>
        </div>
        <p class="text-xs text-slate-400">O trabalho voltará a aparecer no Kanban com o status escolhido.</p>
      </div>`,
      `<button onclick="closeModal()" class="border border-slate-200 text-slate-600 font-semibold text-sm px-5 py-2 rounded-xl hover:bg-slate-50">Cancelar</button>
       <button onclick="doRestoreWork('${wid}')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm px-5 py-2 rounded-xl shadow-lg shadow-emerald-600/20">Restaurar</button>`
    );
    window.doRestoreWork = async (id) => {
      const status = document.getElementById('restore-status')?.value || 'pending';
      try {
        await restoreWork(id, status);
        closeModal();
        showToast('Trabalho restaurado com sucesso!', 'success');
        await loadArchivedCards();
      } catch(e) { showToast(e.message, 'error'); }
    };
  };
};
