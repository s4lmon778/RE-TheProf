// Sorting one folder of course files into the page's kinds of material, from each file's name and
// the folders it sits in (any layout works), then from its content when the name says nothing.
//   lecture · assignment · course-page · reading · notes · exam · solution
// Practice exams (a name with practice / mock / sample / generated and exam / final / midterm / quiz)
// also become exam cards at the bottom of the page; their worked solutions become the solutions card.
import {extname} from 'node:path';

/** "HW_3-Solutions.pdf" in "Week2/" -> "week 2 hw 3 solutions pdf": words, numbers apart */
export const words = (rel) =>
  ` ${rel
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)|(\d)([A-Za-z])/g, (m, a, b, c, d) => (a ? `${a} ${b}` : `${c} ${d}`))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

const RULES = [
  ['solution', /\b(solutions?|soln|sols?|answers?|answer key|key|worked)\b/],
  ['exam', /\b(exams?|finals?|midterms?|mt \d|quiz(zes)?|prelims?|tests? \d+)\b/], // "Test 1", not "test data"
  ['assignment', /\b(hw|homeworks?|assignments?|assign|psets?|problem sets?|ps \d|pa \d|pa|projects?|labs?|worksheets?|discussions?|disc|exercises?|tutorials?)\b/],
  ['reading', /\b(readings?|papers?|articles?|chapters?|ch \d|textbooks?|books?|book chapter)\b/],
  ['course-page', /\b(syllabus|schedule|policy|policies|logistics|calendar|course info|faq|staff|office hours)\b/],
  ['lecture', /\b(lectures?|lec|slides?|l \d+)\b/],
  ['notes', /\b(notes?|handouts?|summary|summaries|guide|cheat ?sheet|review)\b/],
  // a week or module number alone says lecture; "Week 3 notes" is notes
  ['lecture', /\b(week \d+|wk \d+|class \d+|session \d+|module \d+|unit \d+|topic \d+)\b/],
];
// generic words that only decide when nothing in the name or the folders does
// ("Test 2/Practice/Overview.pdf" is about the test, "Course Site/Home.html" is a course page)
const WEAK = [['course-page', /\b(overview|home|index|about|welcome|info)\b/]];

const PRACTICE = /\b(practice|mock|sample|generated|prep)\b/;
const EXAM_WORD = /\b(exams?|finals?|midterms?|quiz(zes)?|tests?)\b/;
// "Final Project", "Final Study Guide": a final something that is not an exam
const NOT_EXAM = /\b(projects?|reports?|presentations?|papers?|guides?|review|cheat ?sheets?|grades?)\b/;

/**
 * kind of one file. rel: its path inside materials/ ("Week 2/HW3.pdf"). pdfStats: {pages, chars}
 * when it is a PDF, for the content fallback (slides are many short pages).
 */
export function kindOf(rel, pdfStats = null) {
  const w = words(rel.replace(/\.[^.\/]+$/, ''));
  const ext = extname(rel).toLowerCase();
  // the file's own name decides before the folders it sits in ("Lectures/L3-Quiz.pdf" is a quiz)
  const name = words(rel.split('/').pop().replace(/\.[^.]+$/, ''));
  for (const [rules, src] of [[RULES, name], [RULES, w], [WEAK, name], [WEAK, w]]) {
    for (const [k, re] of rules) {
      if (!re.test(src)) continue;
      if (k === 'exam' && NOT_EXAM.test(src)) continue;
      // a saved course-site page named "assignments.html" or "lectures.html" lists them: it is a course page
      if ((ext === '.html' || ext === '.htm') && src === name && ['lecture', 'assignment', 'reading'].includes(k) && !/\d/.test(name)) return 'course-page';
      // "solution" means an exam's or an assignment's answers: a lone "key" in a lecture name is not
      if (k === 'solution' && !(EXAM_WORD.test(w) || PRACTICE.test(w) || /\b(solutions?|answers?|soln|worked)\b/.test(src))) continue;
      return k;
    }
  }
  if (ext === '.html' || ext === '.htm') return 'course-page';
  if (ext === '.ipynb') return 'notes';
  if (ext === '.md' || ext === '.markdown' || ext === '.txt') return 'notes';
  if (ext === '.pdf' && pdfStats) {
    const per = pdfStats.chars / Math.max(1, pdfStats.pages);
    if (pdfStats.pages >= 5 && per < 900) return 'lecture'; // slides: many short pages
    return 'reading';
  }
  return 'notes';
}

/** Is this exam file a practice exam to show as a card (not just search)? "practice" (or mock,
 *  sample) in the file's own name, "exam" (or final, midterm, test) in its name or folders. */
export const isPracticeExam = (rel) => {
  const w = words(rel.replace(/\.[^.\/]+$/, ''));
  const name = words(rel.split('/').pop().replace(/\.[^.]+$/, ''));
  return PRACTICE.test(name) && EXAM_WORD.test(w);
};

/** The version letter of a practice exam: "Practice_Final_B" -> "B"; null when there is none. */
export const versionOf = (stem) => {
  const m = stem.match(/(?:^|[\s_\-.])(?:v(?:ersion)?[\s_\-.]?)?([A-Ha-h]|\d{1,2})$/);
  return m ? m[1].toUpperCase() : null;
};
