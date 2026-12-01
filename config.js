/* Public connection settings. The publishable key is meant to be public: the database only answers
   through functions that check the teacher's or student's login first.
   schema: this platform's own space in the database. store: prefix for what the browser remembers (theme, login).
   For a new teacher's platform, change all four (and the 'demoplat.' prefix in index.html). */
window.PLATFORM = {
  api: 'https://tykflgxejfptzwlyumgk.supabase.co',
  key: 'sb_publishable_cdoTasWqL6NbzY_4bnpILA_wgcthsTS',
  schema: 'demo',
  store: 'demoplat.'
};
