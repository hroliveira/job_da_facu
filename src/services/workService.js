// ============================================================
// workService.js — CRUD de trabalhos acadêmicos
// ============================================================
import { supabase } from './supabaseClient.js';
import { getSecretaryFeePercentage } from './settingsService.js';

/**
 * Lista trabalhos com filtros e paginação (exclui arquivados)
 * @param {object} opts - { search, status, page, limit }
 */
export async function listWorks({ search = '', status = '', page = 1, limit = 20 } = {}) {
  const start = (page - 1) * limit;
  const end = start + limit - 1;

  let query = supabase
    .from('works')
    .select(`
      *,
      students ( id, name, institution ),
      payments ( id, status, amount )
    `, { count: 'exact' })
    .eq('archived', false)
    .order('created_at', { ascending: false })
    .range(start, end);

  if (status) {
    query = query.eq('status', status);
  }
  if (search.trim()) {
    query = query.or(`title.ilike.%${search}%,subject.ilike.%${search}%`);
  }

  const { data, error, count } = await query;
  if (error) throw error;
  return { data: data || [], count: count || 0 };
}

/**
 * Lista trabalhos agrupados por status para o Kanban (exclui arquivados)
 * @param {string} search - termo de busca opcional
 */
export async function listWorksForKanban(search = '') {
  const { data, error } = await supabase
    .from('works')
    .select(`
      *,
      students ( id, name ),
      payments ( id, status, amount )
    `)
    .eq('archived', false)
    .order('created_at', { ascending: false });

  if (error) throw error;

  // Filtro client-side: título, tipo ou nome do aluno
  let result = data || [];
  const q = search.trim().toLowerCase();
  if (q) {
    result = result.filter(w =>
      (w.title             || '').toLowerCase().includes(q) ||
      (w.type              || '').toLowerCase().includes(q) ||
      (w.students?.name    || '').toLowerCase().includes(q)
    );
  }

  // Agrupa por status
  const grouped = {
    pending:     [],
    in_progress: [],
    review:      [],
    delivered:   [],
    cancelled:   [],
  };
  result.forEach(w => {
    if (grouped[w.status]) grouped[w.status].push(w);
  });
  return grouped;
}

/**
 * Busca um trabalho pelo ID (com arquivos e pagamentos)
 */
export async function getWork(id) {
  const { data, error } = await supabase
    .from('works')
    .select(`
      *,
      students ( id, name, email, course, institution ),
      payments ( * ),
      files ( * )
    `)
    .eq('id', id)
    .single();

  if (error) throw error;
  return data;
}

/**
 * Cria um novo trabalho
 */
