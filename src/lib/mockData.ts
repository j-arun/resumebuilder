import type { ResumeData, SectionKey } from '@/src/types/resume';

export const SAMPLE_RESUME_FILENAME = 'Maya_Patel_Principal_Engineer.pdf';

export const SAMPLE_RESUME_TEXT = `Maya Patel
Principal Platform Engineer
maya.patel@example.com | (415) 555-0192 | Portland, OR
github.com/mayapatel-dev | mayapatel.dev

Summary
Platform engineer with 9+ years of experience designing reliable distributed services, observability pipelines, and developer tooling for high-throughput financial and logistics platforms. Focused on pragmatic architecture, predictable latency, and mentoring engineering teams through production migrations.

Skills
Languages: TypeScript, Go, Python, SQL, Bash
Cloud & Infrastructure: Kubernetes, Terraform, AWS (EKS, RDS, S3, SQS), Docker, Linux
Data & Messaging: PostgreSQL, Redis, Kafka, ClickHouse, OpenTelemetry
Frontend & APIs: React, GraphQL, gRPC, REST, Node.js
Practices: SRE, Incident Response, CI/CD, Performance Tuning, Security Hardening, Go, Docker

Experience
Northstar Logistics | Staff Platform Engineer | 2022 - Present | Portland, OR
- Architected a multi-region event ingestion pipeline in Go and Kafka processing 42,000 events/sec at p99 latency under 180ms.
- Led the migration of 38 microservices from EC2 to Amazon EKS with Terraform modules, reducing compute spend by 27% annually.
- Built internal deployment guardrails and automated canary rollbacks, lowering failed production releases from 11% to under 2%.
- Mentored a group of 6 senior and mid-level engineers across platform reliability and on-call design reviews.

HarborPay Systems | Senior Backend Engineer | 2019 - 2022 | San Francisco, CA
- Redesigned ledger reconciliation jobs using PostgreSQL advisory locks and idempotent queues, eliminating duplicate nightly payouts.
- Implemented OpenTelemetry tracing across checkout services, cutting mean time to diagnosis during incidents by 45%.
- Partnered with security engineers to introduce mTLS between internal gRPC APIs ahead of SOC 2 Type II audit.

Redwood Health Data | Software Engineer | 2017 - 2019
- Developed HIPAA-compliant batch ETL jobs in Python syncing clinic scheduling records to analytics warehouses.
- Built a React admin dashboard for clinic ops teams to track delayed file imports and replay failed rows safely.

Projects
TraceDeck Observability Console
Open-source lightweight log and trace viewer for self-hosted engineering teams. Built with React, TypeScript, Go, and ClickHouse. Implemented streaming tail filters, slow-span heatmaps, and zero-config Docker Compose setup. Adopted by 14 internal service teams during beta.

DriftGuard Terraform Auditor
Role: Creator & Maintainer | Tech: Go, OPA Rego, GitHub Actions
Created a CLI and pull-request bot that detects IAM policy drift and flags overly permissive security groups prior to merge.

Education
University of Washington | B.S. in Computer Science | 2013 - 2017 | Seattle, WA
Magna Cum Laude, Undergraduate Systems Teaching Assistant

Certifications
Certified Kubernetes Administrator (CKA) | Cloud Native Computing Foundation | 2023 | ID: LF-CKA-90412
AWS Certified Solutions Architect - Associate | Amazon Web Services | 2021

Other
Languages: English (Native), Gujarati (Conversational)
Speaking: Speaker at CloudNative Pacific Northwest 2024 on practical OpenTelemetry sampling.`;

/**
 * Deterministic mock LLM structured output used when Mock LLM mode is enabled.
 * Intentionally leaves a couple of subtle real-world gaps (e.g. LinkedIn URL,
 * Redwood Health location, DriftGuard domain/outcome) so the gap-check flow works.
 */
