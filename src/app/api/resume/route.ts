import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { generateStructured } from "@/lib/server/ai";
import { resumeProfileSchema } from "@/lib/server/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

// Vercel rejects request bodies over 4.5 MB before our code runs, so cap uploads at 4 MB.
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "File is larger than 4 MB" }, { status: 400 });

    const buf = Buffer.from(await file.arrayBuffer());
    const name = file.name.toLowerCase();
    let text = "";
    if (name.endsWith(".pdf") || file.type === "application/pdf") {
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const out = await extractText(pdf, { mergePages: true });
      text = Array.isArray(out.text) ? out.text.join("\n") : out.text;
    } else if (name.endsWith(".docx")) {
      const mammoth = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer: buf })).value;
    } else {
      return NextResponse.json({ error: "Please upload a PDF or DOCX file" }, { status: 400 });
    }
    text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (text.length < 100)
      return NextResponse.json(
        { error: "Couldn't read text from this file. If it's a scanned image, export it as a text PDF." },
        { status: 422 },
      );

    const { data: profile } = await generateStructured({
      schema: resumeProfileSchema,
      system:
        "You extract structured data from resumes. Only use information present in the resume. Keep descriptions short.",
      prompt: `Resume:\n"""\n${text.slice(0, 20000)}\n"""`,
      temperature: 0.1,
      timeoutMs: 30_000,
    });
    return NextResponse.json({ text: text.slice(0, 20000), profile });
  } catch (e) {
    console.error("[resume]", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to parse resume" }, { status: 500 });
  }
}
