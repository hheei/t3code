const UNIVERSAL_FILLER_WORDS = [
  "uh",
  "uhm",
  "umm",
  "uhh",
  "uhhh",
  "ehh",
  "ehm",
  "ahm",
  "hmm",
  "hm",
  "mmm",
  "хм",
  "ммм",
] as const;

const LANGUAGE_FILLER_WORDS: Readonly<Record<string, readonly string[]>> = {
  en: ["um", "ah", "eh"],
  de: ["äh", "ähm"],
  fr: ["euh"],
  pl: ["yyy", "yyyy", "eee", "eeee"],
};

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const WORD_CHARACTER = "[\\p{L}\\p{M}\\p{N}_]";
const COMMA = ",，،、､";
const SPACE = "[^\\S\\r\\n]";
const AFTER_WORD = /(?<=[\p{L}\p{M}\p{N}\p{Sc}\p{So}_%#](?:[\p{Pe}\p{Pf}"'“‘«]*|\s»(?=[\s,])))/uy;
const AFTER_SENTENCE = /(?<=(?:^|[\r\n]|[\p{Sentence_Terminal}…][\p{Pe}\p{Pf}"'“‘«\s]*))/uy;
const FILLER_REGEX_CACHE_MAX = 64;
const fillerRegexCache = new Map<string, RegExp>();

function getFillerPattern(baseLanguage: string | undefined, cuePattern: string | undefined) {
  const key = `${baseLanguage ?? ""}\0${cuePattern ?? ""}`;
  let pattern = fillerRegexCache.get(key);
  if (!pattern) {
    const words = [
      ...UNIVERSAL_FILLER_WORDS,
      ...(baseLanguage ? (LANGUAGE_FILLER_WORDS[baseLanguage] ?? []) : []),
    ];
    const cue = `(?:${cuePattern || "(?!)"})(?!${WORD_CHARACTER})`;
    // A dot inside a name such as hmm.ai is not a sentence end.
    const filler = `(?!${cue})(?:${words.map(escapeRegex).join("|")})(?!\\.?${WORD_CHARACTER})`;
    const notCue = `(?!(?<!${WORD_CHARACTER})${cue})`;
    const comma = `${notCue}[${COMMA}]`;
    // An ASCII mark glued to what follows starts the next token: !important, :root, !=, :).
    const nextToken = `(?![!?:;]+\\.*[^\\s${COMMA}\\p{Terminal_Punctuation}\\p{Pe}\\p{Pf}"'“‘«…\\u2013\\u2014]|[:;]\\))`;
    // One full stop, or several marks such as "?!" and "...". French puts a space before "?".
    const ending = `(?:${SPACE}+(?!\\.))?(?:${notCue}${nextToken}(?![${COMMA}])[\\p{Terminal_Punctuation}…])+`;
    pattern = new RegExp(
      `(?<!${WORD_CHARACTER})(${cue})|(?<!${SPACE})((?:${SPACE}*${comma}){0,3}${SPACE}*)(?<!${WORD_CHARACTER})${filler}(?:(?:${comma}|${SPACE})+${filler})*(?:${comma})?(${ending}|\\s*$)?`,
      "giu",
    );
    if (fillerRegexCache.size >= FILLER_REGEX_CACHE_MAX) fillerRegexCache.clear();
    fillerRegexCache.set(key, pattern);
  }
  pattern.lastIndex = 0;
  return pattern;
}

// Deterministic Simplified-Chinese ASR disfluency cleaner, acronym merger, and conservative ITN.
// Protects valid AA/AABB/ABAB reduplications and fixed number idioms.

const HAN_CHAR_RE = /[\u4e00-\u9fff]/;
const CONTENT_CHAR_RE = /[\u4e00-\u9fffA-Za-z0-9]/g;
const CHINESE_BASE_LANGUAGES = new Set(["zh", "yue", "cmn", "auto"]);

const VALID_AA_WORDS = new Set([
  "看看",
  "试试",
  "谢谢",
  "慢慢",
  "好好",
  "刚刚",
  "常常",
  "明明",
  "往往",
  "哈哈",
  "呵呵",
  "嘿嘿",
  "嘻嘻",
  "人人",
  "天天",
  "悄悄",
  "渐渐",
  "默默",
  "满满",
  "轻轻",
  "紧紧",
  "远远",
  "深深",
  "小小",
  "大大",
  "长长",
  "短短",
  "高高",
  "低低",
  "快快",
  "早早",
  "晚晚",
  "多多",
  "少少",
  "老老",
  "稳稳",
  "妥妥",
  "准准",
  "齐齐",
  "纷纷",
  "条条",
  "件件",
  "句句",
  "步步",
  "层层",
  "种种",
  "处处",
  "年年",
  "月月",
  "日日",
  "时时",
  "分分",
  "秒秒",
  "家家",
  "户户",
  "个个",
  "次次",
  "回回",
  "阵阵",
  "片片",
  "声声",
  "点点",
  "想想",
  "聊聊",
  "说说",
  "听听",
  "走走",
  "坐坐",
  "问问",
  "找找",
  "算算",
  "换换",
  "改改",
  "写写",
  "读读",
  "练练",
  "玩玩",
  "转转",
  "动动",
  "摸摸",
  "碰碰",
  "拍拍",
  "拉拉",
  "推推",
  "切切",
  "擦擦",
  "洗洗",
  "吹吹",
  "摇摇",
  "笑笑",
  "哭哭",
  "闹闹",
  "猜猜",
  "查查",
  "测测",
  "比比",
  "画画",
  "记记",
  "背背",
  "念念",
  "等等",
  "微微",
  "略略",
  "稍稍",
  "仅仅",
  "偏偏",
  "恰恰",
  "单单",
  "统统",
  "通通",
  "区区",
  "堂堂",
  "隐隐",
  "爸爸",
  "妈妈",
  "哥哥",
  "姐姐",
  "弟弟",
  "妹妹",
  "爷爷",
  "奶奶",
  "叔叔",
  "阿姨",
  "宝宝",
  "娃娃",
  "太太",
  "公公",
  "婆婆",
  "舅舅",
  "姑姑",
  "伯伯",
  "嫂嫂",
  "星星",
  "泡泡",
  "狗狗",
  "猫猫",
  "熊熊",
  "兔兔",
  "饭饭",
  "水水",
  "草草",
  "花花",
  "头头",
  "方方",
  "圆圆",
  "扁扁",
  "尖尖",
  "白白",
  "黑黑",
  "红红",
  "绿绿",
  "蓝蓝",
  "黄黄",
  "亮亮",
  "暗暗",
  "干干",
  "湿湿",
  "热热",
  "冷冷",
  "凉凉",
  "冰冰",
  "酸酸",
  "苦苦",
  "辣辣",
  "咸咸",
  "香香",
  "臭臭",
  "软软",
  "硬硬",
  "滑滑",
  "粗粗",
  "细细",
  "厚厚",
  "薄薄",
  "重重",
  "宽宽",
  "窄窄",
  "松松",
  "空空",
  "平平",
  "直直",
  "弯弯",
  "正正",
  "歪歪",
  "毛毛",
  "甜甜",
  "暖暖",
  "叠叠",
  "嗡嗡",
  "咚咚",
  "哗哗",
  "沙沙",
  "呼呼",
  "哼哼",
  "实实",
  "真真",
  "假假",
]);

const VALID_ABAB_WORDS = new Set([
  "研究研究",
  "讨论讨论",
  "商量商量",
  "考虑考虑",
  "休息休息",
  "收拾收拾",
  "打听打听",
  "活动活动",
  "锻炼锻炼",
  "认识认识",
  "了解了解",
  "体验体验",
  "感受感受",
  "欣赏欣赏",
  "参观参观",
  "品尝品尝",
  "介绍介绍",
  "分享分享",
  "沟通沟通",
  "交流交流",
  "核对核对",
  "确认确认",
  "检查检查",
  "测试测试",
  "整理整理",
  "思考思考",
  "学习学习",
  "练习练习",
  "准备准备",
  "安排安排",
  "处理处理",
  "解决解决",
  "放松放松",
  "清醒清醒",
  "冷静冷静",
  "开心开心",
  "高兴高兴",
  "热闹热闹",
  "庆祝庆祝",
  "对比对比",
  "分析分析",
  "观察观察",
  "体会体会",
  "琢磨琢磨",
  "打扫打扫",
  "清理清理",
]);

const STUTTER_SINGLE_CHARS = new Set(
  "我你他她它这那哪谁就还是不没有都在把被给让跟和或但因所如虽而且零住三全啊呃额嗯哦噢诶誒欸唉",
);
const LAUGH_CHARS = new Set(["哈", "呵", "嘿", "嘻"]);
const DUI_PROTECT_RE = /^对对(?:联|碰|子)/;

const REPEAT_COLLAPSE_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  "没问题",
  "对对对",
  "不对",
  "不是",
  "没有",
  "对了",
  "是的",
  "好的",
  "可以",
  "然后",
  "就是",
  "那个",
  "这个",
  "所以",
  "因为",
  "但是",
  "其实",
  "反正",
  "对",
].map((word) => {
  if (word === "对") {
    return [/对(?:[\s，,、]+对)+(?![联碰子])/g, "对"] as const;
  }
  const escaped = escapeRegex(word);
  return [new RegExp(`${escaped}(?:[\\s，,、…]*${escaped})+`, "g"), word] as const;
});

const PAUSE_GUARDED_FILLERS = [
  "相当于说",
  "怎么说呢",
  "怎么说",
  "就是说",
  "所以说",
  "然后呢",
  "那个",
] as const;

const BRACKET_TOK_RE = /<\|?[^<>]*\|?>/g;
const EN_REPEAT_LOOP_RE = /(\b[\w']+\b(?:[,，\s]+))\1{4,}/gi;
const CJK_REPEAT_LOOP_RE = /([\u4e00-\u9fff]{1,6})\1{4,}/g;
const INTRA_CJK_SPACE_RE = /(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g;

const PUNCT_3PLUS_RE = /([\u4e00-\u9fff]{1,4})(?:[，、,\s….-]{0,3}\1){2,}/g;
const PREFIX_STUTTER_PUNCT_RE = /([\u4e00-\u9fff])[、…]+(\1[\u4e00-\u9fff])/g;
const PAUSE_2REP_RE = /([\u4e00-\u9fff]{1,5})(?:[、…]+|\s+)(\1)/g;
const COMMA_PHRASE_2REP_RE = /([\u4e00-\u9fff]{2,6})[，,]\s*\1/g;
const COMMA_CHAR_2REP_RE = /([对这那我你他她它就是嗯啊呃额哦噢诶誒欸好行])[，,]\s*\1(?![联碰子])/g;
const ADJ_PHRASE_2REP_RE = /([\u4e00-\u9fff]{2,6})\1/g;
const ADJ_CHAR_2REP_RE = /([\u4e00-\u9fff])\1/g;
const DUILE_DUI_RE = /对了[，、,\s]*对(?=[。！？!?,，\s]|$)/g;

const PAUSE_FILLER_LEAD_RE = new RegExp(
  `(^|[，。！？、；：!?;:…\\s])(?:${PAUSE_GUARDED_FILLERS.map(escapeRegex).join("|")})[，、,…]+`,
  "g",
);
const INLINE_ER_RE = /(?:[，、,]\s*)?[呃额诶誒欸]+(?:\s*[，、,])?/g;
const MID_FILLER_BRACKET_RE = /([，、,])\s*(?:嗯|啊|呃|额|诶|誒|欸|哦|噢)+[，、,]/g;
const LEAD_FILLER_RE = /^(?:[嗯啊呃额诶誒欸唉]+[，、,!！….\s]+)+/;
const STUTTER_FILLER_CHAIN_RE = /[嗯啊呃额哦噢诶誒欸]{2,}[！!？?，,。.]?/g;
const EN_FILLER_IN_ZH_RE = /(?:^|(?<=[\s，。、,!?]))(?:um|uh|erm|hmm|uhh|ehm)\b[，,]?\s*/gi;

const DUP_PUNCT_RE = /([，、,；;：:])\s*[，、,；;：:]+/g;
const PUNCT_BEFORE_END_RE = /[，、,]\s*([。！？!?])/g;
const LEAD_ORPHAN_PUNCT_RE = /^[，、,；;：:\s]+/;

// CapsWriter-Offline acronym merge & CJK-Latin spacing
const EN_IN_ZH_PATTERN =
  /([\u4e00-\u9fff])?([a-z0-9+#][a-z0-9\s'.,!+#/_:@%&?-]*[a-z0-9+#%]|[a-z0-9])([\u4e00-\u9fff])?/gi;

function mergeSpelledParts(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  if (words.every((w) => (w.length === 1 && /^[A-Z]$/.test(w)) || /^\d+$/.test(w))) {
    if (words.length === 2 && words[0] === "I" && /^\d+$/.test(words[1] ?? "")) {
      return words.join(" ");
    }
    if (words.some((w) => /[A-Z]/.test(w))) {
      return words.join("");
    }
  }
  const first = words[0];
  const second = words[1];
  if (
    words.length === 2 &&
    first !== undefined &&
    second !== undefined &&
    first.length === 1 &&
    /^[A-Z]$/.test(first) &&
    first !== "I" &&
    first !== "A" &&
    second.length >= 2 &&
    /^[A-Z]/.test(second) &&
    /\d/.test(second)
  ) {
    return `${first}${second}`;
  }
  return words.join(" ");
}

function adjustCjkLatinSpace(text: string): string {
  if (!text || !/[A-Za-z0-9]/.test(text)) return text;
  let out = text;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = out.replace(
      EN_IN_ZH_PATTERN,
      (_match, leftRaw: string | undefined, raw: string, rightRaw: string | undefined) => {
        let left = leftRaw ?? "";
        let right = rightRaw ?? "";
        const center = mergeSpelledParts(raw.trim().split(/\s+/).filter(Boolean));
        const hasAlpha = /[A-Za-z]/.test(center);
        if (left && hasAlpha) left += " ";
        if (right && hasAlpha) right = ` ${right}`;
        return `${left}${center}${right}`;
      },
    );
    if (next === out) break;
    out = next;
  }
  return out;
}

// Conservative Chinese numeral ITN (idiom-protected)
const ZH_DIGITS: Readonly<Record<string, number>> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};
const ZH_SEQ_DIGITS: Readonly<Record<string, string>> = {
  零: "0",
  〇: "0",
  一: "1",
  二: "2",
  三: "3",
  四: "4",
  五: "5",
  六: "6",
  七: "7",
  八: "8",
  九: "9",
  幺: "1",
};
const ZH_SMALL_UNITS: Readonly<Record<string, number>> = { 十: 10, 百: 100, 千: 1000 };

const FIXED_NUM_WORDS = [
  "一定",
  "一般",
  "一起",
  "一下",
  "一直",
  "一样",
  "一些",
  "一切",
  "一致",
  "一旦",
  "一共",
  "一会",
  "一会儿",
  "一下子",
  "一点儿",
  "一点点",
  "一辈子",
  "一瞬间",
  "一块儿",
  "一部分",
  "一系列",
  "一时间",
  "一团糟",
  "一个人",
  "一家人",
  "进一步",
  "下一步",
  "上一步",
  "退一步",
  "让一步",
  "下一个",
  "上一个",
  "前一个",
  "后一个",
  "万一",
  "统一",
  "零散",
  "零碎",
  "第一时间",
  "第三方",
  "第一手",
  "第一线",
  "一模一样",
  "一心一意",
  "一生一世",
  "一举两得",
  "一分为二",
  "一清二楚",
  "一干二净",
  "一五一十",
  "一劳永逸",
  "一目了然",
  "一视同仁",
  "一无所有",
  "一塌糊涂",
  "一如既往",
  "独一无二",
  "数一数二",
  "略知一二",
  "百里挑一",
  "万无一失",
  "九牛一毛",
  "十有八九",
  "八九不离十",
  "十拿九稳",
  "十全十美",
  "三心二意",
  "三言两语",
  "乱七八糟",
  "七上八下",
  "四面八方",
  "四舍五入",
  "五花八门",
  "千方百计",
  "成千上万",
  "千真万确",
  "二百五",
] as const;

const PERCENT_RE = /百分之([零〇一二两三四五六七八九十百千万点]+)/g;
const DECIMAL_RE = /([零〇一二两三四五六七八九十百千]+)点([零〇一二三四五六七八九]+)/g;
const SANDWICH_ALPHA_NUM_RE =
  /\b([A-Za-z])\s*([零〇一二三四五六七八九])\s*([A-Za-z][A-Za-z0-9_-]*)\b/g;
const ALPHA_NUM_RE =
  /\b([A-Za-z]{2,12})\s*([一二三四五六七八九十])(?![个位名次遍件条种层步年天月点])/g;
const MEAS_NUM_RE =
  /(?<![第周星期])([一二两三四五六七八九]?[十百千][零〇一二两三四五六七八九十百千]*)(度|米|厘米|毫米|公里|千米|克|千克|公斤|斤|吨|升|毫升|秒|分钟|小时|岁|元|块|万|亿|倍|帧|赫兹|瓦|伏|安|字节|兆)/g;

function parseZhInt(sec: string): number | undefined {
  if (!sec || sec === "二百五") return undefined;
  if (sec.length === 1) {
    if (sec in ZH_DIGITS) return ZH_DIGITS[sec];
    return sec === "十" ? 10 : undefined;
  }
  let total = 0;
  let cur: number | undefined;
  let hasUnit = false;
  let lastUnit: number | undefined;
  let zeroAfterUnit = false;
  for (const ch of sec) {
    if (ch in ZH_DIGITS) {
      const d = ZH_DIGITS[ch]!;
      if (d === 0) {
        if (cur !== undefined && cur !== 0) return undefined;
        cur = 0;
        if (hasUnit) zeroAfterUnit = true;
        continue;
      }
      if (cur !== undefined && cur !== 0) return undefined;
      cur = d;
    } else if (ch in ZH_SMALL_UNITS) {
      const u = ZH_SMALL_UNITS[ch]!;
      if (lastUnit !== undefined && u >= lastUnit) return undefined;
      hasUnit = true;
      if (cur === undefined) {
        if (u === 10 && total === 0) {
          total += 10;
        } else {
          return undefined;
        }
      } else if (cur === 0) {
        return undefined;
      } else {
        total += cur * u;
      }
      cur = undefined;
      lastUnit = u;
      zeroAfterUnit = false;
    } else {
      return undefined;
    }
  }
  if (cur === 0) return sec.length === 1 ? 0 : undefined;
  if (cur !== undefined) {
    if (hasUnit && !zeroAfterUnit && (lastUnit === 100 || lastUnit === 1000)) {
      total += cur * (lastUnit / 10);
    } else {
      total += cur;
    }
  }
  return hasUnit ? total : undefined;
}

function buildProtectedMask(text: string): boolean[] {
  const prot = new Array<boolean>(text.length).fill(false);
  for (const word of FIXED_NUM_WORDS) {
    let start = 0;
    let idx = text.indexOf(word, start);
    while (idx !== -1) {
      for (let k = idx; k < idx + word.length; k += 1) {
        prot[k] = true;
      }
      start = idx + 1;
      idx = text.indexOf(word, start);
    }
  }
  return prot;
}

function isProtectedRange(prot: readonly boolean[], start: number, end: number): boolean {
  const from = Math.max(0, start);
  const to = Math.min(prot.length, end);
  for (let k = from; k < to; k += 1) {
    if (prot[k]) return true;
  }
  return false;
}

function convertChineseNumerals(text: string): string {
  if (!text) return text;
  let out = text;

  const pctProt = buildProtectedMask(out);
  out = out.replace(PERCENT_RE, (match, body: string, offset: number) => {
    if (isProtectedRange(pctProt, offset, offset + match.length)) return match;
    const dotIdx = body.indexOf("点");
    if (dotIdx !== -1) {
      const iv = parseZhInt(body.slice(0, dotIdx));
      const fp = body.slice(dotIdx + 1);
      if (iv !== undefined && fp.length > 0 && [...fp].every((c) => c in ZH_SEQ_DIGITS)) {
        return `${iv}.${[...fp].map((c) => ZH_SEQ_DIGITS[c]).join("")}%`;
      }
      return match;
    }
    const iv = parseZhInt(body);
    return iv !== undefined ? `${iv}%` : match;
  });

  const decProt = buildProtectedMask(out);
  out = out.replace(DECIMAL_RE, (match, ip: string, fp: string, offset: number) => {
    if (isProtectedRange(decProt, offset, offset + match.length)) return match;
    const iv = parseZhInt(ip);
    if (iv !== undefined && [...fp].every((c) => c in ZH_SEQ_DIGITS)) {
      return `${iv}.${[...fp].map((c) => ZH_SEQ_DIGITS[c]).join("")}`;
    }
    return match;
  });

  out = out.replace(
    SANDWICH_ALPHA_NUM_RE,
    (match, left: string, digitCh: string, right: string) => {
      if (left === "I") return match;
      const digit = ZH_SEQ_DIGITS[digitCh];
      return digit !== undefined ? `${left}${digit}${right}` : match;
    },
  );

  out = out.replace(ALPHA_NUM_RE, (match, word: string, numCh: string) => {
    const val = parseZhInt(numCh);
    return val !== undefined ? `${word} ${val}` : match;
  });

  const measProt = buildProtectedMask(out);
  out = out.replace(MEAS_NUM_RE, (match, numStr: string, unit: string, offset: number) => {
    if (isProtectedRange(measProt, offset, offset + match.length)) return match;
    const iv = parseZhInt(numStr);
    if (iv === undefined || iv < 10) return match;
    return `${iv}${unit}`;
  });

  return out;
}

function countContentChars(text: string): number {
  return text.match(CONTENT_CHAR_RE)?.length ?? 0;
}

function isHanChar(ch: string | undefined): boolean {
  return ch !== undefined && ch >= "\u4e00" && ch <= "\u9fff";
}

function cleanDisfluenciesZhHans(text: string): string {
  if (!text) return "";
  let s = text.trim().replace(INTRA_CJK_SPACE_RE, "");

  // 1) Collapse 3+ repeats (punctuated or unpunctuated), preserving laughter ("哈哈").
  s = s.replace(PUNCT_3PLUS_RE, (_match, tok: string) =>
    tok.length === 1 && LAUGH_CHARS.has(tok) ? `${tok}${tok}` : tok,
  );

  // 2) Collapse stuttered single-char prefix across pause marks ("现、现在" -> "现在").
  s = s.replace(PREFIX_STUTTER_PUNCT_RE, "$2");

  // 3) Collapse 2-repeats separated by pause marks / ellipsis / whitespace ("这、这" -> "这").
  s = s.replace(PAUSE_2REP_RE, (match, tok: string) =>
    tok.length === 2 && VALID_ABAB_WORDS.has(`${tok}${tok}`) ? match : tok,
  );

  // 4) Collapse repeated backchannel words across comma/pause marks.
  for (const [pattern, replacement] of REPEAT_COLLAPSE_PATTERNS) {
    s = s.replace(pattern, replacement);
  }

  // 5) Collapse 2-repeats across comma.
  s = s.replace(COMMA_PHRASE_2REP_RE, (match, tok: string) =>
    VALID_ABAB_WORDS.has(`${tok}${tok}`) ? match : tok,
  );
  s = s.replace(COMMA_CHAR_2REP_RE, "$1");

  // 6) Collapse adjacent 2-6 char phrase repeats (protecting ABAB) and "对了对" -> "对了".
  s = s.replace(ADJ_PHRASE_2REP_RE, (full, tok: string) =>
    VALID_ABAB_WORDS.has(full) ? full : tok,
  );
  s = s.replace(DUILE_DUI_RE, "对了");

  // 7) Collapse unpunctuated 1-char stutter AA (protecting VALID_AA_WORDS, AABB, 对对联/碰/子).
  s = s.replace(ADJ_CHAR_2REP_RE, (pair, ch: string, offset: number, full: string) => {
    if (VALID_AA_WORDS.has(pair) || !STUTTER_SINGLE_CHARS.has(ch)) return pair;
    const end = offset + pair.length;
    if (end + 1 < full.length && full[end] === full[end + 1] && isHanChar(full[end])) {
      return pair;
    }
    if (offset >= 2 && full[offset - 2] === full[offset - 1] && isHanChar(full[offset - 1])) {
      return pair;
    }
    if (ch === "对" && DUI_PROTECT_RE.test(full.slice(offset, offset + 3))) {
      return pair;
    }
    return ch;
  });

  // 8) Pause-guarded multi-char fillers ("那个，我们..." -> "我们...", preserving "那个方案").
  const candPf = s.replace(PAUSE_FILLER_LEAD_RE, "$1");
  if (countContentChars(candPf) >= 4) s = candPf;

  // 9) Pure hesitation fillers (呃/额, mid-sentence bracketed fillers, leading fillers, bursts, English fillers).
  const candEr = s.replace(INLINE_ER_RE, (seg) =>
    seg.startsWith("，") ||
    seg.startsWith("、") ||
    seg.startsWith(",") ||
    seg.endsWith("，") ||
    seg.endsWith("、") ||
    seg.endsWith(",")
      ? "，"
      : "",
  );
  if (countContentChars(candEr) >= 2) s = candEr;
  s = s.replace(MID_FILLER_BRACKET_RE, "$1");

  const leadMatch = LEAD_FILLER_RE.exec(s);
  if (leadMatch) {
    const rest = s.slice(leadMatch[0].length).trim();
    if (countContentChars(rest) >= 4) s = rest;
  }

  s = s.replace(STUTTER_FILLER_CHAIN_RE, (match) => (s.length - match.length >= 6 ? "" : match));
  s = s.replace(EN_FILLER_IN_ZH_RE, "");
  s = s.replace(INTRA_CJK_SPACE_RE, "");

  // 10) Punctuation hygiene.
  s = s.replace(DUP_PUNCT_RE, "$1");
  s = s.replace(PUNCT_BEFORE_END_RE, "$1");
  s = s.replace(LEAD_ORPHAN_PUNCT_RE, "");
  return s.replace(/[ \t]{2,}/g, " ").trim();
}

export function cleanChineseAsrText(text: string): string {
  if (!text) return "";
  let out = text
    .replace(BRACKET_TOK_RE, "")
    .replace(/[ \t\u3000]+/g, " ")
    .trim();
  if (!out) return "";

  const enWords = out.toLowerCase().match(/[a-z0-9']+/g) ?? [];
  if (enWords.length >= 8 && new Set(enWords).size / enWords.length < 0.25) {
    return "";
  }
  out = out
    .replace(EN_REPEAT_LOOP_RE, "$1")
    .replace(CJK_REPEAT_LOOP_RE, (_match, tok: string) =>
      tok.length === 1 && LAUGH_CHARS.has(tok) ? `${tok}${tok}` : tok,
    );
  out = cleanDisfluenciesZhHans(out);
  out = convertChineseNumerals(out);
  out = adjustCjkLatinSpace(out);
  return out.trim();
}

function cleanChinesePreservingCue(text: string, cuePattern: string | undefined): string {
  if (!cuePattern) return cleanChineseAsrText(text);
  const placeholders: string[] = [];
  const cueRe = HAN_CHAR_RE.test(cuePattern)
    ? new RegExp(`(${cuePattern})`, "gu")
    : new RegExp(`(?<![A-Za-z0-9_])(${cuePattern})(?![A-Za-z0-9_])`, "giu");
  const protectedText = text.replace(cueRe, (match) => {
    const token = `\uE000${placeholders.length}\uE001`;
    placeholders.push(match);
    return token;
  });
  const cleaned = cleanChineseAsrText(protectedText);
  return cleaned.replace(
    /\uE000(\d+)\uE001/g,
    (_m, idx: string) => placeholders[Number(idx)] ?? "",
  );
}

export function removeSpeechFillerWords(
  text: string,
  language?: string,
  correctionCue?: string,
): string {
  const baseLanguage = language?.split(/[-_]/, 1)[0]?.toLowerCase();
  const cuePattern = correctionCue?.trim().split(/\s+/).map(escapeRegex).join("\\s+");
  const pattern = getFillerPattern(baseLanguage, cuePattern);
  let filtered = text.replace(
    pattern,
    (match, cue: string | undefined, separator: string, ending = "", at: number) => {
      if (cue) return cue;
      if (!ending && at + match.length < text.length) return separator;
      AFTER_WORD.lastIndex = AFTER_SENTENCE.lastIndex = at;
      const afterWord = AFTER_WORD.test(text);
      // The period before a comma ends an abbreviation (etc., uh?), not the sentence.
      const afterComma = /\S/.test(separator);
      const ownsEnding =
        !afterComma && AFTER_SENTENCE.test(text)
          ? !/…|\.\./.test(ending)
          : /^[.。．｡।۔]$/.test(ending);
      if (!afterWord && ownsEnding) return "";
      return afterWord || afterComma ? ending : separator + ending;
    },
  );
  if ((!baseLanguage || CHINESE_BASE_LANGUAGES.has(baseLanguage)) && HAN_CHAR_RE.test(filtered)) {
    filtered = cleanChinesePreservingCue(filtered, cuePattern);
  }
  return filtered
    .replace(/[^\S\r\n]{2,}/g, " ")
    .replace(/[^\S\r\n]*([\r\n])[^\S\r\n]*/g, "$1")
    .trim();
}
