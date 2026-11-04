// ============================================================
// meus-trabalhos.js — View "Meus Trabalhos" (Aluno/Acadêmico)
// Somente leitura para Alunos. Acadêmico vê seus trabalhos com ação de status.
// ============================================================
import { getMyWorks } from '../services/workService.js';
import { getStatusBadgeHTML } from '../utils/statusHelpers.js';
import { formatDate, getDeadlineLabel, getDeadlineColor } from '../utils/dateHelpers.js';
import { formatMoney, loadingHTML, emptyHTML, avatarHTML } from '../utils/uiHelpers.js';
import { getSecretaryFeePercentage } from '../services/settingsService.js';

const role     = () => window.currentRole   || 'aluno';
const isAluno  = () => role() === 'aluno';

export async function renderMeusTrabalhos(container) {
  container.innerHTML = `
    <div class="p-8 space-y-6 max-w-5xl mx-auto">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 class="text-3xl font-black tracking-tight">
            ${isAluno() ? 'Meus Trabalhos' : 'Meus Trabalhos Vinculados'}
          </h2>
          <p class="text-slate-500 mt-1">
            ${isAluno()
              ? 'Acompanhe o andamento dos seus trabalhos acadêmicos.'
              : 'Trabalhos vinculados a você como acadêmico responsável.'}
          </p>
        </div>
        <div class="flex items-center gap-2">
          <select id="mt-status-filter" onchange="filterMeusTrabalhos()"
            class="text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white text-slate-700 focus:ring-2 focus:ring-primary/20 outline-none">
            <option value="">Todos os status</option>
            <option value="pending">Pendente</option>
            <option value="in_progress">Em andamento</option>
            <option value="review">Em revisão</option>
            <option value="delivered">Entregue</option>
            <option value="cancelled">Cancelado</option>
          </select>
        </div>
      </div>
      <div id="mt-wrapper">${loadingHTML('Carregando seus trabalhos...')}</div>
    </div>`;

  window._viewSearch = (q) => { loadMeusTrabalhos(q); };
  window.filterMeusTrabalhos = () => loadMeusTrabalhos();
  try {
    window._mtFeePct = await getSecretaryFeePercentage();
  } catch (_) {
    window._mtFeePct = 10;
  }
  await loadMeusTrabalhos();
}

async function loadMeusTrabalhos(search = '') {
  const wrapper = document.getElementById('mt-wrapper');
  if (!wrapper) return;

  const status = document.getElementById('mt-status-filter')?.value || '';

  try {
    const works = await getMyWorks({ search, status });
    renderCards(works, wrapper);
  } catch(e) {
    wrapper.innerHTML = `<p class="text-rose-500 p-4">Erro: ${e.message}</p>`;
  }
}

