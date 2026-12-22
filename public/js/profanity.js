// 暱稱規範與簡易髒話／不當詞彙過濾（前後端共用）

const BAD_WORDS = [
  '幹你', '幹林', '靠北', '靠腰', '靠盃', '機掰', '雞掰', '傻逼', '智障',
  '腦殘', '白痴', '白癡', '去死', '王八', '他媽', '你媽', '臭鮑', '破麻',
  '賤人', '婊子', '媽的', '草泥馬', '操你', '尻', '勃起', '做愛', '色情',
  'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy', 'cunt', 'nigger',
  'whore', 'slut', 'porn', 'sex', 'hitler', 'nazi'
];

// 計算可視字元（grapheme）數量，限制最多 4 個字
export function splitGraphemes(str) {
  const clean = String(str || '').trim().replace(/\s+/g, '');
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const seg = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' });
    return Array.from(seg.segment(clean), (s) => s.segment);
  }
  return Array.from(clean);
}

export function containsProfanity(text) {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/[\s_\-.*•·~`!@#$%^&()+=|\\/<>?,:;"'「」『』]/g, '');
  if (!normalized) return false;
  return BAD_WORDS.some((w) => normalized.includes(w));
}

export function sanitizeNickname(raw) {
  const chars = splitGraphemes(raw);
  if (chars.length === 0) {
    return { ok: false, reason: '請輸入 1～4 字短暱稱', value: '' };
  }
  if (chars.length > 4) {
    return { ok: false, reason: '短暱稱最多只能 4 個字喔（防止大螢幕名牌重疊）', value: chars.slice(0, 4).join('') };
  }
  const value = chars.join('');
  if (containsProfanity(value)) {
    return { ok: false, reason: '暱稱包含不當字詞，請換一個體面的名字', value: '' };
  }
  // 禁止純數字看起來像學號（保護隱私）
  if (/^\d{4,}$/.test(value)) {
    return { ok: false, reason: '請勿直接拿學號當暱稱（保護個人隱私）', value: '' };
  }
  return { ok: true, reason: '', value };
}

export function validateStudentId(raw) {
  const clean = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (clean.length < 4 || clean.length > 16) {
    return { ok: false, reason: '請輸入正確的學號（4～16 碼英數字）', value: '' };
  }
  if (!/^[A-Z0-9-]+$/.test(clean)) {
    return { ok: false, reason: '學號僅能包含英文字母、數字或連字號', value: '' };
  }
  return { ok: true, reason: '', value: clean };
}

export function maskStudentIdTail(studentId) {
  const s = String(studentId || '');
  if (s.length <= 2) return '**';
  return '••' + s.slice(-2);
}
