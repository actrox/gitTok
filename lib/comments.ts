export const MAX_COMMENT_LENGTH = 280;

// A deliberately small, device-local blocklist. It is a basic profanity filter,
// not a full content-moderation system.
const BANNED_CJK = [
  "傻逼", "傻比", "煞笔", "沙比", "傻x", "脑残", "智障", "弱智", "废物", "妈的", "他妈",
  "你妈", "你麻痹", "操你", "草泥马", "日你", "狗日", "尼玛", "去死", "混蛋", "王八蛋",
  "贱人", "婊子", "妓女", "卖淫", "招嫖", "约炮", "裸聊", "强奸", "杀人", "自杀", "毒品",
  "冰毒", "赌博", "色情", "精液", "阴茎", "阴道", "滚蛋", "装逼",
];

const BANNED_LATIN = [
  "fuck", "fucks", "fucked", "fucker", "shit", "shitty", "bitch", "bitches", "asshole",
  "bastard", "dick", "cunt", "motherfucker", "nigger", "nigga", "retard", "whore", "slut",
  "porn", "rape", "kys", "nmsl", "cnm", "tmd", "nmd",
];

const LEET_MAP: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s",
};

function normalize(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g, "");
}

function compact(text: string): string {
  return normalize(text).replace(/[\s\p{P}\p{S}]+/gu, "");
}

function latinTokens(text: string): string[] {
  return normalize(text)
    .replace(/[013457@$]/g, (char) => LEET_MAP[char] ?? char)
    .split(/[^a-z]+/)
    .filter(Boolean);
}

export type CommentCheck =
  | { ok: true; text: string }
  | { ok: false; reason: string };

/** Validate and normalize a comment before it is stored or posted. */
export function checkComment(raw: string): CommentCheck {
  const text = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();

  if (!text) return { ok: false, reason: "先写点什么再发吧。" };
  if (text.length > MAX_COMMENT_LENGTH) {
    return { ok: false, reason: `评论最多 ${MAX_COMMENT_LENGTH} 个字符。` };
  }

  const compactText = compact(text);
  if (BANNED_CJK.some((word) => compactText.includes(word))) {
    return { ok: false, reason: "评论包含不合适的词，请修改后再发送。" };
  }

  const tokens = new Set(latinTokens(text));
  if (BANNED_LATIN.some((word) => tokens.has(word))) {
    return { ok: false, reason: "评论包含不合适的词，请修改后再发送。" };
  }

  return { ok: true, text };
}