function renderCards(works, wrapper) {
  if (works.length === 0) {
    wrapper.innerHTML = emptyHTML(
      isAluno() ? 'Nenhum trabalho vinculado' : 'Nenhum trabalho vinculado a você',
      isAluno() ? 'Seus trabalhos aparecerão aqui quando forem cadastrados.' : 'Você ainda não tem trabalhos atribuídos.',
      'assignment_ind'
    );
    return;
  }

  const deadlineColorMap = {
    rose:   'text-rose-600 bg-rose-50',
    amber:  'text-amber-600 bg-amber-50',
    emerald:'text-emerald-600 bg-emerald-50',
    slate:  'text-slate-500 bg-slate-50',
  };

  const cards = works.map(w => {
    const student  = w.students?.name || '—';
    const academic = w.profiles?.full_name || '—';
    const payments = w.payments || [];
    const totalPaid = payments.filter(p => p.status === 'paid').reduce((s, p) => s + (p.amount || 0), 0);
    const dColor   = getDeadlineColor(w.delivery_date);
    const dlCls    = deadlineColorMap[dColor] || deadlineColorMap.slate;

    // Informações financeiras (acadêmico vê valor e comissão, aluno vê apenas valor)
    const pct = (w.fee_percentage !== undefined && w.fee_percentage !== null) ? Number(w.fee_percentage) : (window._mtFeePct || 10);
    const feeAmount = (Number(w.price) || 0) * (pct / 100);

    const financeRow = isAluno()
      ? (w.price > 0 ? `
          <div class="flex items-center justify-between text-sm">
            <span class="text-slate-500">Valor do trabalho</span>
            <span class="font-bold text-slate-800">${formatMoney(w.price)}</span>
          </div>` : '')
      : (w.price > 0 ? `
          <div class="flex items-center justify-between text-sm">
            <span class="text-slate-500">Valor total</span>
            <span class="font-bold text-slate-800">${formatMoney(w.price)}</span>
          </div>
          <div class="flex items-center justify-between text-sm">
            <span class="text-slate-500">Comissão secretaria (${pct}%)</span>
            <span class="font-semibold text-indigo-600">${formatMoney(feeAmount)}</span>
          </div>` : '');

    const studentRow = !isAluno() ? `
      <div class="flex items-center gap-2 mb-3">
        ${avatarHTML(student, 'size-6', 'text-[10px]')}
        <span class="text-xs text-slate-600 font-medium">${student}</span>
      </div>` : '';

    const academicRow = isAluno() ? `
      <div class="flex items-center justify-between text-sm">
        <span class="text-slate-500">Acadêmico responsável</span>
        <span class="font-medium text-slate-700">${academic}</span>
      </div>` : '';

    return `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-primary/20 transition-all p-5">
        <!-- Header -->
        <div class="flex items-start justify-between gap-3 mb-4">
          <div class="flex-1">
            ${studentRow}
            <h3 class="text-base font-bold text-slate-900 leading-snug">${w.title}</h3>
            ${w.subject ? `<p class="text-xs text-slate-500 mt-0.5">${w.subject}</p>` : ''}
          </div>
          ${getStatusBadgeHTML(w.status)}
        </div>

        <!-- Detalhes -->
        <div class="space-y-2.5 border-t border-slate-50 pt-4">
          <div class="flex items-center justify-between text-sm">
            <span class="text-slate-500">Tipo</span>
            <span class="font-medium text-slate-700">${w.type || '—'}</span>
          </div>
          ${academicRow}
          <div class="flex items-center justify-between text-sm">
            <span class="text-slate-500">Prazo</span>
            ${w.delivery_date
              ? `<span class="text-xs font-bold px-2 py-0.5 rounded-full ${dlCls}">${getDeadlineLabel(w.delivery_date)} · ${formatDate(w.delivery_date)}</span>`
              : `<span class="text-slate-400 text-xs">Sem prazo definido</span>`}
          </div>
          ${financeRow}
          ${w.observations ? `
          <div class="text-sm">
            <span class="text-slate-500 block mb-1">Observações</span>
            <p class="text-slate-700 bg-slate-50 rounded-lg p-2.5 text-xs leading-relaxed">${w.observations}</p>
          </div>` : ''}
        </div>

        <!-- Rodapé: acadêmico pode atualizar status -->
        ${!isAluno() ? `
        <div class="border-t border-slate-100 mt-4 pt-3 flex items-center gap-2">
          <span class="text-xs text-slate-500 font-medium">Atualizar status:</span>
          <select onchange="updateAcademicoStatus('${w.id}', this.value)"
            class="flex-1 text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 focus:ring-2 focus:ring-primary/20 outline-none">
            <option value="pending"     ${w.status==='pending'?'selected':''}>Pendente</option>
            <option value="in_progress" ${w.status==='in_progress'?'selected':''}>Em andamento</option>
            <option value="review"      ${w.status==='review'?'selected':''}>Em revisão</option>
            <option value="delivered"   ${w.status==='delivered'?'selected':''}>Entregue</option>
            <option value="cancelled"   ${w.status==='cancelled'?'selected':''}>Cancelado</option>
          </select>
        </div>` : ''}
      </div>`;
  });

  wrapper.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">${cards.join('')}</div>`;

  // Handler para acadêmico atualizar status
  if (!isAluno()) {
    window.updateAcademicoStatus = async (workId, newStatus) => {
      try {
        const { updateWork } = await import('../services/workService.js');
        await updateWork(workId, { status: newStatus });
        showToast('Status atualizado!', 'success');
        await loadMeusTrabalhos();
      } catch(e) { showToast(e.message, 'error'); }
    };
  }
}