export const MOCK_RESUME_DATA: ResumeData = {
  contact: {
    fullName: 'Maya Patel',
    headline: 'Principal Platform Engineer',
    email: 'maya.patel@example.com',
    phone: '(415) 555-0192',
    location: 'Portland, OR',
    linkedin: null,
    github: 'github.com/mayapatel-dev',
    website: 'mayapatel.dev',
    otherLinks: [],
  },
  summary: {
    text: 'Platform engineer with 9+ years of experience designing distributed services, observability pipelines, and developer tooling for high-throughput financial and logistics platforms. Focused on pragmatic architecture, predictable latency, and guiding engineering teams through reliable production migrations.',
  },
  skills: {
    groups: [
      {
        category: 'Languages',
        items: ['TypeScript', 'Go', 'Python', 'SQL', 'Bash'],
      },
      {
        category: 'Cloud & Infrastructure',
        items: [
          'Kubernetes',
          'Terraform',
          'AWS (EKS, RDS, S3, SQS)',
          'Docker',
          'Linux',
        ],
      },
      {
        category: 'Data & Messaging',
        items: ['PostgreSQL', 'Redis', 'Kafka', 'ClickHouse', 'OpenTelemetry'],
      },
      {
        category: 'Frontend & APIs',
        items: ['React', 'GraphQL', 'gRPC', 'REST', 'Node.js'],
      },
      {
        category: 'Practices',
        items: [
          'SRE',
          'Incident Response',
          'CI/CD',
          'Performance Tuning',
          'Security Hardening',
        ],
      },
    ],
  },
  experience: {
    items: [
      {
        company: 'Northstar Logistics',
        role: 'Staff Platform Engineer',
        dates: '2022 – Present',
        location: 'Portland, OR',
        bullets: [
          'Architected a multi-region event ingestion pipeline in Go and Kafka processing 42,000 events/sec at p99 latency under 180ms.',
          'Led the migration of 38 microservices from EC2 to Amazon EKS using Terraform modules, reducing compute spend by 27% annually.',
          'Built internal deployment guardrails and automated canary rollbacks, lowering failed production releases from 11% to under 2%.',
          'Mentored 6 senior and mid-level engineers across platform reliability and on-call design reviews.',
        ],
      },
      {
        company: 'HarborPay Systems',
        role: 'Senior Backend Engineer',
        dates: '2019 – 2022',
        location: 'San Francisco, CA',
        bullets: [
          'Redesigned ledger reconciliation jobs with PostgreSQL advisory locks and idempotent queues, eliminating duplicate nightly payouts.',
          'Implemented OpenTelemetry tracing across checkout services, cutting mean time to diagnosis during incidents by 45%.',
          'Partnered with security engineers to roll out mTLS across internal gRPC APIs ahead of a SOC 2 Type II audit.',
        ],
      },
      {
        company: 'Redwood Health Data',
        role: 'Software Engineer',
        dates: '2017 – 2019',
        location: null,
        bullets: [
          'Developed HIPAA-compliant batch ETL jobs in Python syncing clinic scheduling records to analytics warehouses.',
          'Built a React operations dashboard for tracking delayed file imports and safely replaying failed rows.',
        ],
      },
    ],
  },
  projects: {
    items: [
      {
        name: 'TraceDeck Observability Console',
        domain: 'Developer Observability',
        role: 'Creator & Lead Engineer',
        dates: '2023 – Present',
        techStack: ['React', 'TypeScript', 'Go', 'ClickHouse', 'Docker'],
        responsibilities: [
          'Built a lightweight self-hosted log and trace viewer with streaming tail filters and slow-span heatmaps.',
          'Packaged a zero-config Docker Compose setup for fast local adoption.',
        ],
        outcomes: ['Adopted by 14 internal service teams during beta.'],
      },
      {
        name: 'DriftGuard Terraform Auditor',
        domain: null,
        role: 'Creator & Maintainer',
        dates: '2021 – 2023',
        techStack: ['Go', 'OPA Rego', 'GitHub Actions'],
        responsibilities: [
          'Created a CLI and pull-request bot detecting IAM policy drift and overly permissive security groups before merge.',
        ],
        outcomes: [],
      },
    ],
  },
  education: {
    items: [
      {
        institution: 'University of Washington',
        degree: 'B.S. in Computer Science',
        dates: '2013 – 2017',
        location: 'Seattle, WA',
        details: [
          'Magna Cum Laude',
          'Undergraduate Systems Teaching Assistant',
        ],
      },
    ],
  },
  certifications: {
    items: [
      {
        name: 'Certified Kubernetes Administrator (CKA)',
        issuer: 'Cloud Native Computing Foundation',
        date: '2023',
        credentialId: 'LF-CKA-90412',
      },
      {
        name: 'AWS Certified Solutions Architect – Associate',
        issuer: 'Amazon Web Services',
        date: '2021',
        credentialId: null,
      },
    ],
  },
  awards: {
    items: [
      {
        title: 'Engineering Excellence Award',
        issuer: 'Northstar FinTech',
        date: '2024',
        details: 'Recognized for leading zero-downtime cloud migration across 14 regions',
      },
      {
        title: 'Delivery Star of the Quarter',
        issuer: 'CloudScale Systems',
        date: '2022',
        details: null,
      },
    ],
  },
  other: {
    items: [
      {
        title: 'Languages',
        items: ['English (Native)', 'Gujarati (Conversational)'],
      },
      {
        title: 'Speaking',
        items: [
          'Speaker at CloudNative Pacific Northwest 2024 on practical OpenTelemetry sampling.',
        ],
      },
    ],
  },
  photoDataUrl: null,
  skillYears: [
    { name: 'Go', years: 6, pct: 75 },
    { name: 'Docker', years: 6, pct: 70 },
    { name: 'PostgreSQL', years: 6, pct: 68 },
    { name: 'React', years: 6, pct: 65 },
    { name: 'TypeScript', years: 5, pct: 62 },
    { name: 'Kubernetes', years: 5, pct: 58 },
    { name: 'Python', years: 5, pct: 52 },
    { name: 'Terraform', years: 4, pct: 45 },
    { name: 'OpenTelemetry', years: 4, pct: 42 },
    { name: 'Kafka', years: 3, pct: 35 },
  ],
};

export function getMockSectionResult(sectionKey: SectionKey): unknown {
  return structuredClone(MOCK_RESUME_DATA[sectionKey]);
}
