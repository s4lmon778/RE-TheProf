// Page-view counter for the public RE-TheProf site only. The docs page and /doraemon/ load this file;
// pages people build with the command never do. Counts go to GoatCounter (no cookies, no personal data
// kept); the numbers are on the owner's dashboard at https://<CODE>.goatcounter.com.
//
// It counts nothing unless the page is served from the live site, so local previews and tests stay out.
// To keep your own visits out: open any page once with ?nocount at the end of the address.
// That browser is then skipped until it opens a page with ?count.
const CODE = 'retheprof';
const HOST = 's4lmon778.github.io';

try {
  const q = new URLSearchParams(location.search);
  if (q.has('nocount')) localStorage.setItem('re-theprof-nocount', '1');
  if (q.has('count')) localStorage.removeItem('re-theprof-nocount');
  const skip = location.hostname !== HOST || navigator.webdriver || localStorage.getItem('re-theprof-nocount');
  if (!skip) {
    const ref = document.referrer && new URL(document.referrer).hostname !== HOST ? document.referrer : '';
    const p = new URLSearchParams({p: location.pathname, t: document.title, r: ref, b: '0', rnd: Math.random().toString(36).slice(2)});
    new Image().src = `https://${CODE}.goatcounter.com/count?${p}`;
  }
} catch {
  // never let the counter break the page
}
