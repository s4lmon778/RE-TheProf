// The course's name when the student gives none: its code ("CSE 150A") as most of the documents
// print it, plus the term ("Fall 2026") only when the materials themselves state one. Nothing is
// invented: with no code in the files, the caller falls back to the folder's name.

// letters + number that are labels, not course codes ("HW 3", "PA 1", "Lecture 5", "CPU 2")
const NOT_CODE = new Set(`HW PA PS LAB LABS MT Q QS EX EXAM FIG FIGS SEC CH CHAP PG PP P L LEC WK WEEK DAY UNIT PART STEP
TASK PROB ID NO NUM VER V REV RFC ISO IEEE CPU GPU RAM ROM DDR USB HDMI COVID AD BC AM PM UTC GMT PST PDT EST ET PT MB GB KB TB
MS SP FA WI SU FALL SPRING WINTER SUMMER TERM YEAR TOTAL PTS ROOM BLDG HALL SLIDE SLIDES HTTP HTML API OS AI ML`.split(/\s+/));

const SEASON = {fa: 'Fall', fall: 'Fall', au: 'Fall', autumn: 'Fall', wi: 'Winter', winter: 'Winter', sp: 'Spring', spring: 'Spring', su: 'Summer', summer: 'Summer', s1: 'Summer', s2: 'Summer'};

export function detectName(chunks, folder = '') {
  const docsOf = (m, key, doc) => (m.has(key) ? m.get(key).add(doc) : m.set(key, new Set([doc])));
  const codes = new Map();
  const terms = new Map();
  for (const c of chunks) {
    const text = `${c.title}\n${c.text}`;
    // CSE 150A, CSE150A, DSC-102, "CSE 150A/250A" (the first of a cross-listing)
    for (const m of text.matchAll(/\b([A-Z]{2,5})[ \-]?(\d{1,3}[A-Z]{0,2})\b/g)) {
      if (NOT_CODE.has(m[1]) || m[1].length < 2) continue;
      docsOf(codes, `${m[1]} ${m[2]}`, c.doc);
    }
    // Fall 2026, Fall Quarter 2026, FA26, FA2026, Winter '25
    for (const m of text.matchAll(/\b(Fall|Autumn|Winter|Spring|Summer)\s+(?:Quarter\s+|Semester\s+|Term\s+)?'?(20\d\d|\d\d)\b/g))
      docsOf(terms, `${SEASON[m[1].toLowerCase()]} ${m[2].length === 2 ? '20' + m[2] : m[2]}`, c.doc);
    for (const m of text.matchAll(/\b(FA|WI|SP|SU)[ \-]?(20\d\d|\d\d)\b/g))
      docsOf(terms, `${SEASON[m[1].toLowerCase()]} ${m[2].length === 2 ? '20' + m[2] : m[2]}`, c.doc);
  }
  const nDocs = new Set(chunks.map((c) => c.doc)).size;
  const best = (m, min) => {
    let k = null;
    let n = 0;
    for (const [key, set] of m) if (set.size > n) (k = key), (n = set.size);
    return n >= min ? k : null;
  };
  // a code the folder is named after wins when the files print it too ("CSE150A" folder)
  const squash = (s) => s.replace(/[^a-z0-9]/gi, '').toLowerCase();
  let code = [...codes.keys()].find((k) => folder && squash(folder).includes(squash(k)) && codes.get(k).size >= 2) || null;
  code ||= best(codes, Math.max(2, Math.ceil(nDocs * 0.2)));
  const term = best(terms, Math.max(2, Math.ceil(nDocs * 0.1)));
  if (!code) return null;
  return term ? `${code} ${term}` : code;
}
