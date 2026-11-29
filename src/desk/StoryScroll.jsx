// "How it works" as one resume travelling down the page: requirements underline, connectors draw,
// checks tick, the made-up line is struck and its corner rips off, then the score ring fills.
import { useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';

gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin);

const STEPS = [
  ['Read the posting', 'Every requirement is copied word for word, so nothing is paraphrased into something easier.'],
  ['Check eligibility first', 'Graduation window, work authorization and location are compared with your answers.'],
  ['Match each line', 'Each requirement is tied to the exact resume line that supports it, rated 0 to 3.'],
  ['Throw out what is not there', 'Code searches your resume for every quote. A line it cannot find scores 0.'],
  ['Score with fixed weights', 'The number comes from code, so every agent is judged by the same rules.'],
];

const REQ = ['Python or Java', 'React web interfaces', 'Git version control', 'Cloud services such as AWS'];
const RES = ['Python bot, 300-member Discord', 'React front end, 40 users', 'Git: 120 commits', 'Deployed API on AWS Lambda'];

export default function StoryScroll() {
  const root = useRef(null);
  const [step, setStep] = useState(0);

  useLayoutEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root);
      gsap.set(q('.d-draw'), { drawSVG: '0%' });
      gsap.set(q('.d-fade'), { opacity: 0 });
      const tl = gsap.timeline({ defaults: { ease: 'none' } });
      tl.to(q('.d-under'), { drawSVG: '100%', stagger: 0.15, duration: 0.5 }, 0)            // 1 underline requirements
        .to(q('.d-gate'), { opacity: 1, stagger: 0.12, duration: 0.3 }, 1)                    // 2 gates
        .to(q('.d-conn'), { drawSVG: '100%', stagger: 0.18, duration: 0.6 }, 2)               // 3 connectors
        .to(q('.d-check'), { drawSVG: '100%', stagger: 0.18, duration: 0.3 }, 2.4)
        .to(q('.d-bad'), { opacity: 1, duration: 0.2 }, 3)                                    // 4 fake claim
        .to(q('.d-strike'), { drawSVG: '100%', duration: 0.3 }, 3.15)
        .to(q('.d-rip'), { x: 60, y: 90, rotation: 28, transformOrigin: '100% 100%', opacity: 0, duration: 0.6 }, 3.4)
        .to(q('.d-ring'), { drawSVG: '0% 68%', duration: 0.8 }, 4)                            // 5 score
        .to(q('.d-score'), { opacity: 1, duration: 0.3 }, 4.2);
      if (reduced) { tl.progress(1); setStep(4); return; }
      ScrollTrigger.create({
        trigger: root.current, start: 'top top', end: 'bottom bottom', scrub: 0.6, animation: tl,
        onUpdate: (st) => setStep(Math.min(4, Math.floor(st.progress * 5 * 0.999))),
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section className="story" ref={root} aria-labelledby="story-h">
      <div className="story__sticky">
        <div className="wrap story__grid">
          <div className="story__text">
            <h2 id="story-h">How one resume gets checked</h2>
            <ol className="story__steps">
              {STEPS.map(([t, d], i) => (
                <li key={t} className={i === step ? 'is-on' : i < step ? 'is-done' : ''}>
                  <b>{t}</b><span>{d}</span>
                </li>
              ))}
            </ol>
          </div>
          <svg className="story__art" viewBox="0 0 640 560" role="img" aria-label="A posting and a resume being matched line by line">
            {/* posting */}
            <rect x="20" y="40" width="260" height="300" rx="10" fill="#fbfaf6" />
            <rect x="20" y="40" width="260" height="8" rx="4" fill="#e8a33a" />
            <text x="40" y="84" className="s-h">Software Engineering Intern</text>
            <text x="40" y="106" className="s-sub">Summer 2027, Phoenix, AZ</text>
            {REQ.map((r, i) => (
              <g key={r}>
                <text x="40" y={154 + i * 44} className="s-body">{r}</text>
                <path className="d-draw d-under" d={`M40 ${162 + i * 44} H${40 + r.length * 7.1}`} stroke="#e8a33a" strokeWidth="3" fill="none" strokeLinecap="round" />
              </g>
            ))}
            {/* gates */}
            {['Grad date', 'Work auth', 'Location'].map((t, i) => (
              <g key={t} className="d-fade d-gate" transform={`translate(${20 + i * 88} 360)`}>
                <rect width="82" height="40" rx="8" fill="rgba(79,224,191,.12)" stroke="#4fe0bf" />
                <text x="41" y="25" textAnchor="middle" className="s-gate">{t} ✓</text>
              </g>
            ))}
            {/* resume */}
            <g>
              <path d="M360 120 H620 V480 H360 Z" fill="#f3f4f0" />
              <path className="d-rip" d="M560 480 L620 420 L620 480 Z" fill="#e3e5e0" />
              <text x="380" y="160" className="s-h">Jordan Patel</text>
              <text x="380" y="182" className="s-sub">Computer Science, ASU, Dec 2028</text>
              {RES.map((r, i) => (
                <g key={r}>
                  {i === 3 && <rect className="d-fade d-bad" x="374" y={222 + i * 52} width="228" height="26" rx="4" fill="rgba(255,90,90,.25)" />}
                  <text x="380" y={240 + i * 52} className="s-body">{r}</text>
                </g>
              ))}
              <path className="d-draw d-strike" d={`M378 ${235 + 3 * 52} H600`} stroke="#ff5a5a" strokeWidth="3" fill="none" />
            </g>
            {/* connectors + checks */}
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <path className="d-draw d-conn" d={`M${40 + REQ[i].length * 7.1 + 6} ${158 + i * 44} C 320 ${158 + i * 44}, 330 ${236 + i * 52}, 372 ${236 + i * 52}`} stroke="#f5b54a" strokeWidth="2.2" fill="none" />
                <path className="d-draw d-check" d={`M598 ${230 + i * 52} l6 7 l12 -14`} stroke="#4fe0bf" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}
            {/* score ring */}
            <g transform="translate(470 40)">
              <circle r="34" cx="40" cy="40" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="7" />
              <circle className="d-draw d-ring" r="34" cx="40" cy="40" fill="none" stroke="#f5b54a" strokeWidth="7" strokeLinecap="round" transform="rotate(-90 40 40)" />
              <text className="d-fade d-score s-score" x="40" y="50" textAnchor="middle">68</text>
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
