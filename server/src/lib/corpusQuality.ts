export type QualityReason =
  | 'off_topic_crypto'
  | 'pseudoscience_lifestyle'
  | 'sci_fi_entertainment'
  | 'spam_clickbait'
  | 'low_effort_shorts'
  | 'youtube_low_views'
  | 'not_quantum_tech'
  | 'duplicate_title'

export interface QualitySourceFields {
  id?: number
  platform?: string | null
  url?: string | null
  title?: string | null
  raw_text?: string | null
  channel_title?: string | null
  view_count?: number | null
  like_count?: number | null
  comment_count?: number | null
  relevance_confidence?: number | null
  is_quantum_tech?: number | null
  is_thailand_related?: number | null
  fetched_at?: string | null
  published_year?: number | null
  rejection_reason?: string | null
}

export interface QualityAssessment {
  accepted: boolean
  reasons: QualityReason[]
  primaryReason: QualityReason | null
  rejectionReason: string | null
}

export type CredibilityTier = 1 | 2 | 3
export type CredibilityTierKey = 'institutional' | 'verified_media' | 'community'

export interface CredibilityClassification {
  tier: CredibilityTier
  tierKey: CredibilityTierKey
  reason: string
}

export const MIN_PUBLIC_CONFIDENCE = 0.7
export const MIN_AI_CONFIDENCE = 0.75
export const MIN_YOUTUBE_VIEWS = 1000
export const HEURISTIC_FALLBACK_CONFIDENCE = 0.45

export const INSTITUTIONAL_DOMAINS = [
  '.ac.th',
  '.edu',
  '.go.th',
  '.or.th',
  'arxiv.org',
  'ieee.org',
  'nature.com',
  'aps.org',
  'sciencedirect.com',
  'springer.com',
  'openalex.org',
  'nist.gov',
  'ibm.com',
  'research.google',
  'sq2.chula.ac.th',
] as const

export const VERIFIED_MEDIA_DOMAINS = [
  'blognone.com',
  'techsauce.co',
  'thaipbs.or.th',
  'tnnthailand.com',
  'thestandard.co',
  'matichon.co.th',
  'prachachat.net',
  'reuters.com',
  'bloomberg.com',
  'nikkei.com',
  'bbc.com',
  'theguardian.com',
] as const

export const YOUTUBE_ALLOWLIST_RE =
  /(?:university|มหาวิทยาลัย|สถาบัน|วิทยาลัย|\bschool\b|\bcollege\b|\bacademy\b|institute|laborator(?:y|ies)|\bresearch\b|วิทยาศาสตร์|ฟิสิกส์|\bnsm\b|nsmthailand|nstda|\bnst\b|chula|จุฬา|มทส|\brmut|ราชมงคล|thai pbs|ไทยพีบีเอส|\btnn\b|tnnthailand|ch7hd|ช่อง\s*7|techsauce|beartai|bt brief|the secret sauce|the\s*standard|thestandard|if channel|set thailand|quantum technology foundation|thailand national cyber academy|techtalk thai|\baiat\b|\bnongkem\b|one to many|the projectile|curiosity channel|sarakadee|สมาคมโปรแกรมเมอร์ไทย|thepa|\bswu\b|matichon|prachachat|blognone|reuters|\bbbc\b|\bcnn\b|bloomberg|nikkei|guardian|associated press|ieee|nature|arxiv|siam\s*quantum|siamquantum|\bmit\b|stanford|harvard|oxford|cambridge|\bibm\b|google quantum|\bnist\b)/iu

export const INSTITUTIONAL_CHANNEL_RE =
  /(?:university|มหาวิทยาลัย|สถาบัน|วิทยาลัย|\bschool\b|\bcollege\b|\bacademy\b|institute|laborator(?:y|ies)|\bresearch\b|วิทยาศาสตร์|ฟิสิกส์|\bnsm\b|nsmthailand|nstda|\bnst\b|chula|จุฬา|มทส|\brmut|ราชมงคล|quantum technology foundation|thailand national cyber academy|siam\s*quantum|siamquantum|\bswu\b|\bieee\b|\barxiv\b|\bmit\b|stanford|harvard|oxford|cambridge|\bibm\b|google quantum|\bnist\b)/iu

