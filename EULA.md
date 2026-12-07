# Stellura — Terms of Use and End-User License Agreement

**Freeware for non-commercial use · Version 1.1**

Please read this agreement. By installing or using Stellura you agree to it. If you do not agree, do not install or use the software.

## 1. What this is

"Stellura" (also called Simple Data Analyzer, the "Software") is a data-analysis program that runs on your own computer. It is **freeware**: you may use it **free of charge**, for the purposes allowed in section 2.

The Software is licensed, not sold. "Licensor" means **Neeraj Purohit** (purohitneeraj87@gmail.com).

## 2. What you may do (non-commercial use)

You may:

1. Install and use the Software on any number of computers you own or control, for **non-commercial purposes**: personal use, study, education, research, work inside a **government or public-sector office**, and work for a **non-profit organisation**.
2. Copy and share the **unmodified installer** with other people **free of charge**, provided you keep this agreement and the licence notices with it, and the people you share it with are bound by this agreement.
3. Use the files, reports, charts, letters and presentations that you create with the Software however you wish. They belong to you (or your office); the Licensor claims no rights in them.

## 3. What you may not do

**Commercial use of the Software is prohibited.** You may not:

1. Sell, rent, lease, sub-license or charge money for the Software, or include it in any paid product, package, course bundle or service.
2. Use it to run a for-profit business, or offer it as a paid or ad-supported online service (SaaS / hosting), or use it to provide paid services to customers, **without the Licensor's written permission.**
3. Remove or change the Software's name, the developer credit, this agreement or the third-party licence notices.
4. Present the Software, or a changed copy of it, as your own work.
5. Use the Software to break the law, to harm others, or to access data you are not entitled to see.
6. Reverse-engineer or modify the Software and then distribute the result. (The third-party libraries inside it stay under their own licences — see section 9.)

To ask for commercial permission, write to **Neeraj Purohit, purohitneeraj87@gmail.com**.

## 4. Your data stays on your computer

- The Software works **offline**. It does not send your files, your data, your reports or your usage anywhere. The built-in web page it opens is served by a small program on **your own computer** (address `127.0.0.1`), not by the internet.
- The Licensor does **not** receive, see or store your data.
- Files you open, projects you save (`.stellura`), the audit trail and your settings are kept in folders on your computer. **You are responsible** for protecting them (passwords, disk encryption, backups, access to the computer).
- If you choose to connect an online AI service in your own settings, what you send to that service is governed by that service's terms, not this agreement. Do not send confidential or personal data to any online service unless your organisation allows it.

## 5. Optional AI features

- Some features can use a **local AI model** that runs on your computer through a separate program (Ollama). The model and that program are **not part of the core Software**. You download them separately, they come with their **own licences**, and they are used under those licences (section 9).
- The installer can offer an **AI pack**: a one-time download from the internet of an open-source model (**Qwen3-4B-Instruct-2507**, by Alibaba Cloud, **Apache-2.0** licence, from Hugging Face) and of **llama.cpp** (**MIT** licence, from GitHub) that runs it on your computer. Nothing is sent from your computer when you use it: the model reads column names and example values, never your rows, and every number is calculated by Stellura. You may decline the pack; everything else still works.
- Everything the Software does by calculation (totals, charts, comparisons, name matching, cleaning, report filling) works **without** any AI model.
- AI output can be wrong, incomplete or invented. Treat it as a suggestion, never as a fact.

## 6. You are responsible for checking results

- The Software helps you analyse data, but it **cannot know your data's meaning, your rules or your legal duties**. Totals, charts, matches (for example, "possibly the same person"), reports, letters and filled forms are produced from the data and settings **you** provide.
- **Always check important results** before you rely on them — especially before sending a report to a higher office, a court, an auditor, the public, or before taking any action against a person. Name matching shows *possible* matches only; **a person must confirm every match.**
- Keep a backup of your original files. The Software is designed not to change your originals, but you should never depend on that alone.

## 7. No warranty

THE SOFTWARE IS PROVIDED **"AS IS"**, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING ANY WARRANTY OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY, NON-INFRINGEMENT, OR THAT IT WILL BE ERROR-FREE OR UNINTERRUPTED. YOU USE IT AT YOUR OWN RISK.

## 8. Limitation of liability

TO THE MAXIMUM EXTENT PERMITTED BY LAW, THE LICENSOR SHALL NOT BE LIABLE FOR ANY LOSS OF DATA, LOSS OF PROFIT, WRONG DECISION, OFFICIAL OR LEGAL CONSEQUENCE, OR ANY INDIRECT, INCIDENTAL, SPECIAL OR CONSEQUENTIAL DAMAGE ARISING FROM THE USE OF, OR INABILITY TO USE, THE SOFTWARE — EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE. BECAUSE THE SOFTWARE IS FREE, THE LICENSOR'S TOTAL LIABILITY FOR ANY CLAIM IS LIMITED TO ZERO, EXCEPT WHERE THE LAW DOES NOT ALLOW THAT LIMIT.