export async function createWork(workData) {
  const { data: { user } } = await supabase.auth.getUser();
  
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  const isAcademico = profile?.role === 'academico';
  
  const payload = { ...workData, user_id: user.id };
  
  // Se for acadêmico criando o trabalho, isenta a taxa e se vincula automaticamente
  if (isAcademico) {
    payload.fee_10_paid = true;
    payload.academic_id = user.id;
  }

  // Define o percentual da secretaria atual configurado caso não especificado (preserva histórico futuro)
  if (payload.fee_percentage === undefined || payload.fee_percentage === null) {
    try {
      payload.fee_percentage = await getSecretaryFeePercentage();
    } catch (_) {
      payload.fee_percentage = 10;
    }
  }
  
  const { data, error } = await supabase
    .from('works')
    .insert(payload)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Atualiza um trabalho
 */
export async function updateWork(id, updates) {
  const { data, error } = await supabase
    .from('works')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Atualiza apenas o status
 */
export async function updateWorkStatus(id, status) {
  return updateWork(id, { status });
}

/**
 * Deleta um trabalho
 */
export async function deleteWork(id) {
  const { error } = await supabase
    .from('works')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

/**
 * Arquiva um trabalho entregue
 */
export async function archiveWork(id) {
  return updateWork(id, { archived: true });
}

/**
 * Restaura um trabalho arquivado, opcionalmente alterando o status
 * @param {string} id
 * @param {string} newStatus - status para restaurar (ex: 'pending')
 */
export async function restoreWork(id, newStatus = 'pending') {
  return updateWork(id, { archived: false, status: newStatus });
}

/**
 * Lista trabalhos arquivados com busca por título, tipo ou nome do aluno
 * @param {object} opts - { search }
 */
export async function listArchivedWorks({ search = '' } = {}) {
  let query = supabase
    .from('works')
    .select(`
      *,
      students ( id, name ),
      payments ( id, status, amount )
    `)
    .eq('archived', true)
    .order('created_at', { ascending: false });

  const { data, error } = await query;
  if (error) throw error;

  // Filtro client-side para incluir nome do aluno na busca
  let result = data || [];
  const q = search.trim().toLowerCase();
  if (q) {
    result = result.filter(w =>
      (w.title || '').toLowerCase().includes(q) ||
      (w.type  || '').toLowerCase().includes(q) ||
      (w.students?.name || '').toLowerCase().includes(q)
    );
  }

  return result;
}

/**
 * Atualiza o status do pagamento da taxa de secretaria de um trabalho
 * @param {string} id - ID do trabalho
 * @param {boolean} paid - true = pago, false = pendente
 */
export async function updateFee10Paid(id, paid) {
  return updateWork(id, { fee_10_paid: paid });
}

/**
 * Retorna relatório de taxa de secretaria de todos os trabalhos com preço > 0
 */
export async function getSecretaryFeeReport() {
  const { data, error } = await supabase
    .from('works')
    .select(`
      id,
      title,
      price,
      fee_10_paid,
      fee_percentage,
      status,
      academic_id,
      user_id,
      students ( id, name )
    `)
    .gt('price', 0)
    .order('fee_10_paid', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Retorna trabalhos do usuário logado:
 * - acadêmico: filtrado por academic_id
 * - aluno: filtrado por student_id (via students.user_id)
 */
export async function getMyWorks({ search = '', status = '' } = {}) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Não autenticado');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  const role = profile?.role || 'aluno';

  let query = supabase
    .from('works')
    .select(`*, students(id, name, institution), payments(id, status, amount)`)
    .eq('archived', false)
    .order('created_at', { ascending: false });

  if (role === 'academico') {
    query = query.eq('academic_id', user.id);
  } else {
    const { data: student } = await supabase
      .from('students')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!student) return [];
    query = query.eq('student_id', student.id);
  }

  if (status) query = query.eq('status', status);
  if (search.trim()) query = query.or(`title.ilike.%${search}%,subject.ilike.%${search}%`);

  const { data, error } = await query;
  if (error) throw error;

  const academicIds = [...new Set((data || []).map(w => w.academic_id).filter(Boolean))];
  let academicMap = {};
  if (academicIds.length > 0) {
    const { data: profs } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', academicIds);
    (profs || []).forEach(p => { academicMap[p.id] = p.full_name; });
  }

  return (data || []).map(w => ({
    ...w,
    academic_name: academicMap[w.academic_id] || null,
  }));
}

/**
 * Lista acadêmicos e admins disponíveis para vincular a trabalhos
 */
export async function getAcademics() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .in('role', ['academico', 'admin'])
    .order('full_name');
  if (error) throw error;
  return data || [];
}

/**
 * Retorna trabalhos com deadline próximo ou atrasado
 * @param {number} daysAhead - dias para considerar "próximo"
 */
export async function getDeadlines(daysAhead = 7) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const future = new Date(today);
  future.setDate(today.getDate() + daysAhead);

  const { data, error } = await supabase
    .from('works')
    .select('*, students(id, name)')
    .eq('archived', false)
    .not('status', 'in', '("delivered","cancelled")')
    .not('delivery_date', 'is', null)
    .lte('delivery_date', future.toISOString().slice(0, 10))
    .order('delivery_date', { ascending: true });

  if (error) throw error;
  return data || [];
}