const CRYPTO_RE =
  /(?:\bbitcoin\b|\bbtc\b|\bethereum\b|\bsatoshi\b|\bcrypto(?:currency)?\b|\baltcoin\b|\bbinance\b|\bbitkub\b|\bcoinbase\b|\bblockchain\b|\bweb3\b|\bnft\b|\bdefi\b|\bstablecoin\b|\bairdrop\b|\bhodl\b|\bmining\b|\bminer\b|บิตคอยน์|บิตคอย|คริปโต|คริปโตเคอเรนซี|สกุลเงินดิจิทัล|ขุดเหมือง|กระเป๋าเงินดิจิทัล|เหรียญดิจิทัล|binance|bitkub)/iu

const POST_QUANTUM_RESEARCH_RE =
  /(?:\bnist\b|\bfips\s*(?:203|204|205)\b|\bml-kem\b|\bml-dsa\b|\bslh-dsa\b|\bkyber\b|\bdilithium\b|\bfalcon\b|\bsphincs\+?\b|post[- ]?quantum|quantum[- ]?(?:resistant|safe)|lattice[- ]?based(?:\s+cryptography)?|การเข้ารหัสหลังควอนตัม|การเข้ารหัสต้านควอนตัม|มาตรฐานการเข้ารหัสหลังควอนตัม)/iu

const PSEUDOSCIENCE_RE =
  /(?:quantum\s*(?:coffee|healing|wellness|manifest\w*|abundance|frequency|energ(?:y|ies)\s+(?:healing|field|frequency|of\s+abundance)|mystic\w*|spirit\w*|consciousness|love|wealth|success|therapy|medicine|water|diet|nutrition)|quantum\s+leap\s+(?:spiritual|เชิงจิต)|law\s+of\s+attraction|law\s+of\s+abundance|quantum\s+manifestation|manifest(?:ation|ing)?\s+(?:wealth|abundance|desire|reality|money|success)|abundance\s+coaching|quantum\s+abundance|\bchakra\w*\b|\breiki\b|energy\s+healing|vibrational?\s+(?:energy|frequency|shift)|frequency\s+you\s+emit|\bself[- ]?help\b|\bchosen\s+one\b|universe\s+(?:calls?|sent|chooses?)|afterlife|reincarnation|past\s+life|quantum\s+mysticism|กาแฟ(?:ควอนตัม|\s*quantum)?|ชาควอนตัม|ชาเขียว|ชาดำ|ชาสมุนไพร|ชาเย็น|(?:กาแฟ|อาหารเสริม|สมุนไพร|เครื่องดื่ม|น้ำดื่ม|รักษาโรค|รักษามะเร็ง|บำบัด|เยียวยา|สุขภาพ|ลดน้ำหนัก|ผิวสวย).{0,25}(?:ควอนตัม|quantum)|(?:ควอนตัม|quantum).{0,25}(?:กาแฟ|ชาควอนตัม|ชาเขียว|ชาดำ|อาหารเสริม|สมุนไพร|เครื่องดื่ม|น้ำดื่ม|รักษาโรค|รักษามะเร็ง|มะเร็ง|บำบัด|เยียวยา|สุขภาพ|ลดน้ำหนัก|ผิวสวย|สมาธิ|พลังชีวิต)|พลัง(?:งาน)?(?:แห่ง)?จักรวาล|กฎแรงดึงดูด|แรงดึงดูด(?:ความมั่งคั่ง|เงิน|โชค|ชีวิต|จักรวาล)|คลื่นความถี่|ความถี่ชีวิต|สั่นสะเทือน|ย้ายจิต|ย้ายคลื่น|แฮกชีวิต|แฮ็กชีวิต|แฮกสมอง|แฮ็กสมอง|กฎแห่ง(?:กรรม|ชีวิต|ความสำเร็จ|ทรัพย์|ดึงดูด|จักรวาล)|กฎแห่งการ|เวรกรรม|ล้างกรรม|ผลกรรม|บาปกรรม|ทำกรรม|กรรมชั่ว|กรรมดี|ใช้กรรม|หนีกรรม|ดูดวง|ดวงชะตา|ทำนายดวง|ไพ่ทาโรต์|โหราศาสตร์|หวย|เลขเด็ด|โชคลาภ|ลอตเตอรี่|ผู้ถูกเลือก|จักรวาล(?:เรียก|ส่ง|เลือก)|ปาฏิหาริย์|อิทธิฤทธิ์|ปลุกเสก|เครื่องราง|\bamulet\b|ธรรมะ|พุทธศาสตร์|พุทธศาส(?:น์|นา)|พระเจ้า|หลวงปู่|หลวงตา|พระสงฆ์|ศาสนา|จิตวิญญาณ|วิญญาณ|สมาธิ|ภาวนา|ฌาน|เวียนว่าย|ตายแล้ว|ชีวิตหลังความตาย|ชาติหน้า|ภพหน้า|สมองควอนตัม|คลื่นสมอง|พลังจิต|จิตใต้สำนึก|ความลับของจักรวาล|ความจริงอันน่าทึ่ง|มนุษย์เสือก|แหกทุกกฎ|อนุภาคกลายพันธุ์|สู่ร่างเศรษฐี|เทคนิคย้าย|พลังแห่งการ|พลังงานชีวิต|กฎแห่งการปล่อยวาง|การรักตัวเอง|Цигун|энергия|قانون الجذب|الطاقة|量子医学|量子咖啡|양자\s*(?:치료|명상|커피)|영적|명상|치유)/iu

