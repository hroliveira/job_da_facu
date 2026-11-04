// ============================================================
// finance.js — View de Finanças e Arquivos
// ============================================================
import { listAllPayments, createPayment, updatePaymentStatus, deletePayment,
         getTotalRevenue, getPendingTotal, getPaidWorksCount, getRevenueByMonth } from '../services/paymentService.js';
import { listAllFiles, uploadFile, getDownloadUrl, deleteFile } from '../services/fileService.js';
import { listWorks, getSecretaryFeeReport, updateFee10Paid, getMyWorks } from '../services/workService.js';
import { getSecretaryFeePercentage } from '../services/settingsService.js';

import { getLastNMonths, formatDate } from '../utils/dateHelpers.js';
import { getPaymentBadgeHTML, getFileIcon } from '../utils/statusHelpers.js';
import { formatMoney, loadingHTML, emptyHTML, inputClass, labelHTML, avatarHTML } from '../utils/uiHelpers.js';

export async function renderFinance(container) {
  const role = window.currentRole || 'admin';
  const isAcademico = role === 'academico';

  container.innerHTML = `
    <div class="p-8 space-y-8 max-w-7xl mx-auto">
      <div id="fin-stats">${loadingHTML('Carregando finanças...')}</div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div id="fin-chart" class="lg:col-span-2">${loadingHTML()}</div>
        <div id="fin-recent">${loadingHTML()}</div>
      </div>
      ${!isAcademico ? `<div id="fin-secretary-fee">${loadingHTML('Carregando taxa de secretaria...')}</div>` : '<div id="fin-secretary-fee"></div>'}
      <div id="fin-files">${loadingHTML('Carregando arquivos...')}</div>
    </div>`;

  window._viewSearch = () => {};

  try {
    const months = getLastNMonths(6);

    if (isAcademico) {
      // Acadêmico: filtrar apenas seus trabalhos e pagamentos
      const myWorks = await getMyWorks();
      const workIds = myWorks.map(w => w.id);
      const allPayments = workIds.length > 0
        ? await listAllPayments({ limit: 200 })
        : { data: [], count: 0 };

      // Filtrar pagamentos dos seus works
      const myPayments = (allPayments.data || []).filter(p => workIds.includes(p.work_id));
      const recentPayments = myPayments.slice(0, 5);
      const totalRev   = myPayments.filter(p => p.status === 'paid').reduce((s, p) => s + (p.amount || 0), 0);
      const pendingTot = myPayments.filter(p => p.status !== 'paid').reduce((s, p) => s + (p.amount || 0), 0);
      const paidCount  = myWorks.filter(w => w.status === 'delivered').length;

      // Receita por mês (baseado nos seus pagamentos)
      const chartData = months.map(m => {
        const rev = myPayments
          .filter(p => p.status === 'paid' && p.payment_date?.startsWith(`${m.year}-${String(m.month).padStart(2,'0')}`))
          .reduce((s, p) => s + (p.amount || 0), 0);
        return { ...m, revenue: rev };
      });

      renderStats(totalRev, pendingTot, paidCount, chartData);
      renderChart(chartData, months);
      renderRecentPayments(recentPayments);
      document.getElementById('fin-secretary-fee').innerHTML = '';
      renderFilesSection([], 0);
      return;
    }

    // Admin / Secretaria: dados completos
    const [totalRev, pendingTotal, paidCount, chartData, paymentsResult, filesResult, feeReport, currentFeePct] = await Promise.all([
      getTotalRevenue(), getPendingTotal(), getPaidWorksCount(),
      getRevenueByMonth(months),
      listAllPayments({ limit: 5 }),
      listAllFiles({ limit: 20 }),
      getSecretaryFeeReport(),
      getSecretaryFeePercentage(),
    ]);

    renderStats(totalRev, pendingTotal, paidCount, chartData);
    renderChart(chartData, months);
    renderRecentPayments(paymentsResult.data);
    renderSecretaryFeeSection(feeReport, currentFeePct);
    renderFilesSection(filesResult.data, filesResult.count);
  } catch(e) {
    container.innerHTML = `<div class="p-8 text-rose-500">Erro: ${e.message}</div>`;
  }
}

