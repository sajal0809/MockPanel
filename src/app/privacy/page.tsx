import Link from "next/link";

export const metadata = { title: "Privacy · MockPanel" };

const AI: [string, string][] = [
  ["Google (Gemini)", "Reads your resume text, your answers and the transcript to ask questions and write the report. Also turns Aria's replies into speech."],
  ["Groq", "Turns your voice into text (speech recognition) and is a backup for questions and speech."],
  ["Judge0 / Piston", "Runs the code you submit in the editor, only when you press Run or Submit."],
];

export default function PrivacyPage() {
  return (
    <div className="container-x max-w-3xl pt-12 pb-20">
      <p className="eyebrow">Privacy</p>
      <h1 className="mt-3 mb-4 text-[clamp(24px,2.8vw,32px)] font-semibold leading-[1.05] tracking-[-0.035em]">We don&apos;t keep your interview.</h1>
      <p className="mb-10 text-fg-2">
        MockPanel is a practice tool. In guest mode nothing about you is saved by us: your resume, voice, video and report live only in
        your browser tab and are gone when you close it. Here is exactly what happens to your data.
      </p>

      <section className="space-y-8 text-[15px] leading-relaxed">
        <div>
          <h2 className="mb-2 text-lg font-semibold">Never stored, never uploaded</h2>
          <ul className="list-disc space-y-1 pl-5 text-fg-2">
            <li>Camera video and screen share. Both are optional. If you turn them on, they are checked inside your browser for the integrity score and never recorded. The only exception: when something is flagged (for example a phone in view), a small still frame is added to your own report so you can see why.</li>
            <li>Voice recordings. Short audio clips are sent for speech-to-text and are not saved by us.</li>
          </ul>
        </div>

        <div>
          <h2 className="mb-2 text-lg font-semibold">Guest mode</h2>
          <p className="text-fg-2">Nothing is saved on our servers. Download your report as a PDF at the end if you want to keep it.</p>
        </div>

        <div>
          <h2 className="mb-2 text-lg font-semibold">If you log in</h2>
          <p className="text-fg-2">
            So your dashboard can show your history, we save your resume file, the interview transcript and your report in our database
            (Supabase). Only you can see them. They stay until you delete them: use <span className="text-fg">Delete</span> next to any
            interview on your <Link className="link" href="/dashboard">dashboard</Link>, which removes the report, transcript and resume file.
          </p>
        </div>

        <div>
          <h2 className="mb-2 text-lg font-semibold">AI and service providers</h2>
          <p className="mb-3 text-fg-2">To run the interview, some of your data is sent to these companies while you use the site:</p>
          <div className="divide-y divide-line rounded-xl border border-line">
            {AI.map(([name, what]) => (
              <div key={name} className="grid gap-1 p-4 sm:grid-cols-3">
                <div className="font-medium">{name}</div>
                <div className="text-sm text-fg-2 sm:col-span-2">{what}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-fg-3">
            These are free-tier services, so their own terms apply to what they receive. Don&apos;t put anything in your resume you wouldn&apos;t
            share with them, such as ID numbers.
          </p>
        </div>

        <div>
          <h2 className="mb-2 text-lg font-semibold">Anonymous usage counts and feedback</h2>
          <p className="text-fg-2">
            We count how many interviews are started and finished, and whether people come back, using a random ID stored in your browser.
            It holds no name, email, resume or answers. If you answer the one-question feedback box after your report, your answer is saved
            the same way, without your name. These counts also keep the site within its free daily limit.
          </p>
        </div>
      </section>
    </div>
  );
}
