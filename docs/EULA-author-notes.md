# Notes for the author — Terms of Use / EULA (not shipped with the app)

`EULA.md` is a plain-language freeware licence drafted with an AI assistant. **It is not legal advice.** Before you publish, please check:

1. **Who owns the software?** The app credits *Neeraj Purohit* as the developer. If it was written in duty hours, with office resources, or your service rules restrict private work or public distribution by government servants, **the department may have a say** — get written permission or a no-objection before releasing it.
2. **Governing law.** Section 14 says the laws of India apply and the courts of competent jurisdiction decide. If you prefer a named city's courts, change that one line.
3. **"Non-commercial" scope.** The licence allows personal, education, research, government / public-sector and non-profit use, and forbids selling, renting, bundling, paid hosting and for-profit business use. If you want to allow something more (for example, small shops), edit section 2 and 3 together.
4. **Third-party notices.** The installer must ship `static/js/THIRD_PARTY_LICENSES.txt` and the font / DuckDB / Python-package licences.
5. **AI model licence.** Do not bundle a model whose licence forbids free redistribution (see `docs/AI-model-packs.md`).
6. **Version.** If you change the text, change the version line in `EULA.md`, `TERMS_VERSION` in `app.py` and `VERSION` in `web/js/tasks/51-terms.js`, and `EULA.hi.md`, then run `python3 tools/make_license_txt.py`, so everyone is asked to accept the new text.
7. **Hindi text.** `EULA.hi.md` is a full Hindi translation made with an AI assistant. It says the English text prevails in a dispute. Please have a Hindi-speaking colleague (ideally your legal cell) read it once. If you change `EULA.md`, change `EULA.hi.md` the same way.
8. **Version number.** The About screen shows `APP_VERSION` from `app.py`. Change it there (and `AppVersion` in `installer/Stellura.iss`) when you release a new version.