## 9. Third-party components

Stellura includes open-source libraries, each used under its own licence, whose texts are in `static/js/THIRD_PARTY_LICENSES.txt` and in the installer's "Licenses" folder. They include, among others: Apache ECharts (Apache 2.0), Chart.js, SheetJS, jsPDF, html2canvas, AlaSQL and D3 (MIT / BSD-style), Noto Sans Devanagari and Inter fonts (SIL Open Font License), DuckDB (MIT), Flask, openpyxl, python-docx, python-pptx, pandas, pyarrow and Pillow (BSD / MIT / HPND-style).

The optional local AI program (Ollama) and each AI model you download are separate products with their own licences. **Read the licence of the model you choose**: some models may be used commercially and some only for research or personal use. This agreement does not change those licences. The AI pack's model (Qwen3-4B-Instruct-2507, Apache-2.0) and llama.cpp (MIT) may be used, including commercially, under their licences; their notices are kept in the folders where they are installed.

Nothing in this agreement limits your rights under those open-source licences. The restrictions in section 3 apply to Stellura's own code, design, name and logo.

## 10. Name and logo

"Stellura", its logo and icons belong to the Licensor. Using them to promote another product or service needs written permission.

## 11. Updates and support

The Licensor may, but is not obliged to, provide updates, fixes or support. Updates are subject to this agreement unless they come with a newer one.

## 12. Ending this agreement

This agreement applies until it ends. It ends automatically if you break it. You may end it at any time by uninstalling the Software and deleting your copies. Sections 3, 6, 7, 8 and 14 continue after it ends.

## 13. Changes to this agreement

A newer version of the Software may come with a newer version of this agreement. You will be asked to accept it the first time you run that version.

## 14. General

1. If any part of this agreement is found to be unenforceable, the rest stays in force.
2. This agreement is the whole agreement between you and the Licensor about the Software.
3. This agreement is governed by the laws of India, and the courts of competent jurisdiction have jurisdiction, except where the law of your place says otherwise.
4. Questions or permission requests: **Neeraj Purohit, purohitneeraj87@gmail.com**.

---

## सरल हिन्दी सार (केवल समझने के लिए — बाध्यकारी पाठ ऊपर का अंग्रेज़ी है)

- Stellura **निःशुल्क (फ़्रीवेयर)** है, पर केवल **गैर-व्यावसायिक** उपयोग के लिए: व्यक्तिगत, शिक्षा, शोध, **सरकारी / सार्वजनिक कार्यालय** और गैर-लाभकारी संस्था।
- **व्यावसायिक उपयोग निषिद्ध है।** इसे बेचना, किराये पर देना, किसी भुगतान वाले पैकेज या सेवा में जोड़ना, या लाभ के लिए चल रहे व्यवसाय में उपयोग करना बिना लिखित अनुमति के मना है।
- आप **बिना बदले हुए इंस्टॉलर** को दूसरों को **मुफ़्त** दे सकते हैं। नाम या डेवलपर का उल्लेख हटा नहीं सकते और इसे अपना बनाकर पेश नहीं कर सकते।
- आपका डेटा **आपके कंप्यूटर पर ही रहता है**। Stellura आपकी फ़ाइलें कहीं नहीं भेजता और डेवलपर आपका डेटा नहीं देखता। डेटा, प्रोजेक्ट फ़ाइलों और बैकअप की सुरक्षा **आपकी ज़िम्मेदारी** है।
- आपके बनाए रिपोर्ट, चार्ट, पत्र और प्रस्तुतियाँ **आपकी** हैं।
- **परिणाम स्वयं जाँचें।** किसी उच्च कार्यालय, न्यायालय, ऑडिटर को भेजने या किसी व्यक्ति के विरुद्ध कार्रवाई से पहले जाँच लें। नाम मिलान केवल **संभावित** मिलान दिखाता है — हर मिलान की पुष्टि व्यक्ति स्वयं करे।
- AI मॉडल **वैकल्पिक** है, अलग से डाउनलोड होता है और उसका लाइसेंस अलग है। AI का उत्तर ग़लत हो सकता है।
- सॉफ़्टवेयर **"जैसा है" वैसा** दिया गया है; कोई गारंटी नहीं। उपयोग से होने वाली किसी हानि के लिए डेवलपर उत्तरदायी नहीं होगा।
- व्यावसायिक अनुमति या प्रश्न के लिए: **नीरज पुरोहित, purohitneeraj87@gmail.com**