function renderStats(total, pending, paid, chartData) {
  const thisMonth = chartData[chartData.length - 1]?.revenue || 0;
  const cards = [
    { icon:'account_balance_wallet', bg:'bg-blue-50 text-blue-600',   label:'Receita Total',       value: formatMoney(total) },
    { icon:'pending_actions',        bg:'bg-amber-50 text-amber-500',  label:'Pagamentos Pendentes', value: formatMoney(pending) },
    { icon:'check_circle',           bg:'bg-emerald-50 text-emerald-500', label:'Trabalhos Pagos',   value: paid + ' trabalhos' },
    { icon:'trending_up',            bg:'bg-purple-50 text-purple-500', label:'Ganhos deste Mês',   value: formatMoney(thisMonth) },
  ];
  document.getElementById('fin-stats').innerHTML = `
    <div>
      <h3 class="text-xl font-bold mb-1">Desempenho Financeiro</h3>
      <p class="text-sm text-slate-500 mb-6">Visão geral das suas receitas.</p>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-6">
        ${cards.map(c => `
          <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <div class="flex justify-between items-start mb-4">
              <span class="p-2 ${c.bg} rounded-lg"><span class="material-symbols-outlined">${c.icon}</span></span>
            </div>
            <p class="text-slate-500 text-sm font-medium">${c.label}</p>
            <h4 class="text-2xl font-bold mt-1">${c.value}</h4>
          </div>`).join('')}
      </div>
    </div>`;
}

function renderChart(chartData, months) {
  const maxRev = Math.max(...chartData.map(d => d.revenue), 1);
  const bars = chartData.map(d => {
    const pct = Math.max(5, Math.round((d.revenue / maxRev) * 100));
    const isCurrent = d.month === new Date().getMonth() + 1 && d.year === new Date().getFullYear();
    return `
      <div class="flex-1 flex flex-col items-center gap-2">
        <div class="w-full rounded-t-lg relative overflow-hidden" style="height:${pct}%; min-height:10px; background:${isCurrent?'#3B82F6':'#e2e8f0'};">
          ${isCurrent?`<div class="absolute top-1 left-1/2 -translate-x-1/2 bg-white text-[9px] font-bold px-1 rounded shadow text-primary whitespace-nowrap">${formatMoney(d.revenue)}</div>`:''}
        </div>
        <span class="text-xs font-bold ${isCurrent?'text-slate-900':'text-slate-400'}">${d.label}</span>
      </div>`;
  }).join('');

  document.getElementById('fin-chart').innerHTML = `
    <div class="bg-white p-8 rounded-xl border border-slate-200 shadow-sm h-full">
      <div class="flex justify-between items-center mb-6">
        <div>
          <h3 class="text-lg font-bold">Crescimento de Receita</h3>
          <p class="text-sm text-slate-500">Comparativo mensal</p>
        </div>
      </div>
      <div class="relative h-52 flex items-end gap-3 px-2">${bars}</div>
    </div>`;
}

function renderRecentPayments(payments) {
  const items = payments.length === 0
    ? `<p class="text-slate-400 text-sm text-center py-8">Nenhum pagamento registrado.</p>`
    : payments.map(p => {
        const title = p.works?.title || 'Trabalho';
        const student = p.works?.students?.name || '';
        const isReceived = p.status === 'paid';
        return `
          <div class="flex items-center gap-4">
            <div class="size-10 rounded-full ${isReceived?'bg-emerald-50 text-emerald-600':'bg-blue-50 text-blue-600'} flex items-center justify-center">
              <span class="material-symbols-outlined text-xl">${isReceived?'add_card':'schedule'}</span>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-bold truncate">${title}</p>
              <p class="text-xs text-slate-500 truncate">${student}${p.payment_date?' · '+formatDate(p.payment_date):''}</p>
            </div>
            <span class="text-sm font-bold ${isReceived?'text-emerald-600':'text-slate-400'}">
              ${isReceived?'+':''}${formatMoney(p.amount)}
            </span>
          </div>`;
      }).join('');

  document.getElementById('fin-recent').innerHTML = `
    <div class="bg-white p-8 rounded-xl border border-slate-200 shadow-sm h-full">
      <div class="flex items-center justify-between mb-6">
        <h3 class="text-lg font-bold">Pagamentos Recentes</h3>
      </div>
      <div class="flex flex-col gap-5">${items}</div>
    </div>`;
}

