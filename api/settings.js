// ============================================================
// api/settings.js — Rotas para configurações globais do sistema
// GET   /api/settings — Obter configurações do sistema
// PATCH /api/settings — Atualizar configurações (admin/secretaria)
// ============================================================
import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { authMiddleware } from './middleware/auth.js';

const router = Router();
router.use(authMiddleware);

// Cliente administrativo para contingência caso RLS bloqueie migrações em andamento
const getAdminClient = () => {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return null;
  return createClient(process.env.SUPABASE_URL, serviceKey);
};

// GET /api/settings
router.get('/', async (req, res) => {
  try {
    let percentage = 10;

    // Tenta consultar via req.supabase (com contexto do usuário autenticado)
    const { data, error } = await req.supabase
      .from('system_settings')
      .select('key, value')
      .eq('key', 'secretary_fee_percentage')
      .maybeSingle();

    if (!error && data && data.value !== undefined && data.value !== null) {
      percentage = Number(data.value);
    } else if (error) {
      // Se a tabela ainda não tiver sido criada pelo usuário no Supabase, tenta admin ou usa default 10
      const adminClient = getAdminClient();
      if (adminClient) {
        const { data: adminData } = await adminClient
          .from('system_settings')
          .select('key, value')
          .eq('key', 'secretary_fee_percentage')
          .maybeSingle();
        if (adminData && adminData.value !== undefined) {
          percentage = Number(adminData.value);
        }
      }
    }

    res.json({
      secretary_fee_percentage: isNaN(percentage) ? 10 : percentage
    });
  } catch (err) {
    console.warn('[SETTINGS_GET] Fallback para 10% devido a:', err.message);
    res.json({ secretary_fee_percentage: 10 });
  }
});

// PATCH /api/settings
router.patch('/', async (req, res) => {
  try {
    const { secretary_fee_percentage } = req.body;

    if (secretary_fee_percentage === undefined || secretary_fee_percentage === null) {
      return res.status(400).json({ error: 'secretary_fee_percentage é obrigatório.' });
    }

    const feePct = Number(secretary_fee_percentage);
    if (isNaN(feePct) || feePct < 0 || feePct > 100) {
      return res.status(400).json({ error: 'A porcentagem da secretaria deve ser um número entre 0 e 100.' });
    }

    // Verificar se o solicitante possui papel autorizado (admin ou secretaria)
    const { data: profile, error: profileErr } = await req.supabase
      .from('profiles')
      .select('role')
      .eq('id', req.user.id)
      .single();

    if (profileErr || !profile || !['admin', 'secretaria'].includes(profile.role)) {
      return res.status(403).json({ error: 'Apenas usuários autorizados (Administrador ou Secretaria) podem alterar as configurações.' });
    }

    const upsertPayload = {
      key: 'secretary_fee_percentage',
      value: feePct,
      description: 'Porcentagem padrão da comissão da secretaria sobre os trabalhos acadêmicos',
      updated_at: new Date().toISOString(),
      updated_by: req.user.id
    };

    // Tenta atualizar usando req.supabase
    let { data, error } = await req.supabase
      .from('system_settings')
      .upsert(upsertPayload, { onConflict: 'key' })
      .select()
      .maybeSingle();

    // Se houver falha de RLS ou permissão no upsert do cliente comum, tenta via AdminClient
    if (error) {
      const adminClient = getAdminClient();
      if (adminClient) {
        const { data: adminUpsert, error: adminErr } = await adminClient
          .from('system_settings')
          .upsert(upsertPayload, { onConflict: 'key' })
          .select()
          .maybeSingle();
        if (!adminErr) {
          data = adminUpsert;
          error = null;
        } else {
          error = adminErr;
        }
      }
    }

    if (error) {
      if (error.message && error.message.includes('schema cache')) {
        throw new Error(`O Supabase ainda não atualizou o cache da API (PostgREST). Execute "NOTIFY pgrst, 'reload schema';" no SQL Editor do Supabase ou verifique se o projeto no Supabase é o mesmo do seu .env local.`);
      }
      throw new Error(`Erro ao salvar configuração no banco: ${error.message}. Certifique-se de executar as instruções SQL do schema.`);
    }

    res.json({
      success: true,
      secretary_fee_percentage: feePct,
      updated_at: upsertPayload.updated_at
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