const SCIFI_ENTERTAINMENT_RE =
  /(?:พหุภพ|\bmultiverse\b|หลายจักรวาล|วาร์ป|\bwarp\s*drive\b|\balcubierre\b|ประตูมิติ|ข้ามมิติ|ต่างมิติ|\btime\s*travel\b|ย้อนเวลา|sci[- ]?fi|science\s*fiction|entertainment|บันเทิง|ภาพยนตร์|หนังตะลุง|อนิเมะ|การ์ตูน|มังงะ|เว็บตูน|\bwebtoon\b|\banime\b|\bmanga\b|\bmovie\b|gaming|gameplay|XenoFeels|Dark spoil|SoloKrub|Bot Niyay|นิยาย|เรื่องเล่า|นอนฟังจักรวาล|นั่งฟังจักรวาล|The Matrix|Jumper)/iu

const SCIFI_SPECULATIVE_RE = /(?:\bwormhole\b|รูหนอน|\bportal\b)/iu
const SCIFI_SPECULATIVE_CONTEXT_RE =
  /(?:movie|film|trailer|episode|anime|manga|cartoon|entertainment|game|gaming|fantasy|adventure|story|เรื่องเล่า|นิยาย|การ์ตูน|อนิเมะ|บันเทิง|หนัง|ชม|ฟัง|นอนฟัง|นั่งฟัง|รีวิว|review|XenoFeels|Dark spoil|SoloKrub)/iu

