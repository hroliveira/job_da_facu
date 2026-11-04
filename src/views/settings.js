// ============================================================
// settings.js — View de Configurações do Sistema
// Página exclusiva para parâmetros globais da plataforma e taxas operacionais.
// ============================================================
import { getSettings, updateSettings } from '../services/settingsService.js';
import { formatMoney } from '../utils/uiHelpers.js';

export async function renderSettings(container) {
  const role = window.currentRole || 'admin';
  const isAuthorized = ['admin', 'secretaria'].includes(role);

  container.innerHTML = `
    <div class="p-8 space-y-8 max-w-4xl mx-auto">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 class="text-3xl font-black tracking-tight text-slate-900">Configurações</h2>
          <p class="text-slate-500 mt-1">Gerencie os parâmetros globais da plataforma e taxas operacionais.</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${isAuthorized ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">
            <span class="material-symbols-outlined text-sm">${isAuthorized ? 'admin_panel_settings' : 'visibility'}</span>
            ${isAuthorized ? 'Modo Administrador' : 'Modo Visualização'}
          </span>
        </div>
      </div>

      <div id="settings-loader" class="flex items-center justify-center py-16">
        <div class="w-8 h-8 border-2 border-primary border-t-transparent rounded-full spin"></div>
      </div>

      <div id="settings-main" class="hidden space-y-8 animate-fade-in">
        <!-- Card: Taxa de Secretaria -->
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
          <div class="flex items-start gap-4 mb-6">
            <div class="size-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-2xl">account_balance</span>
            </div>
            <div class="flex-1">
              <h3 class="text-xl font-bold text-slate-900">Comissão da Secretaria</h3>
              <p class="text-sm text-slate-500 mt-0.5">
                Defina a porcentagem retida como taxa da secretaria sobre o valor total de cada trabalho acadêmico.
              </p>
            </div>
          </div>

          <form id="settings-fee-form" onsubmit="handleSaveSettings(event)" class="space-y-6">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div>
                <label for="st-secretary-fee" class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Porcentagem da Secretaria (%)
                </label>
                <div class="relative max-w-xs">
                  <input
                    id="st-secretary-fee"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    class="w-full pl-4 pr-12 py-3 rounded-xl border border-slate-200 text-lg font-bold text-slate-900 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all disabled:bg-slate-50 disabled:text-slate-400"
                    placeholder="10"
                    ${!isAuthorized ? 'disabled' : ''}
                    required
                  />
                  <div class="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400 pointer-events-none">
                    %
                  </div>
                </div>
                <p class="text-xs text-slate-400 mt-2">Valor padrão do sistema: <strong>10%</strong>.</p>
              </div>

              <!-- Simulador em Tempo Real -->
              <div class="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col gap-2">
                <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <span class="material-symbols-outlined text-base text-primary">calculate</span>
                  Simulação de Cálculo
                </div>
                <div class="text-xs text-slate-600">
                  Para um trabalho fictício no valor de <strong class="text-slate-900">R$ 500,00</strong>:
                </div>
                <div class="flex items-center justify-between pt-2 border-t border-slate-200/60 text-sm">
                  <span class="text-slate-500">Taxa calculada:</span>
                  <span id="st-sim-result" class="font-bold text-indigo-600 text-base">R$ 50,00 (10%)</span>
                </div>
              </div>
            </div>

            <!-- Informação sobre preservação de histórico -->
            <div class="p-4 rounded-xl bg-blue-50/70 border border-blue-100 flex items-start gap-3">
              <span class="material-symbols-outlined text-primary text-xl shrink-0 mt-0.5">info</span>
              <div class="text-xs text-slate-600 space-y-1">
                <p class="font-bold text-slate-800">Preservação do Histórico Financeiro</p>
                <p>
                  Ao atualizar esta taxa, o novo percentual será aplicado automaticamente a todos os <strong>novos trabalhos</strong> cadastrados a partir deste momento.
                </p>
                <p class="text-slate-500">
                  Os trabalhos anteriores e repasses históricos já concluídos permanecem inalterados, preservando os registros originais.
                </p>
              </div>
            </div>

            <div id="st-msg" class="hidden text-xs px-4 py-3 rounded-xl font-semibold"></div>

            ${isAuthorized ? `
            <div class="flex items-center justify-end pt-4 border-t border-slate-100">
              <button
                id="btn-save-settings"
                type="submit"
                class="bg-primary hover:bg-blue-600 text-white font-bold text-sm px-6 py-2.5 rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center gap-2 cursor-pointer"
              >
                <span class="material-symbols-outlined text-lg">save</span>
                Salvar Configurações
              </button>
            </div>` : `
            <div class="text-xs text-amber-600 font-medium bg-amber-50 p-3 rounded-xl border border-amber-200">
              Apenas usuários com perfil Administrador ou Secretaria podem alterar as configurações operacionais.
            </div>`}
          </form>
        </div>

        <!-- Card: Informações da Plataforma -->
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
          <div class="flex items-start gap-4 mb-6">
            <div class="size-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-2xl">tune</span>
            </div>
            <div>
              <h3 class="text-xl font-bold text-slate-900">Sobre a Plataforma</h3>
              <p class="text-sm text-slate-500 mt-0.5">Visão geral do ambiente e integridade dos serviços conectados.</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="p-4 bg-slate-50 rounded-xl">
              <p class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Aplicação</p>
              <p class="text-sm font-bold text-slate-800">Academic Work Manager</p>
              <p class="text-xs text-slate-500 mt-0.5">Versão 1.1.0 (SaaS)</p>
            </div>
            <div class="p-4 bg-slate-50 rounded-xl">
              <p class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Banco de Dados</p>
              <p class="text-sm font-bold text-emerald-600 flex items-center gap-1">
                <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>Conectado
              </p>
              <p class="text-xs text-slate-500 mt-0.5">Supabase PostgreSQL + RLS</p>
            </div>
            <div class="p-4 bg-slate-50 rounded-xl">
              <p class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Armazenamento</p>
              <p class="text-sm font-bold text-slate-800">Bucket work-files</p>
              <p class="text-xs text-slate-500 mt-0.5">Links Privados / Assinados</p>
            </div>
          </div>
        </div>
      </div>
    </div>`;

  window._viewSearch = () => {};

  try {
    const settings = await getSettings();
    const currentFee = settings.secretary_fee_percentage ?? 10;

    const loader = container.querySelector('#settings-loader');
    const main = container.querySelector('#settings-main');
    if (loader) loader.classList.add('hidden');
    if (main) main.classList.remove('hidden');

    const inputFee = container.querySelector('#st-secretary-fee');
    if (inputFee) {
      inputFee.value = currentFee;
      updateSimulation(currentFee);

      inputFee.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        updateSimulation(isNaN(val) ? 0 : val);
      });
    }
  } catch (err) {
    const loader = container.querySelector('#settings-loader');
    if (loader) {
      loader.innerHTML = `<p class="text-rose-500 text-sm font-semibold">Erro ao carregar configurações: ${err.message}</p>`;
    }
  }

  function updateSimulation(pct) {
    const simEl = document.getElementById('st-sim-result');
    if (!simEl) return;
    const baseValue = 500;
    const calculated = baseValue * (pct / 100);
    simEl.textContent = `${formatMoney(calculated)} (${pct}%)`;
  }

  window.handleSaveSettings = async (e) => {
    e.preventDefault();
    const inputFee = document.getElementById('st-secretary-fee');
    const btnSave  = document.getElementById('btn-save-settings');
    const msgEl    = document.getElementById('st-msg');
    if (!inputFee || !btnSave) return;

    const newPercentage = parseFloat(inputFee.value);
    if (isNaN(newPercentage) || newPercentage < 0 || newPercentage > 100) {
      msgEl.textContent = 'Por favor, insira uma porcentagem válida entre 0 e 100.';
      msgEl.className = 'text-xs px-4 py-3 rounded-xl font-semibold bg-rose-50 text-rose-700 border border-rose-200 block';
      return;
    }

    btnSave.disabled = true;
    const originalText = btnSave.innerHTML;
    btnSave.innerHTML = `<div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full spin"></div> Salvando...`;

    try {
      await updateSettings({ secretary_fee_percentage: newPercentage });
      
      msgEl.textContent = `Porcentagem da secretaria atualizada para ${newPercentage}% com sucesso! Novos trabalhos utilizarão este valor.`;
      msgEl.className = 'text-xs px-4 py-3 rounded-xl font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 block';
      
      if (window.showToast) {
        window.showToast(`Porcentagem da secretaria alterada para ${newPercentage}%!`, 'success');
      }

      updateSimulation(newPercentage);
    } catch (err) {
      msgEl.textContent = `Erro ao salvar: ${err.message}`;
      msgEl.className = 'text-xs px-4 py-3 rounded-xl font-semibold bg-rose-50 text-rose-700 border border-rose-200 block';
      if (window.showToast) {
        window.showToast(err.message, 'error');
      }
    } finally {
      btnSave.disabled = false;
      btnSave.innerHTML = originalText;
      setTimeout(() => {
        if (msgEl) msgEl.className = 'hidden';
      }, 5000);
    }
  };
}
