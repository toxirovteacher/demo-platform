# Status (paused 2 Dec 2026, 01:00 Tashkent)

## Done
- Copied demo-law and made it subject-neutral: name, subject, colour (one hue), up to 12 sections ("yo‘nalishlar")
  and paper-test question groups all come from Settings (teacher panel).
- New upload page (#/t/yuklash, js/upload.js): teacher pastes plain text or a .txt/.md/.json file → lessons, flashcards,
  exercises, mock exams for any subject, saved as drafts. Parser tested; edit + delete of materials added.
- Database: sql/001–006 for the `demo` schema (tested on a local Postgres). Supabase: `demo` schema created and exposed
  in the mamurobod-law project; demo-law's `public` schema untouched.
- GitHub: repo created, Claude can push, GitHub Pages on (main, root).

## Next
1. Seed demo content (Matematika, Tarix, Biologiya, Kimyo + a mixed mock + landing quiz, demo students and results).
2. Full local end-to-end test in a headless browser.
3. New screenshots for the landing page, neutral icons / og.png / answer-sheet PDF (current ones still say DEMO-LAW).
4. Apply sql/001–006 + seed to Supabase `demo` schema, merge wip → main, check the live site on a phone.
