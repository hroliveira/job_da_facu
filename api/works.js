// ============================================================
// api/works.js — CRUD de trabalhos acadêmicos
// GET    /api/works              — Listar (filters, paginate)
// GET    /api/works/kanban       — Agrupado por status
// GET    /api/works/deadlines    — Próximos prazos
// GET    /api/works/fee-report   — Relatório de taxa de secretaria
// GET    /api/works/mine         — Trabalhos do acadêmico logado (academic_id) ou do aluno
// GET    /api/works/academics    — Lista acadêmicos disponíveis
// GET    /api/works/:id          — Buscar por ID
// POST   /api/works              — Criar
// PUT    /api/works/:id          — Atualizar
// PATCH  /api/works/:id/status   — Atualizar somente status
// PATCH  /api/works/:id/fee      — Atualizar taxa de secretaria paga/pendente
// DELETE /api/works/:id          — Deletar
// ============================================================
import { Router } from 'express';
import { authMiddleware } from './middleware/auth.js';

const router = Router();
router.use(authMiddleware);

// GET /api/works
router.get('/', async (req, res) => {
  try {
    const { search = '', status = '', page = 1, limit = 20 } = req.query;
    const start = (Number(page) - 1) * Number(limit);
    const end   = start + Number(limit) - 1;

    let query = req.supabase
      .from('works')
      .select(`*, students(id, name, institution), payments(id, status, amount)`, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(start, end);

    if (status) query = query.eq('status', status);
    if (search.trim()) query = query.or(`title.ilike.%${search}%,subject.ilike.%${search}%`);

    const { data, error, count } = await query;
    if (error) throw error;
    res.json({ data: data || [], count: count || 0, page: Number(page), limit: Number(limit) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/works/kanban
router.get('/kanban', async (req, res) => {
  try {
    const { search = '' } = req.query;
    let query = req.supabase
      .from('works')
      .select(`*, students(id, name), payments(id, status, amount)`)
      .order('created_at', { ascending: false });

    if (search.trim()) query = query.or(`title.ilike.%${search}%,subject.ilike.%${search}%`);

    const { data, error } = await query;
    if (error) throw error;

    const grouped = { pending: [], in_progress: [], review: [], delivered: [], cancelled: [] };
    (data || []).forEach(w => { if (grouped[w.status]) grouped[w.status].push(w); });
    res.json(grouped);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/works/deadlines
router.get('/deadlines', async (req, res) => {
  try {
    const daysAhead = Number(req.query.days || 7);
    const future = new Date();
    future.setDate(future.getDate() + daysAhead);

    const { data, error } = await req.supabase
      .from('works')
      .select('*, students(id, name)')
      .not('status', 'in', '("delivered","cancelled")')
      .not('delivery_date', 'is', null)
      .lte('delivery_date', future.toISOString().slice(0, 10))
      .order('delivery_date', { ascending: true });

    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/works/fee-report — Relatório de taxa de secretaria
router.get('/fee-report', async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from('works')
      .select('id, title, price, fee_10_paid, fee_percentage, status, academic_id, user_id, students(id, name)')
      .gt('price', 0)
      .order('fee_10_paid', { ascending: true })
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/works/mine — Trabalhos vinculados ao acadêmico ou aluno logado
router.get('/mine', async (req, res) => {
  try {
    const { search = '', status = '' } = req.query;
    const userId = req.user.id;

    // Busca o perfil para saber a role
    const { data: profile } = await req.supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single();

    const role = profile?.role || 'aluno';

    let query = req.supabase
      .from('works')
      .select(`*, students(id, name, institution), payments(id, status, amount)`)
      .order('created_at', { ascending: false });

    if (role === 'academico') {
      query = query.eq('academic_id', userId);
    } else {
      // Aluno: busca pelo student vinculado ao user_id
      const { data: student } = await req.supabase
        .from('students')
        .select('id')
        .eq('user_id', userId)
        .single();
      if (!student) return res.json({ data: [], count: 0 });
      query = query.eq('student_id', student.id);
    }

    if (status) query = query.eq('status', status);
    if (search.trim()) query = query.or(`title.ilike.%${search}%,subject.ilike.%${search}%`);

    const { data, error, count } = await query;
    if (error) throw error;
    res.json({ data: data || [], count: count || 0 });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/works/academics — Listar acadêmicos disponíveis para seleção
router.get('/academics', async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from('profiles')
      .select('id, full_name, role')
      .in('role', ['academico', 'admin'])
      .order('full_name');
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/works/:id
router.get('/:id', async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from('works')
      .select(`*, students(id, name, email, course, institution), payments(*), files(*)`)
      .eq('id', req.params.id)
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// POST /api/works
router.post('/', async (req, res) => {
  try {
    const { title, student_id, subject, type, description, delivery_date, status, price, academic_id, observations, fee_percentage } = req.body;
    if (!title) return res.status(400).json({ error: 'Título é obrigatório.' });

    // Verifica a role do criador para definir se a taxa se aplica (acadêmicos são isentos)
    const { data: profile } = await req.supabase.from('profiles').select('role').eq('id', req.user.id).single();
    const isAcademico = profile?.role === 'academico';
    
    // Se for acadêmico criando o trabalho, consideramos a taxa como "paga" (isenta) e vinculamos automaticamente a ele
    const fee_10_paid = isAcademico ? true : false;
    const final_academic_id = isAcademico ? req.user.id : academic_id;
    
    // Obter percentual da secretaria configurado se não especificado
    let finalFeePercentage = 10;
    if (fee_percentage !== undefined && fee_percentage !== null) {
      finalFeePercentage = Number(fee_percentage);
    } else {
      try {
        const { data: settingData } = await req.supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'secretary_fee_percentage')
          .maybeSingle();
        if (settingData && settingData.value !== undefined) {
          finalFeePercentage = Number(settingData.value);
        }
      } catch (_) {}
    }

    const { data, error } = await req.supabase
      .from('works')
      .insert({ 
        title, student_id, subject, type, description, delivery_date, 
        status, price, academic_id: final_academic_id, observations, user_id: req.user.id,
        fee_10_paid,
        fee_percentage: isNaN(finalFeePercentage) ? 10 : finalFeePercentage
      })
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/works/:id
router.put('/:id', async (req, res) => {
  try {
    const { title, student_id, subject, type, description, delivery_date, status, price, fee_10_paid, fee_percentage, academic_id, observations } = req.body;

    // Verificar se o usuário pode editar este trabalho
    const { data: profile } = await req.supabase.from('profiles').select('role').eq('id', req.user.id).single();
    const role = profile?.role || 'aluno';

    const updatePayload = { title, student_id, subject, type, description, delivery_date, status, price, observations };
    if (fee_10_paid !== undefined) updatePayload.fee_10_paid = fee_10_paid;
    if (fee_percentage !== undefined && fee_percentage !== null) updatePayload.fee_percentage = Number(fee_percentage);
    if (academic_id !== undefined) updatePayload.academic_id = academic_id;

    if (role === 'academico') {
      // Acadêmico só pode editar trabalhos vinculados a ele
      const { data: work } = await req.supabase.from('works').select('academic_id').eq('id', req.params.id).single();
      if (!work || work.academic_id !== req.user.id) {
        return res.status(403).json({ error: 'Você só pode editar trabalhos vinculados a você.' });
      }
      const { data, error } = await req.supabase
        .from('works')
        .update(updatePayload)
        .eq('id', req.params.id)
        .select()
        .single();
      if (error) throw error;
      return res.json(data);
    }

    const { data, error } = await req.supabase
      .from('works')
      .update(updatePayload)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/works/:id/status
router.patch('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!status) return res.status(400).json({ error: 'Status é obrigatório.' });

    const { data, error } = await req.supabase
      .from('works')
      .update({ status })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/works/:id/fee — Atualizar taxa de secretaria paga/pendente
router.patch('/:id/fee', async (req, res) => {
  try {
    const { fee_10_paid } = req.body;
    if (fee_10_paid === undefined) return res.status(400).json({ error: 'fee_10_paid é obrigatório.' });

    const { data, error } = await req.supabase
      .from('works')
      .update({ fee_10_paid: Boolean(fee_10_paid) })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/works/:id
router.delete('/:id', async (req, res) => {
  try {
    const { error } = await req.supabase.from('works').delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ message: 'Trabalho excluído com sucesso.' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