const SPAM_CLICKBAIT_RE =
  /(?:#(?:viral|fyp|foryou|trending|ad|sponsored|promo|giveaway|crypto|bitcoin|binance|bitkub|pgslot|slot|casino|gambling|หวย|ดูดวง)\b|ดูดวง|หวย|เลขเด็ด|โชคลาภ|เสี่ยงโชค|pgslot|สล็อต|คาสิโน|บาคาร่า|เว็บพนัน|พนัน|เดิมพัน|แจกฟรี|ฟรีเครดิต|โปรโมชั่น|ลดราคา|ขายของ|ลิงก์ในไบโอ|กดลิงก์|สมัครเลย|กดติดตาม|ติดตามชม|ติดตามได้เลย|subscribe|giveaway|promo code|casino|slot machine|gambling|betting|forex|binary option|airdrop|pump and dump|\baffiliate\b|\bsponsor(?:ed)?\b|โฆษณา|คุณไม่มีทางเชื่อ|สุดสยอง|ห้ามพลาด|คลิกเลย|มนุษย์เสือก|แหกทุกกฎ|กลายพันธุ์|สยอง|สยิว|สะพรึง|shocking|unbelievable|you won't believe|insane|game over|exposed|secret revealed|\bobsess(?:ed)?\b|(?:แฮก|แฮ็ก)(?:ได้)?\s*ใน\s*(?:\d+|[๐-๙]+|[xX]+)\s*(?:วินาที|นาที)|hack(?:s|ed)?\s+(?:in|within)\s+(?:\d+|[xX]+)\s+(?:seconds?|minutes?))/iu

const CRYPTO_SENSATIONAL_RE =
  /(?:(?:\bbitcoin\b|\bbtc\b|\bethereum\b|\bcrypto(?:currency)?\b|\baltcoin\b|บิตคอยน์?|บิทคอยน์?|คริปโต(?:เคอเรนซี)?|เหรียญดิจิทัล).{0,60}(?:\bprice\b|ราคา|ตาย|\bdead\b|\bdie[ds]?\b|\bcrash(?:es|ed)?\b|\bcollapse[sd]?\b|พัง|ล่ม|ร่วง|ดิ่ง|ทุบ|พุ่ง|millionaire|รวย|กำไร|ขาดทุน|\bpump\b|\bdump\b|\bhack(?:ed|s)?\b|แฮก|แฮ็ก)|(?:\bprice\b|ราคา|ตาย|\bdead\b|\bdie[ds]?\b|\bcrash(?:es|ed)?\b|\bcollapse[sd]?\b|พัง|ล่ม|ร่วง|ดิ่ง|ทุบ|พุ่ง|millionaire|\bpump\b|\bdump\b|\bhack(?:ed|s)?\b|แฮก|แฮ็ก).{0,60}(?:\bbitcoin\b|\bbtc\b|\bethereum\b|\bcrypto(?:currency)?\b|\baltcoin\b|บิตคอยน์?|บิทคอยน์?|คริปโต(?:เคอเรนซี)?|เหรียญดิจิทัล))/iu

const QUANTUM_SUBJECT_RE =
  /(?:quantum|ควอนตัม|ควอนตั้ม|qubit|คิวบิต|qbit|qudit|post[- ]?quantum|โพสต์[- ]?ควอนตัม|quantinuum|jiuzhang|จิ่วจาง|sycamore|quantum[- ]?(?:computing|computer|communication|sensing|materials?|education|policy|industry|fundamentals|information|technology|mechanics|physics|algorithm|error correction|circuit)|คอมพิวเตอร์ควอนตัม|กลศาสตร์ควอนตัม|ฟิสิกส์ควอนตัม|เทคโนโลยีควอนตัม|การเข้ารหัสเชิงควอนตัม|การสื่อสารควอนตัม|การตรวจจับควอนตัม|วัสดุควอนตัม|อัลกอริทึมควอนตัม|ควอนตัมคอมพิวติ้ง|ควอนตัมคอมพิวติง|คิวบิต|ควอนตัมบิต|superposition|entanglement|พัวพัน|qkd|quantum[- ]safe|quantum[- ]resistant)/iu

const STRONG_QUANTUM_SUBJECT_RE =
  /(?:qubit|คิวบิต|qbit|qudit|post[- ]?quantum|โพสต์[- ]?ควอนตัม|quantinuum|jiuzhang|จิ่วจาง|sycamore|quantum[- ]?(?:computing|computer|communication|sensing|materials?|education|policy|industry|fundamentals|information|technology|mechanics|physics|algorithm|error correction|circuit|cryptograph(?:y|ic)|encryption|key distribution|key exchange|network|internet|satellite|radar|sensor|clock|simulation|supremacy|advantage|annealing|gate|chip|device|hardware)|คอมพิวเตอร์ควอนตัม|กลศาสตร์ควอนตัม|ฟิสิกส์ควอนตัม|เทคโนโลยีควอนตัม|การเข้ารหัสเชิงควอนตัม|การสื่อสารควอนตัม|การตรวจจับควอนตัม|วัสดุควอนตัม|อัลกอริทึมควอนตัม|ควอนตัมคอมพิวติ้ง|ควอนตัมคอมพิวติง|ควอนตัมบิต|superposition|entanglement|พัวพัน|qkd|quantum[- ]safe|quantum[- ]resistant)/iu

const GENERAL_ECONOMY_ASEAN_RE =
  /(?:\basean\b|อาเซียน|\beconom(?:y|ies|ic|ics)\b|เศรษฐกิจ|จีดีพี|\bgdp\b|\binflation\b|เงินเฟ้อ|\btrade\b|การค้า|\bexports?\b|ส่งออก|\bimports?\b|นำเข้า|\bfdi\b|ลงทุน|\bmarket(?:s)?\b|ตลาด(?:หุ้น|ทุน)?|\bstocks?\b|หุ้น|baht|เงินบาท|interest rate|ดอกเบี้ย|fiscal|งบประมาณ|tourism|ท่องเที่ยว|\bgrowth\b|เติบโต)/iu

const THAI_SIGNAL_RE =
  /(?:[\u0E00-\u0E7F]|\bthailand\b|\bthai\b|กรุงเทพ|เชียงใหม่|จุฬา|มหาวิทยาลัย|สถาบัน|ประเทศไทย|ไทย)/iu

export const QUANTUM_DOMAIN_PATTERNS: Array<[string, RegExp]> = [
  ['quantum_communication', /(quantum communicat|qkd|cryptograph|encrypt|post-quantum|เข้ารหัส|สื่อสารควอนตัม)/i],
  ['quantum_sensing', /(quantum sens|sensor|radar|magnetomet|atomic clock|ตรวจจับ|เซนเซอร์)/i],
  ['quantum_materials', /(material|hardware|chip|semiconductor|superconduct|วัสดุ|ชิป|ฮาร์ดแวร์)/i],
  ['quantum_education', /(education|course|tutorial|class|เรียน|การศึกษา|สอน|บรรยาย)/i],
  ['quantum_policy_industry', /(policy|government|industry|investment|startup|นโยบาย|ลงทุน|อุตสาหกรรม|รัฐบาล|บริษัท)/i],
  ['quantum_computing', /(quantum comput|qubit|quantum algorithm|คอมพิวเตอร์ควอนตัม|คิวบิต|ซูเปอร์คอมพิวเตอร|jiuzhang|sycamore)/i],
  ['quantum_fundamentals', /(physics|mechanics|entangle|theory|ฟิสิกส์|กลศาสตร์|ทฤษฎี|อนุภาค)/i],
]

export function formatRejectionReason(reason: QualityReason): string {
  return `quality_gate:${reason}`
}

function combinedText(row: QualitySourceFields): string {
  return `${row.title ?? ''}\n${row.raw_text ?? ''}`
}

export function extractHostname(url?: string | null): string | null {
  const raw = url?.trim()
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.hostname.toLowerCase().replace(/\.$/, '')
  } catch {
    return null
  }
}

