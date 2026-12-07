import type { Metadata } from 'next'
import { ProjectCase } from '@/components/project-case'
import { PROJECTS } from '@/lib/seo'
import { voyageLinks } from '@/lib/site'

const project = PROJECTS.find((p) => p.slug === 'voyage-ai')!

export const metadata: Metadata = {
  title: { absolute: project.title },
  description: project.description,
  alternates: { canonical: project.path },
  openGraph: {
    type: 'article',
    url: project.path,
    title: project.title,
    description: project.description,
    images: [{ url: project.ogImage, width: 1200, height: 675, alt: project.imageAlt }],
  },
  twitter: { card: 'summary_large_image', title: project.title, description: project.description, images: [project.ogImage] },
}

export default function LanvekCase() {
  return (
    <ProjectCase
      project={project}
      lead="Lanvek AI is an AI travel concierge and lead qualifier for Kazakhstan travel agencies, in Russian, Kazakh and English. It calculates turnkey tour packages from Kazakhstan cities in 25 seconds and hands a warm, structured lead to the agency manager."
      role="Solo project: agent design, backend and interface"
      status="Live product for travel agencies (formerly Voyage AI)"
      stack={['Python', 'FastAPI', 'Pydantic v2', 'Gemini 2.5 Flash Lite', 'PostgreSQL (Neon) / SQLite', 'Telegram Bot API']}
      links={[
        { label: 'Open Lanvek AI', href: voyageLinks.site },
        { label: 'Source on GitHub', href: voyageLinks.repo },
      ]}
      sections={[
        {
          heading: 'The problem',
          body: (
            <p>
              A travel agency in Kazakhstan gets the same kind of message again and again: a destination, a departure
              city, nights, party size, a budget. A manager has to ask for what is missing, price hotels and flights by
              hand and only then learns whether the client is serious. Most of that work can happen before the manager
              is involved.
            </p>
          ),
        },
        {
          heading: 'What I built',
          body: (
            <>
              <ul>
                <li>
                  <strong>Concierge and tour calculation.</strong> The client describes the trip in free text, in
                  Russian, Kazakh or English. The agent keeps the details across turns, asks only for what is missing and
                  returns turnkey packages in 25 seconds.
                </li>
                <li>
                  <strong>Coverage.</strong> 20 countries have instant package pricing (110 hotels, 22 destinations),
                  and 64 more are reference countries, 84 in total, with visa rules for citizens of Kazakhstan. Flights
                  depart from ALA, NQZ, CIT, SCO, AKX and KGF, and currency rates sync live with the National Bank of
                  Kazakhstan.
                </li>
                <li>
                  <strong>Lead delivery.</strong> A qualified request reaches the agency through the Telegram Bot API,
                  and a built-in CRM admin gives the manager the structured lead.
                </li>
              </ul>
            </>
          ),
        },
        {
          heading: 'Engineering decisions',
          body: (
            <ul>
              <li>
                A hybrid NLP and intent engine: a deterministic Python parser first, then Gemini 2.5 Flash Lite through
                OpenRouter, with every slot validated by strict Pydantic v2 models, guards against hallucinated values
                and a circuit breaker that falls back to the deterministic path.
              </li>
              <li>
                FastAPI with PostgreSQL (Neon) or SQLite, and handling of personal data aligned with the Law of the
                Republic of Kazakhstan on Personal Data No. 94-V.
              </li>
              <li>
                Over 1,300 automated tests (pytest) and runs on more than 13,000 synthetic multi-turn dialogues.
              </li>
            </ul>
          ),
        },
      ]}
    />
  )
}
