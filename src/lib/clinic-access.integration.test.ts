import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Execute com as credenciais de teste do ambiente, nunca no navegador.
const url = process.env['SUPABASE_URL'];
const adminKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];
const publicKey = process.env['SUPABASE_PUBLISHABLE_KEY'] ?? process.env['SUPABASE_ANON_KEY'];
const enabled = Boolean(url && adminKey && publicKey);
const runId = randomUUID();
const password = `${randomUUID()}Aa9!`;
const clients = new Map<string, SupabaseClient>();
const userIds: string[] = [];
const rows = new Map<string, string[]>();
const filePath = `security-tests/${runId}.txt`;
let admin: SupabaseClient;
let fileUploaded = false;

function client(key: string): SupabaseClient {
  if (!url) throw new Error('Missing test environment');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) {
          headers.delete('Authorization');
        }
        headers.set('apikey', key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

const tableNames = [
  'service_types', 'convenios', 'whatsapp_templates', 'patients',
  'appointments', 'whatsapp_sending_profiles', 'whatsapp_sending_logs',
] as const;
type TableName = (typeof tableNames)[number];
const payloads = new Map<TableName, Record<string, unknown>>();

function actor(name: string): SupabaseClient {
  const result = clients.get(name);
  if (!result) throw new Error('Test account unavailable');
  return result;
}

async function insertRow(connection: SupabaseClient, table: TableName) {
  const payload = payloads.get(table);
  if (!payload) throw new Error('Test payload unavailable');
  const uniquePayload = 'nome' in payload ? { ...payload, nome: `Security ${randomUUID()}` } : payload;
  const result = await connection.from(table).insert(uniquePayload).select('id').single();
  if (result.data?.id) {
    rows.set(table, [...(rows.get(table) ?? []), String(result.data.id)]);
  }
  expect(result.error).toBeNull();
  const id: unknown = result.data?.id;
  if (typeof id !== 'string') throw new Error('Test record unavailable');
  return id;
}

describe.skipIf(!enabled)('Deployed clinic access policies', () => {
  beforeAll(async () => {
    if (!adminKey || !publicKey) throw new Error('Missing test environment');
    admin = client(adminKey);
    for (const [name, approved, role] of [
      ['admin', true, 'admin'],
      ['receptionist', true, 'receptionist'],
      ['pending', false, 'receptionist'],
      ['no-role', true, null],
      ['no-profile', false, 'receptionist'],
    ] as const) {
      const email = `security-${name}-${runId}@example.com`;
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      expect(created.error).toBeNull();
      const id = created.data.user?.id;
      if (!id) throw new Error('Test account creation failed');
      userIds.push(id);
      expect((await admin.from('profiles').upsert({ id, full_name: 'Security integration test', approved })).error).toBeNull();
      expect((await admin.from('user_roles').delete().eq('user_id', id)).error).toBeNull();
      if (role) expect((await admin.from('user_roles').insert({ user_id: id, role })).error).toBeNull();
      if (name === 'no-profile') expect((await admin.from('profiles').delete().eq('id', id)).error).toBeNull();
      const signedIn = client(publicKey);
      expect((await signedIn.auth.signInWithPassword({ email, password })).error).toBeNull();
      clients.set(name, signedIn);
    }

    payloads.set('service_types', { nome: `Security ${runId}`, duracao_minutos: 20 });
    const serviceId = await insertRow(admin, 'service_types');
    payloads.set('convenios', { nome: `Security ${runId}` });
    const convenioId = await insertRow(admin, 'convenios');
    payloads.set('whatsapp_templates', { nome: `Security ${runId}`, corpo: 'Test' });
    const templateId = await insertRow(admin, 'whatsapp_templates');
    payloads.set('patients', { nome: `Security ${runId}`, convenio_id: convenioId });
    const patientId = await insertRow(admin, 'patients');
    payloads.set('appointments', { patient_id: patientId, service_type_id: serviceId, convenio_id: convenioId, scheduled_at: '2099-01-01T12:00:00Z', notes: 'Test' });
    const appointmentId = await insertRow(admin, 'appointments');
    payloads.set('whatsapp_sending_profiles', { nome: `Security ${runId}`, template_id: templateId });
    const profileId = await insertRow(admin, 'whatsapp_sending_profiles');
    payloads.set('whatsapp_sending_logs', { profile_id: profileId, appointment_id: appointmentId, status: 'sucesso' });
    await insertRow(admin, 'whatsapp_sending_logs');
    const uploaded = await actor('admin').storage.from('clinica').upload(filePath, new Blob(['Access test'], { type: 'text/plain' }));
    expect(uploaded.error).toBeNull();
    fileUploaded = true;
  }, 120_000);

  afterAll(async () => {
    if (!admin) return;
    if (fileUploaded) expect((await admin.storage.from('clinica').remove([filePath])).error).toBeNull();
    for (const table of [...tableNames].reverse()) {
      const ids = rows.get(table) ?? [];
      if (ids.length) expect((await admin.from(table).delete().in('id', ids)).error).toBeNull();
    }
    for (const id of userIds) {
      await admin.from('user_roles').delete().eq('user_id', id);
      await admin.from('profiles').delete().eq('id', id);
      expect((await admin.auth.admin.deleteUser(id)).error).toBeNull();
    }
  }, 120_000);

  it.each(tableNames)('%s: approved team can read/write; pending and roleless accounts cannot', async (table) => {
    const id = await insertRow(actor('receptionist'), table);
    const key = table === 'appointments' ? 'notes' : table === 'whatsapp_sending_logs' ? 'error_message' : 'nome';
    const changed = { [key]: `Updated ${runId}` };
    const authorized = await actor('admin').from(table).select('id').eq('id', id);
    expect(authorized.error).toBeNull();
    expect(authorized.data).toEqual([{ id }]);
    const updated = await actor('receptionist').from(table).update(changed).eq('id', id).select('id');
    expect(updated.error).toBeNull();
    expect(updated.data).toEqual([{ id }]);

    for (const name of ['pending', 'no-role', 'no-profile']) {
      const unauthorized = actor(name);
      const read = await unauthorized.from(table).select('id').eq('id', id);
      expect(read.error).toBeNull();
      expect(read.data).toEqual([]);
      const payload = payloads.get(table) ?? {};
      const deniedPayload = 'nome' in payload ? { ...payload, nome: `Denied ${randomUUID()}` } : payload;
      expect((await unauthorized.from(table).insert(deniedPayload)).error?.code).toBe('42501');
      const edit = await unauthorized.from(table).update({ [key]: 'Unauthorized' }).eq('id', id).select('id');
      expect(edit.error).toBeNull();
      expect(edit.data).toEqual([]);
      const remove = await unauthorized.from(table).delete().eq('id', id).select('id');
      expect(remove.error).toBeNull();
      expect(remove.data).toEqual([]);
    }
    const preserved = await actor('admin').from(table).select(key).eq('id', id).single();
    expect(preserved.error).toBeNull();
    expect(preserved.data).toEqual(changed);
    const deleted = await actor('receptionist').from(table).delete().eq('id', id).select('id');
    expect(deleted.error).toBeNull();
    expect(deleted.data).toEqual([{ id }]);
  }, 60_000);

  it('private clinic files are readable only by the approved team', async () => {
    for (const name of ['admin', 'receptionist']) {
      const result = await actor(name).storage.from('clinica').download(filePath);
      expect(result.error).toBeNull();
      expect(await result.data?.text()).toBe('Access test');
    }
    for (const name of ['pending', 'no-role', 'no-profile']) {
      const result = await actor(name).storage.from('clinica').download(filePath);
      expect(result.error).not.toBeNull();
      expect(result.data).toBeNull();
    }
  });

  it('a caller cannot approve themselves by inserting their own profile', async () => {
    const connection = actor('no-profile');
    const { data } = await connection.auth.getUser();
    const id = data.user?.id;
    if (!id) throw new Error('Test account unavailable');
    const result = await connection.from('profiles').insert({ id, approved: true });
    expect(result.error).not.toBeNull();
    expect((await admin.from('profiles').select('id').eq('id', id)).data).toEqual([]);
  });
});