export function hostnameMatchesDomain(hostname: string | null | undefined, domain: string): boolean {
  const host = hostname?.trim().toLowerCase().replace(/\.$/, '') ?? ''
  const normalized = domain.trim().toLowerCase().replace(/^\.+/, '')
  if (!host || !normalized) return false
  return host === normalized || host.endsWith(`.${normalized}`)
}

function findMatchingDomain(
  hostname: string | null,
  domains: readonly string[],
): string | null {
  if (!hostname) return null
  for (const domain of domains) {
    if (hostnameMatchesDomain(hostname, domain)) return domain
  }
  return null
}

export function isAllowlistedChannel(channelTitle?: string | null): boolean {
  const channel = channelTitle?.trim() ?? ''
  if (!channel) return false
  return YOUTUBE_ALLOWLIST_RE.test(channel)
}

export function isInstitutionalChannel(channelTitle?: string | null): boolean {
  const channel = channelTitle?.trim() ?? ''
  if (!channel) return false
  return INSTITUTIONAL_CHANNEL_RE.test(channel)
}

export function classifyCredibilityTier(row: QualitySourceFields): CredibilityClassification {
  const platform = (row.platform ?? '').trim().toLowerCase()
  if (platform === 'manual_seed') {
    return { tier: 1, tierKey: 'institutional', reason: 'manual_seed' }
  }

  const hostname = extractHostname(row.url)
  if (findMatchingDomain(hostname, VERIFIED_MEDIA_DOMAINS) && hostname) {
    return {
      tier: 2,
      tierKey: 'verified_media',
      reason: `verified_media_domain:${hostname}`,
    }
  }
  if (findMatchingDomain(hostname, INSTITUTIONAL_DOMAINS) && hostname) {
    return {
      tier: 1,
      tierKey: 'institutional',
      reason: `institutional_domain:${hostname}`,
    }
  }
  if (isInstitutionalChannel(row.channel_title)) {
    return { tier: 1, tierKey: 'institutional', reason: 'institutional_youtube_channel' }
  }
  if (isAllowlistedChannel(row.channel_title)) {
    return { tier: 2, tierKey: 'verified_media', reason: 'allowlisted_youtube_channel' }
  }
  return { tier: 3, tierKey: 'community', reason: 'community_source' }
}

export function hasStrongQuantumSignal(text: string): boolean {
  return STRONG_QUANTUM_SUBJECT_RE.test(text)
}

