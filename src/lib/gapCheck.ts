import type {
  MissingFieldQuestion,
  ResumeData,
  SectionKey,
  TemplateLayout,
} from '@/src/types/resume';
import { parsePastedProjects } from '@/src/lib/projectParser';

/**
 * Inspects the structured ResumeData relative to the sections visible
 * in the active template and returns factual gap-check questions so
 * missing details are collected from the user instead of invented.
 */
export function detectMissingFields(
  resume: ResumeData,
  layout?: TemplateLayout
): MissingFieldQuestion[] {
  const hidden = new Set<SectionKey>(layout?.hiddenSections ?? []);
  const questions: MissingFieldQuestion[] = [];

  if (!resume.contact.fullName) {
    questions.push({
      id: 'contact.fullName',
      sectionKey: 'contact',
      label: 'Full Name',
      prompt: 'What full name should appear at the top of the resume?',
      inputType: 'text',
      placeholder: 'e.g. Jordan Alvarez',
      target: { kind: 'contact', field: 'fullName' },
    });
  }
  if (!resume.contact.headline) {
    questions.push({
      id: 'contact.headline',
      sectionKey: 'contact',
      label: 'Role Headline',
      prompt: 'What short title or role headline best describes your target position?',
      inputType: 'text',
      placeholder: 'e.g. Senior Backend Engineer',
      target: { kind: 'contact', field: 'headline' },
    });
  }
  if (!resume.contact.email) {
    questions.push({
      id: 'contact.email',
      sectionKey: 'contact',
      label: 'Email Address',
      prompt: 'No email address was found. What email should be listed?',
      inputType: 'text',
      placeholder: 'e.g. name@domain.com',
      target: { kind: 'contact', field: 'email' },
    });
  }
  if (!resume.contact.phone) {
    questions.push({
      id: 'contact.phone',
      sectionKey: 'contact',
      label: 'Phone Number',
      prompt: 'Add a phone number for recruiter contact?',
      inputType: 'text',
      placeholder: 'e.g. +1 (555) 234-5678',
      target: { kind: 'contact', field: 'phone' },
    });
  }
  if (!resume.contact.location) {
    questions.push({
      id: 'contact.location',
      sectionKey: 'contact',
      label: 'Location',
      prompt: 'What city/state or remote preference should appear in your contact header?',
      inputType: 'text',
      placeholder: 'e.g. Austin, TX',
      target: { kind: 'contact', field: 'location' },
    });
  }
  if (!resume.contact.linkedin) {
    questions.push({
      id: 'contact.linkedin',
      sectionKey: 'contact',
      label: 'LinkedIn URL',
      prompt: 'Would you like to include a LinkedIn profile URL?',
      inputType: 'text',
      placeholder: 'e.g. linkedin.com/in/yourhandle',
      target: { kind: 'contact', field: 'linkedin' },
    });
  }

  if (!hidden.has('summary') && !resume.summary.text) {
    questions.push({
      id: 'summary.text',
      sectionKey: 'summary',
      label: 'Career Summary',
      prompt: 'Your template shows Summary, but it is empty. Add a 3–4 line factual career profile.',
      inputType: 'textarea',
      placeholder: 'Briefly summarize your years of experience, core domain, and primary strengths.',
      target: { kind: 'summary' },
    });
  }

  if (!hidden.has('skills') && resume.skills.groups.length === 0) {
    questions.push({
      id: 'skills.empty',
      sectionKey: 'skills',
      label: 'Core Skills',
      prompt: 'No skill groups were extracted. Enter comma-separated core skills to include.',
      inputType: 'list',
      placeholder: 'e.g. TypeScript, PostgreSQL, Docker, Kubernetes',
      target: { kind: 'skills_empty' },
    });
  }

  if (!hidden.has('experience')) {
    resume.experience.items.forEach((item, index) => {
      const refName = item.role || item.company || `Experience #${index + 1}`;
      if (!item.role) {
        questions.push({
          id: `experience.${index}.role`,
          sectionKey: 'experience',
          label: `${refName} — Role Title`,
          prompt: `What job title should appear for "${refName}"?`,
          inputType: 'text',
          placeholder: 'e.g. Senior Product Manager',
          target: { kind: 'experience', index, field: 'role' },
        });
      }
      if (!item.company) {
        questions.push({
          id: `experience.${index}.company`,
          sectionKey: 'experience',
          label: `${refName} — Company`,
          prompt: `What company or organization applies to "${refName}"?`,
          inputType: 'text',
          placeholder: 'e.g. Acme Systems',
          target: { kind: 'experience', index, field: 'company' },
        });
      }
      if (!item.dates) {
        questions.push({
          id: `experience.${index}.dates`,
          sectionKey: 'experience',
          label: `${refName} — Dates`,
          prompt: `What start and end dates apply to "${refName}"?`,
          inputType: 'text',
          placeholder: 'e.g. Jan 2022 – Present',
          target: { kind: 'experience', index, field: 'dates' },
        });
      }
      if (!item.location) {
        questions.push({
          id: `experience.${index}.location`,
          sectionKey: 'experience',
          label: `${refName} — Location`,
          prompt: `Where was "${refName}" located (city/region or Remote)?`,
          inputType: 'text',
          placeholder: 'e.g. Seattle, WA (Hybrid)',
          target: { kind: 'experience', index, field: 'location' },
        });
      }
      if (!item.bullets || item.bullets.length === 0) {
        questions.push({
          id: `experience.${index}.bullets`,
          sectionKey: 'experience',
          label: `${refName} — Accomplishments`,
          prompt: `Add 1–3 factual bullets describing your work in "${refName}" (one per line).`,
          inputType: 'textarea',
          placeholder: 'Built ...\nReduced ...',
          target: { kind: 'experience', index, field: 'bullets' },
        });
      }
    });
  }

  if (!hidden.has('projects')) {
    if (resume.projects.items.length === 0) {
      questions.push({
        id: 'projects.empty',
        sectionKey: 'projects',
        label: 'Projects / Project Summary',
        prompt:
          'No projects were extracted from your resume yet. Use "Scan Document for Projects" in Step 4/5, or paste any projects you want included below (supports "Project: Name / Domain: ... / Summary: ..." or "Name | Domain | Role").',
        inputType: 'textarea',
        placeholder:
          'Project: Platform Migration\nDomain: Cloud / FinTech\nRole: Lead Architect\nSummary: Led zero-downtime migration...\nTech: AWS, Kubernetes, Go',
        target: { kind: 'projects_empty' },
      });
    }
    resume.projects.items.forEach((proj, index) => {
      const refName = proj.name || `Project #${index + 1}`;
      if (!proj.name) {
        questions.push({
          id: `projects.${index}.name`,
          sectionKey: 'projects',
          label: `${refName} — Name`,
          prompt: `What title or name should appear for Project #${index + 1}?`,
          inputType: 'text',
          placeholder: 'e.g. Cloud Billing Platform Modernization',
          target: { kind: 'projects', index, field: 'name' },
        });
      }
      if (!proj.domain) {
        questions.push({
          id: `projects.${index}.domain`,
          sectionKey: 'projects',
          label: `${refName} — Domain`,
          prompt: `What industry or technical domain does "${refName}" belong to?`,
          inputType: 'text',
          placeholder: 'e.g. Observability / FinTech / Healthcare',
          target: { kind: 'projects', index, field: 'domain' },
        });
      }
      if (!proj.role) {
        questions.push({
          id: `projects.${index}.role`,
          sectionKey: 'projects',
          label: `${refName} — Role`,
          prompt: `What was your specific role on "${refName}"?`,
          inputType: 'text',
          placeholder: 'e.g. Lead Architect / Solo Developer',
          target: { kind: 'projects', index, field: 'role' },
        });
      }
      if (!proj.techStack || proj.techStack.length === 0) {
        questions.push({
          id: `projects.${index}.techStack`,
          sectionKey: 'projects',
          label: `${refName} — Tech Stack`,
          prompt: `Which technologies were used in "${refName}" (comma-separated)?`,
          inputType: 'list',
          placeholder: 'e.g. React, Go, Redis, PostgreSQL',
          target: { kind: 'projects', index, field: 'techStack' },
        });
      }
      if (!proj.outcomes || proj.outcomes.length === 0) {
        questions.push({
          id: `projects.${index}.outcomes`,
          sectionKey: 'projects',
          label: `${refName} — Outcomes`,
          prompt: `What concrete outcome or result came from "${refName}" (one per line)?`,
          inputType: 'textarea',
          placeholder: 'e.g. Cut weekly reporting time by 6 hours',
          target: { kind: 'projects', index, field: 'outcomes' },
        });
      }
    });
  }

  if (!hidden.has('education')) {
    resume.education.items.forEach((edu, index) => {
      const refName = edu.institution || edu.degree || `Education #${index + 1}`;
      if (!edu.degree) {
        questions.push({
          id: `education.${index}.degree`,
          sectionKey: 'education',
          label: `${refName} — Degree`,
          prompt: `What degree or program was completed at "${refName}"?`,
          inputType: 'text',
          placeholder: 'e.g. B.S. in Computer Science',
          target: { kind: 'education', index, field: 'degree' },
        });
      }
      if (!edu.institution) {
        questions.push({
          id: `education.${index}.institution`,
          sectionKey: 'education',
          label: `${refName} — Institution`,
          prompt: `Which school or institution awarded "${refName}"?`,
          inputType: 'text',
          placeholder: 'e.g. University of Texas at Austin',
          target: { kind: 'education', index, field: 'institution' },
        });
      }
      if (!edu.dates) {
        questions.push({
          id: `education.${index}.dates`,
          sectionKey: 'education',
          label: `${refName} — Dates`,
          prompt: `What graduation year or date range applies to "${refName}"?`,
          inputType: 'text',
          placeholder: 'e.g. 2016 – 2020',
          target: { kind: 'education', index, field: 'dates' },
        });
      }
    });
  }

  return questions;
}

