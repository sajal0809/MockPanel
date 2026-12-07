import Link from "next/link";
import Reveal from "@/components/Reveal";
import Spotlight from "@/components/fx/Spotlight";
import CountUp from "@/components/fx/CountUp";
import Tilt from "@/components/fx/Tilt";
import Magnetic from "@/components/fx/Magnetic";
import LiveInterview from "@/components/fx/LiveInterview";
import ScoreRing from "@/components/fx/ScoreRing";
import WordRotator from "@/components/fx/WordRotator";
import PlanExplorer from "@/components/fx/PlanExplorer";
import FlipCards from "@/components/fx/FlipCards";

const STEPS = [
  ["01", "Upload your resume", "PDF or Word. Aria reads your projects, stack and experience before you even start."],
  ["02", "Pick the interview", "Role, level and company type: startup, mid-size, product MNC or IT services."],
  ["03", "Talk it through", "A 45 to 60 minute voice interview with follow-ups and live coding."],
  ["04", "Read the report", "A score out of 100, a skill average out of 5, and a better answer for every question."],
];

const ROUNDS = ["Introduction", "Resume deep dive", "Coding", "Fundamentals", "System design", "Behavioural", "Your questions"];

export default function Home() {
  return (
    <div>
      <div className="scroll-progress" aria-hidden="true" />
      <Reveal />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <Spotlight />
        <div className="container-x relative grid gap-12 pt-20 pb-24 md:grid-cols-12 md:pt-28">
          <div className="md:col-span-7">
            <p className="eyebrow enter flex items-center gap-2">
              <span className="live-dot" aria-hidden="true" /> AI mock interviews · free
            </p>
            <h1 className="mt-6 text-[clamp(34px,5vw,60px)] font-bold leading-[0.98] tracking-[-0.045em]">
              <span className="mask-line"><span>Practise the</span></span>
              <span className="mask-line"><span style={{ animationDelay: "80ms" }}>interview your</span></span>
              <span className="mask-line"><span style={{ animationDelay: "160ms" }}><span className="mark mark-in">resume</span> will get you.</span></span>
            </h1>
            <p className="enter enter-3 mt-8 max-w-[52ch] text-lg leading-relaxed text-fg-2">
              Upload your resume, choose the role and the kind of company, and talk to Aria, an AI interviewer who asks about your
              own projects, gives you live coding, and grades you honestly at the end.
            </p>
            <div className="enter enter-4 mt-10 flex flex-wrap items-center gap-3">
              <Magnetic>
                <Link href="/setup?guest=1" className="btn-primary btn-lg group">
                  Start a mock interview
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="transition-transform duration-300 group-hover:translate-x-1"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </Link>
              </Magnetic>
              <Link href="/login" className="btn-ghost btn-lg">Sign up to save history</Link>
            </div>
            <p className="enter enter-4 mt-4 text-sm text-fg-3">No account needed. Works best in Chrome or Edge on a laptop.</p>
          </div>
          <div className="enter enter-3 md:col-span-5 md:self-end">
            <Tilt className="rounded-xl" max={5}>
              <LiveInterview />
            </Tilt>
          </div>
        </div>
      </section>

      {/* Rounds band */}
      <section aria-label="Rounds covered" className="marquee border-y border-line bg-surface py-4 text-fg">
        <div className="marquee-track" aria-hidden="true">
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0 items-center">
              {ROUNDS.map((r) => (
                <span key={r} className="flex items-center whitespace-nowrap px-6 text-[clamp(16px,1.6vw,21px)] font-semibold tracking-[-0.03em] transition-colors duration-200 hover:text-pop">
                  {r}
                  <span className="ml-12 inline-block h-2 w-2 rotate-45 bg-pop" />
                </span>
              ))}
            </div>
          ))}
        </div>
        <p className="sr-only">Rounds: {ROUNDS.join(", ")}.</p>
      </section>

      {/* Numbers */}
      <section className="container-x pt-20">
        <div data-reveal data-stagger className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {([[6, "", "skills rated per interview"], [4, "", "company interview styles"], [112, "+", "questions in the bank"], [45, " min", "full interview loop"]] as const).map(([n, suf, label], i) => (
            <div key={label} style={{ ["--i" as string]: i }} className="card card-hover">
              <div className="text-[34px] font-bold leading-none tracking-[-0.04em]"><CountUp to={n} />{suf}</div>
              <p className="mt-2 text-sm text-fg-2">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="container-x py-24">
        <div data-reveal className="max-w-2xl">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-4 text-[clamp(32px,4vw,52px)] font-semibold leading-[1.05] tracking-[-0.035em]">
            Four steps. No setup. A <span className="mark">real interview</span> at the end of it.
          </h2>
        </div>
        <ol className="steps-track mt-14 border-t border-line-strong">
          {STEPS.map(([n, t, d], i) => (
            <li key={n} data-reveal style={{ transitionDelay: `${i * 70}ms` }} className="row-invert group grid cursor-default grid-cols-12 items-center gap-4 border-b border-line px-2 py-8 md:px-6">
              <span className="eyebrow col-span-2 md:col-span-1">{n}</span>
              <h3 className="col-span-10 text-[clamp(15px,1.5vw,19px)] font-semibold tracking-[-0.03em] md:col-span-5">{t}</h3>
              <p className="col-span-12 text-[14px] leading-relaxed text-fg-2 md:col-span-5">{d}</p>
              <svg aria-hidden="true" className="arrow col-span-1 hidden justify-self-end md:block" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </li>
          ))}
        </ol>
      </section>

      {/* Interactive: company type explorer */}
      <section className="border-t border-line">
        <div className="container-x grid gap-10 py-24 md:grid-cols-12">
          <div data-reveal className="md:col-span-4">
            <p className="eyebrow">Try it</p>
            <h2 className="mt-4 text-[clamp(26px,3vw,40px)] font-semibold leading-[1.05] tracking-[-0.035em]">Every company interviews differently.</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-fg-2">Pick a company type and watch the rounds and what gets weighted change. Aria follows the same plan in your interview.</p>
          </div>
          <div data-reveal className="md:col-span-8"><PlanExplorer /></div>
        </div>
      </section>

      {/* Interactive: sample questions */}
      <section className="border-t border-line">
        <div className="container-x py-24">
          <div data-reveal className="mb-10 max-w-2xl">
            <p className="eyebrow">Sample questions</p>
            <h2 className="mt-4 text-[clamp(26px,3vw,40px)] font-semibold leading-[1.05] tracking-[-0.035em]">Flip a card to see what Aria listens for.</h2>
          </div>
          <FlipCards />
        </div>
      </section>

      {/* What you get */}
      <section className="border-t border-line bg-surface-alt">
        <div className="container-x grid gap-4 py-24 md:grid-cols-6">
          <div data-reveal className="mb-6 max-w-2xl md:col-span-6">
            <p className="eyebrow">What you get</p>
            <h2 className="mt-4 text-[clamp(32px,4vw,52px)] font-semibold leading-[1.05] tracking-[-0.035em]">An honest report, not a pat on the back.</h2>
          </div>
          <div data-reveal className="md:col-span-4">
            <Tilt className="card h-full">
              <p className="eyebrow">Interview score</p>
              <div className="mt-6 flex flex-wrap items-center gap-8">
                <ScoreRing value={72} size={150} />
                <div>
                  <div className="text-[46px] font-bold leading-none tracking-[-0.05em]">
                    <CountUp to={3.6} decimals={2} />
                    <span className="text-2xl text-fg-3">/5</span>
                  </div>
                  <p className="eyebrow mt-2">Skill average</p>
                </div>
              </div>
              <p className="mt-6 max-w-[56ch] text-[14px] leading-relaxed text-fg-2">
                Weighted by what the company type cares about. Every answer is rated, with a better answer you can learn from.
              </p>
            </Tilt>
          </div>
          <div data-reveal className="md:col-span-2">
            <Tilt className="card h-full !border-ink/60 !bg-surface-alt text-fg">
              <p className="eyebrow !text-fg-3">Resume score</p>
              <div className="mt-6 text-[46px] font-bold leading-none tracking-[-0.05em]">
                <CountUp to={85} /><span className="text-2xl text-fg-3">/100</span>
              </div>
              <p className="mt-6 text-[14px] leading-relaxed text-fg-2">Impact, relevance, project quality, and which claims you could actually back up.</p>
            </Tilt>
          </div>
          <div data-reveal className="md:col-span-3">
            <Tilt className="card h-full">
              <p className="eyebrow">Live coding</p>
              <pre className="mt-5 overflow-hidden rounded-lg border border-line bg-deep p-4 font-mono text-[13px] leading-relaxed text-fg">
{`def max_sum(nums, k):
    window = sum(nums[:k])
    best = window`}<span className="caret" aria-hidden="true" />
              </pre>
              <p className="mt-5 text-[14px] leading-relaxed text-fg-2">Write a function, run it against hidden tests, and submit when you're ready.</p>
            </Tilt>
          </div>
          <div data-reveal className="md:col-span-3">
            <Tilt className="card h-full">
              <p className="eyebrow">Integrity</p>
              <div className="mt-5 flex items-end gap-1.5" aria-hidden="true">
                {[38, 52, 44, 70, 64, 82, 76, 90, 72, 88, 94, 80].map((h, i) => (
                  <span key={i} className="fill-bar-y w-full rounded-sm bg-ink" style={{ height: `${h * 0.7}px`, transitionDelay: `${i * 40}ms` }} />
                ))}
              </div>
              <p className="mt-5 text-[14px] leading-relaxed text-fg-2">Camera and screen checks run quietly. Only unusual activity shows up, in the report, never mid-interview.</p>
            </Tilt>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden border-t border-line bg-surface text-fg">
        <div className="container-x py-28 text-center">
          <h2 data-reveal className="mx-auto max-w-3xl text-[clamp(28px,4.2vw,48px)] font-bold leading-[1] tracking-[-0.045em]">
            Your next <WordRotator words={["startup", "product MNC", "IT services", "mid-size"]} /> interview
            <br />is a practice run away.
          </h2>
          <div data-reveal className="mt-10 flex flex-wrap justify-center gap-3">
            <Magnetic>
              <Link href="/setup?guest=1" className="btn-pop btn-lg">Start a mock interview</Link>
            </Magnetic>
            <Link href="/login" className="btn-lg inline-flex items-center rounded-lg border border-line-strong px-[22px] text-[14px] font-medium transition-colors duration-200 hover:border-line-hover">Log in</Link>
          </div>
        </div>
      </section>
      <footer className="border-t border-line">
        <div className="container-x flex h-16 items-center justify-between text-sm text-fg-3">
          <span>MockPanel</span>
          <span>Free AI mock interviews</span>
        </div>
      </footer>
    </div>
  );
}