function renderSecretaryFeeSection(feeData, defaultFeePct = 10) {
  const calcFee = (w) => {
    const pct = (w.fee_percentage !== undefined && w.fee_percentage !== null)
      ? Number(w.fee_percentage)
      : defaultFeePct;
    const amount = (Number(w.price) || 0) * (pct / 100);
    return { pct, amount };
  };

  const total   = feeData.reduce((s, w) => s + calcFee(w).amount, 0);
  const paid    = feeData.filter(w => w.fee_10_paid).reduce((s, w) => s + calcFee(w).amount, 0);
  const pending = total - paid;

  // estado de filtro local
  let activeFilter = 'all';

  const render = (filter) => {
    activeFilter = filter;
    const filtered = filter === 'all' ? feeData
      : filter === 'paid'    ? feeData.filter(w => w.fee_10_paid)
      : feeData.filter(w => !w.fee_10_paid);

    const rows = filtered.length === 0
      ? `<tr><td colspan="4" class="px-6 py-12 text-center text-slate-400">Nenhum registro encontrado.</td></tr>`
      : filtered.map(w => {
          const student   = w.students?.name || '—';
          const { pct: feePct, amount: feeVal } = calcFee(w);
          const isPaid    = !!w.fee_10_paid;
          const isExempt  = w.user_id && w.academic_id && w.user_id === w.academic_id;
          const badgeCls  = isPaid ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700';
          const badgeTxt  = isPaid ? (isExempt ? 'Isento' : 'Pago') : 'Pendente';
          const btnTxt    = isPaid ? (isExempt ? 'Desfazer' : 'Desfazer') : 'Marcar como Pago';
          const btnCls    = isPaid
            ? 'text-xs font-semibold text-slate-400 hover:text-amber-600 transition-colors'
            : 'text-xs font-semibold text-primary hover:text-blue-700 transition-colors';
          return `<tr class="hover:bg-slate-50/50 transition-colors">
            <td class="px-6 py-4">
              <div class="flex items-center gap-2">
                ${avatarHTML(student, 'size-7', 'text-[11px]')}
                <span class="text-sm text-slate-700">${student}</span>
              </div>
            </td>
            <td class="px-6 py-4 text-sm font-medium text-slate-900 max-w-[220px] truncate">${w.title}</td>
            <td class="px-6 py-4">
              <span class="text-sm font-bold text-slate-800">${formatMoney(feeVal)}</span>
              <span class="text-[10px] text-slate-400 ml-1">(${feePct}% de ${formatMoney(w.price)})</span>
            </td>
            <td class="px-6 py-4">
              <div class="flex items-center gap-3">
                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${badgeCls}">${badgeTxt}</span>
                <button onclick="toggleSecretaryFee('${w.id}', ${isPaid})" class="${btnCls}">${btnTxt}</button>
              </div>
            </td>
          </tr>`;
        }).join('');

    const filterBtn = (val, label) => {
      const active = activeFilter === val;
      return `<button onclick="secretaryFeeFilter('${val}')"
        class="px-3 py-1 text-xs font-bold rounded-full transition-colors ${active ? 'bg-primary text-white' : 'text-slate-500 hover:bg-slate-100'}">${label}</button>`;
    };

    document.getElementById('fin-secretary-fee').innerHTML = `
      <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-6 border-b border-slate-100 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 class="text-lg font-bold flex items-center gap-2">
              <span class="material-symbols-outlined text-xl text-indigo-500">account_balance</span>
              Taxa de Secretaria
            </h3>
            <p class="text-sm text-slate-500 mt-0.5">Controle dos repasses para a secretaria por trabalho.</p>
          </div>
          <div class="flex gap-4 flex-wrap">
            <div class="text-center">
              <p class="text-[10px] font-bold uppercase text-slate-400 mb-0.5">Total Reservado</p>
              <p class="text-lg font-bold text-slate-800">${formatMoney(total)}</p>
            </div>
            <div class="h-8 w-px bg-slate-200 self-center hidden sm:block"></div>
            <div class="text-center">
              <p class="text-[10px] font-bold uppercase text-emerald-500 mb-0.5">Pago</p>
              <p class="text-lg font-bold text-emerald-600">${formatMoney(paid)}</p>
            </div>
            <div class="h-8 w-px bg-slate-200 self-center hidden sm:block"></div>
            <div class="text-center">
              <p class="text-[10px] font-bold uppercase text-amber-500 mb-0.5">Pendente</p>
              <p class="text-lg font-bold text-amber-600">${formatMoney(pending)}</p>
            </div>
          </div>
        </div>
        <div class="px-6 py-3 bg-slate-50/50 border-b border-slate-100 flex items-center gap-2">
          ${filterBtn('all', 'Todos')}
          ${filterBtn('pending', 'Pendente')}
          ${filterBtn('paid', 'Pago')}
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead><tr class="bg-slate-50/50 text-slate-500 uppercase text-[10px] tracking-widest font-bold">
              <th class="px-6 py-4">Aluno</th>
              <th class="px-6 py-4">Trabalho</th>
              <th class="px-6 py-4">Taxa (%)</th>
              <th class="px-6 py-4">Status</th>
            </tr></thead>
            <tbody class="divide-y divide-slate-100" id="fee-table-body">${rows}</tbody>
          </table>
        </div>
        ${filtered.length === 0 && filter === 'all' && feeData.length === 0
          ? `<div class="p-8 text-center text-slate-400 text-sm">Nenhum trabalho com valor cadastrado ainda.</div>` : ''}
      </div>`;

    // Registrar handlers
    window.secretaryFeeFilter = (f) => render(f);

    window.toggleSecretaryFee = async (workId, currentPaid) => {
      try {
        await updateFee10Paid(workId, !currentPaid);
        // Atualizar dado local
        const idx = feeData.findIndex(w => w.id === workId);
        if (idx !== -1) feeData[idx].fee_10_paid = !currentPaid;
        const newPaid = !currentPaid;
        // Recalcular totais considerando o percentual de cada trabalho
        const newTotal   = feeData.reduce((s, w) => s + calcFee(w).amount, 0);
        const newPaidSum = feeData.filter(w => w.fee_10_paid).reduce((s, w) => s + calcFee(w).amount, 0);
        const newPending = newTotal - newPaidSum;
        showToast(newPaid ? 'Taxa marcada como paga!' : 'Taxa marcada como pendente.', 'success');
        render(activeFilter); // re-render com filtro atual
      } catch(e) { showToast(e.message, 'error'); }
    };
  };

  render('all');
}