export function applyQuestionAnswer(
  resume: ResumeData,
  question: MissingFieldQuestion,
  rawAnswer: string
): ResumeData {
  const answer = rawAnswer.trim();
  if (!answer) return resume;

  const next: ResumeData = structuredClone(resume);
  const { target } = question;

  if (target.kind === 'contact') {
    next.contact[target.field] = answer;
    return next;
  }

  if (target.kind === 'summary') {
    next.summary.text = answer;
    return next;
  }

  if (target.kind === 'skills_empty') {
    const items = answer
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length > 0) {
      next.skills.groups.push({ category: 'Core Skills', items });
    }
    return next;
  }

  if (target.kind === 'projects_empty') {
    const parsed = parsePastedProjects(answer);
    if (parsed.length > 0) {
      next.projects.items.push(...parsed);
    }
    return next;
  }

  if (target.kind === 'experience') {
    const entry = next.experience.items[target.index];
    if (!entry) return resume;
    if (target.field === 'bullets') {
      entry.bullets = answer
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);
    } else {
      entry[target.field] = answer;
    }
    return next;
  }

  if (target.kind === 'projects') {
    const entry = next.projects.items[target.index];
    if (!entry) return resume;
    if (target.field === 'techStack') {
      entry.techStack = answer
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (
      target.field === 'outcomes' ||
      target.field === 'responsibilities'
    ) {
      entry[target.field] = answer
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);
    } else {
      entry[target.field] = answer;
    }
    return next;
  }

  if (target.kind === 'education') {
    const entry = next.education.items[target.index];
    if (!entry) return resume;
    entry[target.field] = answer;
    return next;
  }

  return next;
}
