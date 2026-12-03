// Read the words from a photo or PDF, on the device. The libraries (tesseract.js for photos,
// pdf.js for PDFs) are downloaded the first time; the picture itself is never sent anywhere.

const TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs";
const PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs";

function loadScript(src) {
  return new Promise((ok, fail) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement("script");
    s.src = src;
    s.onload = ok;
    s.onerror = () => fail(new Error("couldn't load the reader; check the internet connection once"));
    document.head.append(s);
  });
}

let worker = null;
let workerLangs = "";
let M = { readyReader: "Getting the text reader ready…", reading: "Reading the words…", page: (n, of) => `Reading page ${n} of ${of}…` };
async function ocr(image, say, langs) {
  await loadScript(TESS);
  if (!worker || workerLangs !== langs) {
    if (worker) await worker.terminate();
    say(M.readyReader);
    workerLangs = langs;
    worker = await window.Tesseract.createWorker(langs.split("+"), 1, {
      logger: (m) => { if (m.status === "recognizing text") say(`${M.reading} ${Math.round(m.progress * 100)}%`); },
    });
  }
  const { data } = await worker.recognize(image);
  return data.text;
}

async function pdfText(file, say, langs) {
  const pdfjs = await import(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let n = 1; n <= Math.min(doc.numPages, 10); n++) {
    say(M.page(n, doc.numPages));
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    let text = "";
    for (const item of content.items) text += item.str + (item.hasEOL ? "\n" : " ");
    if (text.trim().length < 40) {
      // A scanned page (a picture inside the PDF): draw it and read it like a photo.
      const view = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = view.width;
      canvas.height = view.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: view }).promise;
      text = await ocr(canvas, say, langs);
    }
    pages.push(text.trim());
  }
  return pages.join("\n\n");
}

// lang: the page language ("en" or "es"); Spanish letters are often bilingual, so read both.
// messages: translated status texts ({readyReader, reading, page}).
export async function readFile(file, say, lang = "en", messages = null) {
  if (messages) M = messages;
  const langs = lang === "es" ? "spa+eng" : "eng";
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return pdfText(file, say, langs);
  if (!file.type.startsWith("image/")) throw new Error(lang === "es" ? "no es una foto ni un PDF" : "that isn't a photo or a PDF");
  return ocr(file, say, langs);
}