function renderFilesSection(files, total) {

  const rows = files.length === 0
    ? `<tr><td colspan="5" class="px-6 py-12 text-center text-slate-400">Nenhum arquivo enviado ainda.</td></tr>`
    : files.map(f => {
        const { icon, color } = getFileIcon(f.file_name);
        const workTitle = f.works?.title || '—';
        const studentName = f.works?.students?.name || '—';
        return `<tr class="hover:bg-slate-50/50 transition-colors">
          <td class="px-6 py-4 text-sm font-medium">${workTitle}</td>
          <td class="px-6 py-4">
            <div class="flex items-center gap-2">
              ${avatarHTML(studentName, 'size-6', 'text-[10px]')}
              <span class="text-sm text-slate-600">${studentName}</span>
            </div>
          </td>
          <td class="px-6 py-4">
            <div class="flex items-center gap-2 text-slate-500">
              <span class="material-symbols-outlined ${color} text-lg">${icon}</span>
              <span class="text-sm">${f.file_name}</span>
            </div>
          </td>
          <td class="px-6 py-4 text-sm text-slate-500">${formatDate(f.uploaded_at?.slice(0,10))}</td>
          <td class="px-6 py-4 text-right">
            <div class="flex items-center justify-end gap-1">
              <button onclick="downloadFileAction('${f.file_path}','${f.file_name}')" title="Download" class="p-2 text-slate-400 hover:text-primary transition-colors">
                <span class="material-symbols-outlined">download</span>
              </button>
              <button onclick="deleteFileAction('${f.id}','${f.file_path}','${f.file_name.replace(/'/g,"\\'")}')" title="Excluir" class="p-2 text-slate-400 hover:text-rose-500 transition-colors">
                <span class="material-symbols-outlined">delete</span>
              </button>
            </div>
          </td>
        </tr>`;
      }).join('');

  document.getElementById('fin-files').innerHTML = `
    <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div class="p-6 border-b border-slate-100 flex justify-between items-center">
        <div>
          <h3 class="text-lg font-bold">Arquivos Recentes</h3>
          <p class="text-sm text-slate-500">Documentos dos trabalhos acadêmicos.</p>
        </div>
        <div class="flex items-center gap-2">
          <label class="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-semibold rounded-lg cursor-pointer hover:bg-blue-600 transition-colors">
            <span class="material-symbols-outlined text-base">upload</span>Enviar Arquivo
            <input type="file" id="file-upload-input" class="hidden" onchange="handleFileUpload(event)" accept="*/*"/>
          </label>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead><tr class="bg-slate-50/50 text-slate-500 uppercase text-[10px] tracking-widest font-bold">
            <th class="px-6 py-4">Trabalho</th><th class="px-6 py-4">Aluno</th>
            <th class="px-6 py-4">Arquivo</th><th class="px-6 py-4">Data</th><th class="px-6 py-4 text-right">Ações</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100">${rows}</tbody>
        </table>
      </div>
      ${total > 20 ? `<div class="p-4 bg-slate-50 flex justify-center"><p class="text-sm text-slate-500">Mostrando 20 de ${total} arquivos</p></div>` : ''}
    </div>`;

  window.downloadFileAction = async (path, name) => {
    try {
      const url = await getDownloadUrl(path, 120);
      const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    } catch(e) { showToast('Erro no download: ' + e.message, 'error'); }
  };

  window.deleteFileAction = async (id, path, name) => {
    openModal('Excluir Arquivo',
      `<div class="text-center py-4">
        <span class="material-symbols-outlined text-5xl text-rose-400">delete</span>
        <p class="font-semibold mt-3">Excluir "${name}"?</p>
      </div>`,
      `<button onclick="closeModal()" class="border border-slate-200 text-slate-600 font-semibold text-sm px-5 py-2 rounded-xl hover:bg-slate-50">Cancelar</button>
       <button onclick="confirmDeleteFile('${id}','${path}')" class="bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm px-5 py-2 rounded-xl">Excluir</button>`
    );
    window.confirmDeleteFile = async (fid, fpath) => {
      try { await deleteFile(fid, fpath); closeModal(); showToast('Arquivo excluído.', 'success'); renderFinance(document.getElementById('view-container')); }
      catch(e) { showToast(e.message, 'error'); }
    };
  };

  window.handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    // need to select a work first
    let works = [];
    try { const r = await listWorks({ limit: 100 }); works = r.data; } catch(e) {}
    const opts = works.map(w => `<option value="${w.id}">${w.title}</option>`).join('');
    openModal('Associar Arquivo ao Trabalho',
      `<div class="space-y-4">
        <p class="text-sm text-slate-500">Arquivo: <strong>${file.name}</strong></p>
        ${labelHTML('Trabalho', true)}
        <select id="upload-work-id" class="${inputClass()}"><option value="">— Selecionar —</option>${opts}</select>
        <div id="upload-error" class="hidden text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-lg"></div>
      </div>`,
      `<button onclick="closeModal()" class="border border-slate-200 text-slate-600 font-semibold text-sm px-5 py-2 rounded-xl hover:bg-slate-50">Cancelar</button>
       <button id="upload-btn" onclick="doUpload()" class="bg-primary hover:bg-blue-600 text-white font-semibold text-sm px-5 py-2 rounded-xl">Enviar</button>`
    );
    window.doUpload = async () => {
      const workId = document.getElementById('upload-work-id').value;
      const errEl  = document.getElementById('upload-error');
      if (!workId) { errEl.textContent = 'Selecione um trabalho.'; errEl.classList.remove('hidden'); return; }
      const btn = document.getElementById('upload-btn');
      btn.disabled = true; btn.textContent = 'Enviando...';
      try {
        await uploadFile(workId, file);
        closeModal(); showToast('Arquivo enviado com sucesso!', 'success');
        renderFinance(document.getElementById('view-container'));
      } catch(err) {
        errEl.textContent = err.message; errEl.classList.remove('hidden');
        btn.disabled = false; btn.textContent = 'Enviar';
      }
    };
  };
}