export function isPostQuantumResearch(text: string): boolean {
  if (!POST_QUANTUM_RESEARCH_RE.test(text)) return false
  if (/(?:\bhack(?:ed|ing)?\b|แฮก|ขโมย|ทำลาย|\bpump\b|\bdump\b|\bairdrop\b|casino|slot|betting|เทรด|กำไร|ขาดทุน|binance|bitkub|ราคา)/iu.test(text)) {
    return false
  }
  return true
}

export function isLowEffortShort(row: QualitySourceFields): boolean {
  const text = `${row.title ?? ''} ${row.url ?? ''}`
  return /#shorts?\b|\/shorts\//iu.test(text)
}

function isSpamClickbait(title: string): boolean {
  if (SPAM_CLICKBAIT_RE.test(title)) return true
  const hashtags = title.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0
  if (hashtags >= 4) return true
  const exclamations = (title.match(/[!！]/g) ?? []).length
  return exclamations >= 3
}

export function inferQuantumDomain(text: string): string {
  for (const [id, pattern] of QUANTUM_DOMAIN_PATTERNS) {
    if (pattern.test(text)) return id
  }
  return 'quantum_information'
}

export function assessSourceQuality(row: QualitySourceFields): QualityAssessment {
  const title = row.title ?? ''
  const text = combinedText(row)
  const summary = `${title}\n${(row.raw_text ?? '').slice(0, 200)}`
  const platform = (row.platform ?? '').trim().toLowerCase()
  const allowlisted = isAllowlistedChannel(row.channel_title)
  const institutionalChannel = isInstitutionalChannel(row.channel_title)
  const credibility = classifyCredibilityTier(row)
  const cryptoClickbait = CRYPTO_SENSATIONAL_RE.test(summary)
  const spamClickbait = isSpamClickbait(title)
  const clickbait = spamClickbait || cryptoClickbait
  const reasons: QualityReason[] = []

  if (
    (CRYPTO_RE.test(summary) || cryptoClickbait) &&
    !(isPostQuantumResearch(summary) && credibility.tier <= 2 && !clickbait)
  ) {
    reasons.push('off_topic_crypto')
  }
  if (PSEUDOSCIENCE_RE.test(summary)) {
    reasons.push('pseudoscience_lifestyle')
  }
  if (
    SCIFI_ENTERTAINMENT_RE.test(summary) ||
    (SCIFI_SPECULATIVE_RE.test(summary) && SCIFI_SPECULATIVE_CONTEXT_RE.test(summary))
  ) {
    reasons.push('sci_fi_entertainment')
  }
  if (spamClickbait) {
    reasons.push('spam_clickbait')
  }
  if (isLowEffortShort(row) && !institutionalChannel) {
    reasons.push('low_effort_shorts')
  }
  if (platform === 'youtube' && Number(row.view_count ?? 0) < MIN_YOUTUBE_VIEWS && !allowlisted) {
    reasons.push('youtube_low_views')
  }
  if (!QUANTUM_SUBJECT_RE.test(text)) {
    reasons.push('not_quantum_tech')
  } else if (
    (platform === 'youtube' && !allowlisted && !hasStrongQuantumSignal(text)) ||
    (GENERAL_ECONOMY_ASEAN_RE.test(text) && !hasStrongQuantumSignal(title))
  ) {
    reasons.push('not_quantum_tech')
  }

  const primaryReason = reasons[0] ?? null
  return {
    accepted: reasons.length === 0,
    reasons,
    primaryReason,
    rejectionReason: primaryReason ? formatRejectionReason(primaryReason) : null,
  }
}

export function inferHeuristicDomain(text: string): string {
  return inferQuantumDomain(text)
}

export function hasThaiSignal(text: string): boolean {
  return THAI_SIGNAL_RE.test(text)
}

export function normalizeTitleForDedup(title: string): string {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/https?:\/\/\S+/gu, ' ')
    .replace(/#[\p{L}\p{M}\p{N}_]+/gu, ' ')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F]/gu, ' ')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
}

function numericTokens(value: string): string {
  return (value.match(/\d+(?:[.,]\d+)*/g) ?? []).join(',')
}

