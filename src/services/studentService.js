// ============================================================
// studentService.js — CRUD de estudantes e suas faculdades
// ============================================================
import { supabase } from './supabaseClient.js';

/**
 * Lista estudantes com suporte a busca e paginação
 * @param {object} opts - { search, page, limit }
 * @returns {{ data: [], count: number }}
 */
export async function listStudents({ search = '', page = 1, limit = 10 } = {}) {
  const start = (page - 1) * limit;
  const end = start + limit - 1;

  let query = supabase
    .from('students')
    .select('*, works(count)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(start, end);

  if (search.trim()) {
    query = query.ilike('name', `%${search}%`);
  }

  const { data, error, count } = await query;
  if (error) throw error;
  return { data: data || [], count: count || 0 };
}

/**
 * Busca um estudante pelo ID (inclui seus trabalhos e faculdades adicionais)
 */
export async function getStudent(id) {
  const { data, error } = await supabase
    .from('students')
    .select(`
      *,
      works (
        id, title, subject, status, delivery_date, price, created_at,
        payments ( id, status, amount )
      ),
      student_institutions ( id, institution_name, course, ava_login, ava_password, professor_regente, professor_mediador, created_at )
    `)
    .eq('id', id)
    .single();

  if (error) throw error;
  return data;
}

/**
 * Cria um novo estudante
 * @param {object} studentData
 */
export async function createStudent(studentData) {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('students')
    .insert({ ...studentData, user_id: user.id })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Atualiza um estudante
 * @param {string} id
 * @param {object} updates
 */
export async function updateStudent(id, updates) {
  const { data, error } = await supabase
    .from('students')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Deleta um estudante
 * @param {string} id
 */
export async function deleteStudent(id) {
  const { error } = await supabase
    .from('students')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

/**
 * Lista todos os estudantes (para selects/dropdowns)
 */
export async function listStudentsAll() {
  const { data, error } = await supabase
    .from('students')
    .select('id, name')
    .order('name');

  if (error) throw error;
  return data || [];
}

// ============================================================
// CRUD: Faculdades adicionais do aluno (student_institutions)
// ============================================================

/**
 * Adiciona uma faculdade adicional ao aluno
 * @param {object} payload - { student_id, institution_name, course, ava_login, ava_password, professor_regente, professor_mediador }
 */
export async function addStudentInstitution(payload) {
  const { data, error } = await supabase
    .from('student_institutions')
    .insert(payload)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Atualiza uma faculdade adicional do aluno
 * @param {string} id - ID do registro em student_institutions
 * @param {object} updates
 */
export async function updateStudentInstitution(id, updates) {
  const { data, error } = await supabase
    .from('student_institutions')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Remove uma faculdade adicional do aluno
 * @param {string} id - ID do registro em student_institutions
 */
export async function deleteStudentInstitution(id) {
  const { error } = await supabase
    .from('student_institutions')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

/**
 * Verifica se um email já está em uso por outro aluno
 * @param {string} email
 * @param {string|null} excludeId - ID a ignorar (para edição)
 */
export async function checkStudentEmail(email, excludeId = null) {
  if (!email) return false;
  let query = supabase.from('students').select('id').ilike('email', email);
  if (excludeId) {
    query = query.neq('id', excludeId);
  }
  const { data, error } = await query.limit(1);
  if (error) throw error;
  return data && data.length > 0;
}
