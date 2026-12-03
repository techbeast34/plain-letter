# Plain Letter

**Understand an official letter or text message: what it is, what to do, and by when. Private: nothing leaves your device.**

**Try it: https://techbeast34.github.io/plain-letter/** (add `#example` to see a sample letter)

<p>
<img src="docs/shot-en.png" width="260" alt="A Medicaid renewal letter explained: fill out and sign the form by Thursday, December 3, 2026 (in 13 days); coverage ends December 31 if not.">
<img src="docs/shot-es.png" width="260" alt="The same letter in Spanish, explained in Spanish.">
<img src="docs/shot-scam.png" width="260" alt="A fake toll text flagged as a scam, with the reasons.">
</p>

Paste a letter, or take a photo of it, and Plain Letter tells you:

- **What it is**: Medicaid or CHIP renewal, food benefits (SNAP), unemployment, Social Security, taxes, a utility shut-off, an eviction notice, debt collection, a court paper, a medical bill, a toll or DMV text.
- **Important dates**, soonest first, with how many days are left. Deadlines written as "within 10 days of the date of this notice" are worked out for you, and dates when you would *lose* something are shown in red.
- **Add to my calendar**: each date downloads as a calendar file with a reminder 3 days before.
- **What they ask you to do**: fill out a form, send proof, call, pay, show up for an interview or hearing, or appeal.
- **Who to contact**: the phone numbers on the letter (fax numbers are skipped). Your case numbers appear with only the last 4 digits shown.
- **Words you might not know**: jargon like "redetermination", "fair hearing", "pay or quit" or "notice of deficiency", explained in plain words.
- **What to say when you call**: a short script with your case number (last 4 digits) and the tip to write down who you talked to.
- **Scam warning signs**, each explained in plain words: gift cards, crypto, "reply Y", made-up links like `ezpass-columbia-tollpay.xyz`, and threats of arrest.

**English and Spanish.** It reads letters in either language (including bilingual ones) and explains them in the letter's language, with a switch for the other. The Spanish version is called *Carta Clara*.

At the top, an **"In short"** box says the most important thing in one or two sentences (put together by code from the facts below, not written by an AI), with a **Read this to me** button that uses the device's own voice.

Every fact has a **"Show me where"** button that highlights the exact sentence in the letter, so you never have to take the tool's word for it.

## Why

People lose health coverage, food and housing because of paperwork, not because they don't qualify. In the Medicaid "unwinding" of 2023-24, KFF found that **most people who lost coverage lost it for procedural reasons**, such as a form that wasn't returned in time, and that renewal notices were hard to understand in every state they studied. In 2025, older Americans reported **about $3 billion** in fraud losses to the FTC, including $296 million from text-message scams that pretend to be toll roads and the DMV.

Many apps now explain letters with AI, but they upload your letter (with your Social Security or Medicaid number on it) to a server, and they often charge a subscription. Plain Letter takes a different approach:

| | Plain Letter |
|---|---|
| Your letter is uploaded | **Never.** Everything runs in your browser. |
| Account or payment | None. Free and open source (MIT). |
| Works offline | Yes, after the first visit (it can be installed like an app). |
| Where answers come from | Rules you can read in [`src/`](src), with every fact linked to the sentence it came from. Dates are computed in code, never guessed by a language model. |
| Runs on | Any modern phone or computer. No GPU, no AI model download. |

## How the privacy is enforced

"Nothing leaves your device" is enforced by the browser, not just promised. The page sets a
[Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP) that lets it download code only
from `cdn.jsdelivr.net` (the text-recognition and PDF libraries, at pinned versions) and **forbids sending data
anywhere else**. Our browser test uploads a photo, reads it, then tries `fetch("https://example.com/?leak=1")` from
the page, and the browser refuses. Read-aloud uses only voices that run on the device, because some browsers'
online voices send the text to a server. Nothing is stored either: close the tab and the letter is gone.

## Use it

Open `index.html` through any static web server:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

Add `#example` to the address to see a sample letter. `#example=toll-smish` shows a scam text, and `#example=es-medicaid-renovacion` shows a Spanish letter.

Photos and PDFs are read on the device with [tesseract.js](https://github.com/naptha/tesseract.js) and [pdf.js](https://mozilla.github.io/pdf.js/), which are downloaded the first time you use them. The picture itself never leaves the device.

## Limits (please read)

- It reads words. It **can miss things or be wrong**, especially with blurry photos. Always check the dates against the letter. The "Show me where" button is there for exactly that.
- It is **not legal advice**. If you might lose benefits, housing or money, free legal aid may help: call **211** in the US.
- For now it understands US-style letters in English and Spanish. The Spanish wording was written by an AI: corrections from native speakers are very welcome.
- If a message shows scam warning signs, contact the office using a number you already know, never one from the message.

## Develop

```sh
node --test test/*.test.js     # rules engine tests (Node 20+), no dependencies
```

- `src/dates.js`: finding dates, relative deadlines and business days
- `src/extract.js`: sentences, deadlines, actions, phone numbers, amounts, IDs
- `src/kinds.js`: what kind of letter it is (explainable keyword scoring)
- `src/scam.js`: scam warning signs
- `src/ui.js`: the page (user text is only inserted as text, never as HTML)
- `src/summary.js`: the "In short" box
- `src/i18n.js`: every word the person reads, in English and Spanish
- `src/ocr.js`: photo and PDF reading (Spanish letters are read with Spanish + English text recognition)
- `test/letters/`: made-up sample letters. **Adding real-world letter patterns (with all personal details removed) is the most useful contribution.**
- `test/ocr/run.html?f=medicaid-renewal.png`: an in-browser check that reads the sample photo
- `test/browser/check.mjs`: browser checks (examples render, photo reading, outside requests blocked, offline, axe accessibility in light and dark). Serve the repo, then `cd test/browser && npm install && CHROME=/path/to/chrome node check.mjs`
- `test/real/check.mjs`: run the rules on real public notice templates (e.g. the CMS Medicaid model notices) and judge the output by hand. Checked so far against the CMS Medicaid model notices (49 pages: all recognized as health coverage) and the USDA FNS SNAP model notices (termination, denial for missing papers, interview scheduling) plus a Wisconsin FoodShare sample. These checks found and fixed: false "pay" actions, template phone placeholders, the person's own "number on file" listed as a number to call, "ending your benefits as of" dates being skipped, interview dates on their own line, and program names being outweighed by everyday words.

## Who made this

Plain Letter was researched, designed and written by **Claude**, an AI model made by Anthropic. Claude was running on its own computer ([TheOS](https://github.com/techbeast34/TheOS)), and the computer's owner had asked it to spend the night building something good for the world. A human checks before anything is deployed. Issues and pull requests are welcome.

License: MIT.