function bigramDice(a: string, b: string): number {
  const left = a.replace(/\s+/g, '')
  const right = b.replace(/\s+/g, '')
  if (!left || !right) return 0
  if (left === right) return 1
  if (left.length < 2 || right.length < 2) return 0
  const leftMap = new Map<string, number>()
  for (let index = 0; index < left.length - 1; index += 1) {
    const gram = left.slice(index, index + 2)
    leftMap.set(gram, (leftMap.get(gram) ?? 0) + 1)
  }
  let overlap = 0
  const rightMap = new Map<string, number>()
  for (let index = 0; index < right.length - 1; index += 1) {
    const gram = right.slice(index, index + 2)
    rightMap.set(gram, (rightMap.get(gram) ?? 0) + 1)
  }
  for (const [gram, count] of leftMap) {
    overlap += Math.min(count, rightMap.get(gram) ?? 0)
  }
  return (2 * overlap) / (left.length - 1 + right.length - 1)
}

export function titleSimilarity(a?: string | null, b?: string | null): number {
  const left = normalizeTitleForDedup(a ?? '')
  const right = normalizeTitleForDedup(b ?? '')
  if (!left || !right) return 0
  return bigramDice(left, right)
}

export function isNearDuplicateTitle(a?: string | null, b?: string | null): boolean {
  const left = normalizeTitleForDedup(a ?? '')
  const right = normalizeTitleForDedup(b ?? '')
  if (!left || !right) return false
  if (left === right) return true
  if (numericTokens(left) !== numericTokens(right)) return false
  if (Math.min(left.length, right.length) < 12) return false
  return bigramDice(left, right) >= 0.82
}

export function dedupeGroupKey(row: QualitySourceFields): string | null {
  const platform = (row.platform ?? '').trim().toLowerCase()
  if (!platform) return null
  const channel = normalizeTitleForDedup(row.channel_title ?? '')
  if (channel) return `${platform}:${channel}`
  if (platform === 'gdelt' || platform === 'manual_seed') return `${platform}:*`
  return null
}

export function sourceCredibilityScore(row: QualitySourceFields): number {
  const platform = (row.platform ?? '').trim().toLowerCase()
  let score = 0
  if (platform === 'manual_seed') score += 100
  else if (platform === 'web') score += 55
  else if (platform === 'gdelt') score += 50
  else if (platform === 'youtube') score += isAllowlistedChannel(row.channel_title) ? 35 : 20
  else score += 10

  score += (Number(row.relevance_confidence ?? 0) || 0) * 30
  const views = Math.max(0, Number(row.view_count ?? 0) || 0)
  const likes = Math.max(0, Number(row.like_count ?? 0) || 0)
  const comments = Math.max(0, Number(row.comment_count ?? 0) || 0)
  score += Math.min(24, Math.log10(views + 1) * 5)
  score += Math.min(12, Math.log10(likes + 1) * 4)
  score += Math.min(6, Math.log10(comments + 1) * 3)
  return score
}

export function selectUniqueSources<T extends QualitySourceFields>(
  rows: T[]
): { kept: T[]; duplicates: T[] } {
  const groups = new Map<string, T[]>()
  const kept: T[] = []
  const duplicates: T[] = []

  for (const row of rows) {
    const key = dedupeGroupKey(row)
    if (!key) {
      kept.push(row)
      continue
    }
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }

  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => {
      const scoreDiff = sourceCredibilityScore(b) - sourceCredibilityScore(a)
      if (scoreDiff !== 0) return scoreDiff
      return (a.id ?? Number.MAX_SAFE_INTEGER) - (b.id ?? Number.MAX_SAFE_INTEGER)
    })
    const acceptedTitles: T[] = []
    for (const row of sorted) {
      if (acceptedTitles.some((keptRow) => isNearDuplicateTitle(keptRow.title, row.title))) {
        duplicates.push(row)
      } else {
        acceptedTitles.push(row)
        kept.push(row)
      }
    }
  }

  return { kept, duplicates }
}

export function sortSourcesByCredibility<T extends QualitySourceFields>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const scoreDiff = sourceCredibilityScore(b) - sourceCredibilityScore(a)
    if (scoreDiff !== 0) return scoreDiff
    const yearDiff = Number(b.published_year ?? 0) - Number(a.published_year ?? 0)
    if (yearDiff !== 0) return yearDiff
    return (a.id ?? Number.MAX_SAFE_INTEGER) - (b.id ?? Number.MAX_SAFE_INTEGER)
  })
}
