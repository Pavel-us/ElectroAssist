/* ElectroAssist — локальные профили реквизитов для протоколов и документов.
 * Несколько организаций/лабораторий, подписанты, подписи, печать, логотип,
 * нумерация. Данные хранятся только локально (localStorage).
 */
(function(root){
'use strict';
const KEY = 'ea_protocol_profiles_v1';
const NO_PROFILE = '__none__';
const PROFILE_FIELDS = [
  'name','lab_name','contractor_name','default_customer_name','default_customer_inn','company_name','department_name','workshop_or_section','lab_address','lab_contacts',
  'lab_certificate','lab_cert_date','lab_cert_valid_until','city',
  'engineer_position','engineer_name','assistant_position','assistant_name',
  'chief_position','chief_engineer_name','supervisor_position','supervisor_name',
  'approver_position','approver_name','addressee_position','addressee_organization','addressee_name',
  'memo_from','memo_from_position','memo_from_name'
];
const IMAGE_KEYS = ['logo','engineer_signature','assistant_signature','chief_signature','supervisor_signature','stamp_image'];
function uid(prefix){
  return (prefix || 'pr') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}
function emptyProfile(name){
  const p = {id: uid(), name: name || 'Новый профиль', images: {}, numbering: {protocol: {prefix: 'EA', next: 1}, report: {prefix: 'EA-ОТЧ', next: 1}, memo: {prefix: 'EA-СЗ', next: 1}}};
  for (const f of PROFILE_FIELDS) p[f] = f === 'name' ? (name || 'Новый профиль') : '';
  return p;
}
function normalizeProfile(raw){
  const base = emptyProfile(raw && raw.name ? raw.name : 'Профиль');
  if (!raw || typeof raw !== 'object') return base;
  const p = Object.assign(base, raw);
  p.id = raw.id || base.id;
  p.name = String(raw.name || base.name);
  for (const f of PROFILE_FIELDS) p[f] = raw[f] == null ? '' : String(raw[f]);
  p.images = {};
  if (raw.images && typeof raw.images === 'object') {
    for (const k of IMAGE_KEYS) if (typeof raw.images[k] === 'string' && raw.images[k].startsWith('data:image/')) p.images[k] = raw.images[k];
  }
  p.numbering = {};
  for (const kind of ['protocol', 'report', 'memo']) {
    const src = (raw.numbering && raw.numbering[kind]) || {};
    const def = base.numbering[kind];
    p.numbering[kind] = {
      prefix: String(src.prefix != null ? src.prefix : def.prefix),
      next: Math.max(1, Math.floor(Number(src.next) || def.next)),
      year: src.year ? Math.floor(Number(src.year)) : undefined
    };
  }
  return p;
}
function normalizeState(raw){
  const state = {schemaVersion: 1, activeId: '', profiles: []};
  if (raw && typeof raw === 'object' && Array.isArray(raw.profiles)) {
    state.profiles = raw.profiles.map(normalizeProfile);
    if (raw.activeId === NO_PROFILE) state.activeId = NO_PROFILE;
    else state.activeId = state.profiles.some(p => p.id === raw.activeId) ? raw.activeId : (state.profiles[0] ? state.profiles[0].id : '');
  }
  if (!state.profiles.length) {
    const p = emptyProfile('Моя организация');
    state.profiles = [p];
    state.activeId = p.id;
  }
  return state;
}
function load(){
  let raw = null;
  try { raw = JSON.parse(root.localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
  return normalizeState(raw);
}
function persist(state){
  try { root.localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
}
let state = load();
function list(){ return state.profiles.slice(); }
function active(){ if (state.activeId === NO_PROFILE) return null; return state.profiles.find(p => p.id === state.activeId) || state.profiles[0] || null; }
function get(id){ return state.profiles.find(p => p.id === id) || null; }
function save(profile){
  const p = normalizeProfile(Object.assign({}, profile));
  const idx = state.profiles.findIndex(x => x.id === p.id);
  if (idx >= 0) state.profiles[idx] = p; else state.profiles.push(p);
  if (!state.activeId) state.activeId = p.id;
  persist(state);
  return p;
}
function create(name){
  const p = emptyProfile(name || 'Новый профиль');
  state.profiles.push(p);
  if (!state.activeId) state.activeId = p.id;
  persist(state);
  return p;
}
function remove(id){
  if (state.profiles.length <= 1) return false;
  state.profiles = state.profiles.filter(p => p.id !== id);
  if (state.activeId !== NO_PROFILE && !state.profiles.some(p => p.id === state.activeId)) state.activeId = state.profiles[0].id;
  persist(state);
  return true;
}
function setActive(id){
  if (id === NO_PROFILE) { state.activeId = NO_PROFILE; persist(state); return true; }
  if (!state.profiles.some(p => p.id === id)) return false;
  state.activeId = id; persist(state); return true;
}
function peekNumber(profileId, kind, year){
  const p = get(profileId) || active();
  if (!p) return '';
  const k = p.numbering[kind] || p.numbering.protocol || {prefix: 'EA', next: 1};
  const y = year || k.year || new Date().getFullYear();
  return String(k.prefix || 'EA') + '-' + y + '-' + String(k.next || 1).padStart(3, '0');
}
function consumeNumber(profileId, kind, year){
  const p = get(profileId) || active();
  if (!p) return '';
  const k = p.numbering[kind] || p.numbering.protocol;
  const y = year || k.year || new Date().getFullYear();
  const num = String(k.prefix || 'EA') + '-' + y + '-' + String(k.next || 1).padStart(3, '0');
  k.year = y; k.next = Math.max(1, Math.floor(Number(k.next) || 1)) + 1;
  persist(state);
  return num;
}
function exportData(){
  return {schema: 'electroassist.protocol-profiles', schemaVersion: 1, exportedAt: new Date().toISOString(), activeId: state.activeId, profiles: state.profiles};
}
function importData(data){
  if (!data || data.schema !== 'electroassist.protocol-profiles' || data.schemaVersion !== 1 || !Array.isArray(data.profiles)) {
    return {ok: false, error: 'Неподдерживаемый формат файла профилей протоколов.'};
  }
  const incoming = data.profiles.map(normalizeProfile);
  if (!incoming.length) return {ok: false, error: 'В файле нет профилей.'};
  // merge by id; new ids appended; same id replaced
  for (const p of incoming) {
    const idx = state.profiles.findIndex(x => x.id === p.id);
    if (idx >= 0) state.profiles[idx] = p; else state.profiles.push(p);
  }
  if (data.activeId === NO_PROFILE) state.activeId = NO_PROFILE;
  else if (data.activeId && state.profiles.some(p => p.id === data.activeId)) state.activeId = data.activeId;
  persist(state);
  return {ok: true, count: incoming.length};
}
function resetForTests(raw){
  state = normalizeState(raw);
  persist(state);
}
const api = {NO_PROFILE, FIELDS: PROFILE_FIELDS.slice(), IMAGE_KEYS: IMAGE_KEYS.slice(), list, active, get, save, create, remove, setActive, peekNumber, consumeNumber, exportData, importData, normalizeProfile, normalizeState, emptyProfile, resetForTests};
root.EAProtocolProfiles = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
