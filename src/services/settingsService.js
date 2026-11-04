// ============================================================
// settingsService.js — Gerenciamento de configurações do sistema
// ============================================================
import { supabase } from './supabaseClient.js';

let cachedSettings = null;

/**
 * Obtém o token de autenticação do usuário para chamadas à API Express
 */
async function getAuthHeader() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      return { Authorization: `Bearer ${session.access_token}` };
    }
  } catch (_) {}
  return {};
}

/**
 * Retorna as configurações do sistema com cache em memória
 * @param {boolean} forceRefresh - Se true, ignora o cache e busca novamente
 * @returns {Promise<{ secretary_fee_percentage: number }>}
 */
export async function getSettings(forceRefresh = false) {
  if (!forceRefresh && cachedSettings) {
    return cachedSettings;
  }

  try {
    const headers = await getAuthHeader();
    const res = await fetch('/api/settings', {
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    });

    if (res.ok) {
      const data = await res.json();
      cachedSettings = {
        secretary_fee_percentage: Number(data.secretary_fee_percentage ?? 10)
      };
      return cachedSettings;
    }
  } catch (err) {
    console.warn('[settingsService] Erro ao consultar /api/settings, tentando Supabase direto:', err.message);
  }

  // Fallback: consulta direta no Supabase
  try {
    const { data, error } = await supabase
      .from('system_settings')
      .select('key, value')
      .eq('key', 'secretary_fee_percentage')
      .maybeSingle();

    if (!error && data && data.value !== undefined) {
      cachedSettings = {
        secretary_fee_percentage: Number(data.value)
      };
      return cachedSettings;
    }
  } catch (err) {
    console.warn('[settingsService] Fallback direto falhou:', err.message);
  }

  // Padrão de segurança: 10%
  cachedSettings = { secretary_fee_percentage: 10 };
  return cachedSettings;
}

/**
 * Retorna diretamente o valor numérico da porcentagem da secretaria
 * @returns {Promise<number>}
 */
export async function getSecretaryFeePercentage() {
  const settings = await getSettings();
  return settings.secretary_fee_percentage ?? 10;
}

/**
 * Atualiza as configurações do sistema
 * @param {object} updates - Ex: { secretary_fee_percentage: 15 }
 */
export async function updateSettings(updates) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/settings', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...headers
    },
    body: JSON.stringify(updates)
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao salvar configurações.');
  }

  cachedSettings = {
    ...cachedSettings,
    secretary_fee_percentage: Number(data.secretary_fee_percentage)
  };

  return data;
}

/**
 * Helper para calcular o valor da taxa de secretaria de um trabalho,
 * respeitando o percentual histórico do trabalho se presente.
 * @param {number} price - Preço total do trabalho
 * @param {number|null} workFeePercentage - Percentual específico salvo no trabalho
 * @param {number|null} defaultPercentage - Percentual padrão a utilizar caso o trabalho não tenha
 */
export function calculateWorkFee(price, workFeePercentage = null, defaultPercentage = 10) {
  const numPrice = Number(price) || 0;
  const pct = (workFeePercentage !== undefined && workFeePercentage !== null)
    ? Number(workFeePercentage)
    : (cachedSettings?.secretary_fee_percentage ?? defaultPercentage);
  const amount = numPrice * (pct / 100);
  return { percentage: pct, amount };
}
