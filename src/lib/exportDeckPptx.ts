import PptxGenJS from 'pptxgenjs';
import type { ResumeData, TemplateLayout } from '@/src/types/resume';
import {
  buildDeckContentModel,
  type PptDeckConfig,
  type SlideConfig,
} from '@/src/lib/pptDeck';

function c(hex: string): string {
  const clean = (hex || '').replace('#', '').trim().toUpperCase();
  return clean.length === 6 ? clean : '111827';
}

function safeFileName(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9_\- ]+/g, '')
      .replace(/\s+/g, '_') || 'Resume'
  );
}

function clip(text: string, max: number): string {
  const t = (text || '').trim();
  return t.length > max ? `${t.slice(0, max - 1).trim()}…` : t;
}

const FONT = 'Calibri';
const W = 10;
const H = 5.625;
const M = 0.55;

function addTopBar(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  primaryHex: string,
  secondaryHex: string
) {
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: W * 0.72,
    h: 0.1,
    fill: { color: c(primaryHex) },
    line: { color: c(primaryHex), width: 0 },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: W * 0.72,
    y: 0,
    w: W * 0.28,
    h: 0.1,
    fill: { color: c(secondaryHex) },
    line: { color: c(secondaryHex), width: 0 },
  });
}

function addFooter(
  slide: PptxGenJS.Slide,
  name: string,
  index: number,
  total: number
) {
  slide.addText(name, {
    x: M,
    y: H - 0.34,
    w: 5.5,
    h: 0.22,
    fontFace: FONT,
    fontSize: 8.5,
    color: '94A3B8',
  });
  slide.addText(`${index + 1} / ${total}`, {
    x: W - M - 1.2,
    y: H - 0.34,
    w: 1.2,
    h: 0.22,
    fontFace: FONT,
    fontSize: 8.5,
    color: '94A3B8',
    align: 'right',
  });
}

function addSlideHeader(
  slide: PptxGenJS.Slide,
  cfg: SlideConfig,
  primaryHex: string,
  kicker?: string
) {
  if (kicker) {
    slide.addText(kicker.toUpperCase(), {
      x: M,
      y: 0.28,
      w: W - M * 2,
      h: 0.2,
      fontFace: FONT,
      fontSize: 8.5,
      bold: true,
      color: c(primaryHex),
    });
  }
  slide.addText(clip(cfg.title, 72), {
    x: M,
    y: kicker ? 0.46 : 0.32,
    w: W - M * 2,
    h: 0.42,
    fontFace: FONT,
    fontSize: 21,
    bold: true,
    color: '0F172A',
  });
  if (cfg.subtitle.trim()) {
    slide.addText(clip(cfg.subtitle, 120), {
      x: M,
      y: kicker ? 0.87 : 0.74,
      w: W - M * 2,
      h: 0.24,
      fontFace: FONT,
      fontSize: 10,
      color: '64748B',
    });
  }
}

function addPhotoBox(
  slide: PptxGenJS.Slide,
  photoDataUrl: string | null | undefined,
  x: number,
  y: number,
  size: number
) {
  if (!photoDataUrl || !photoDataUrl.startsWith('data:image/')) return;
  try {
    slide.addImage({
      data: photoDataUrl,
      x,
      y,
      w: size,
      h: size,
    });
  } catch {
    // Gracefully skip invalid embedded image bytes
  }
}

export async function exportDeckToPptx(
  resume: ResumeData,
  layout: TemplateLayout,
  config: PptDeckConfig
): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  const baseName = resume.contact.fullName?.trim() || 'Candidate';
  pptx.author = baseName;
  pptx.title = `${baseName} — Executive Deck`;

  const totalSlides = config.slides.length;

  config.slides.forEach((cfg, slideIdx) => {
    const model = buildDeckContentModel(
      resume,
      layout,
      config.accentHex,
      cfg.hideOrgNames
    );
    const primary = c(model.accent.value);
    const secondary = c(model.accent.secondary);
    const tintBg = c(model.accent.tintBg);
    const softBorder = c(model.accent.softBorder);

    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    addTopBar(pptx, slide, model.accent.value, model.accent.secondary);

    // ─── TOPIC 1: SUMMARY & TIMELINE ───
    if (cfg.topic === 'summary-timeline') {
      const hasPhoto = Boolean(cfg.showPhoto && model.photoDataUrl);
      if (cfg.designId === 'kpi-banner') {
        slide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0.1,
          w: W,
          h: 1.55,
          fill: { color: primary },
          line: { color: primary, width: 0 },
        });
        slide.addText(model.name, {
          x: M,
          y: 0.34,
          w: hasPhoto ? 7.4 : W - M * 2,
          h: 0.52,
          fontFace: FONT,
          fontSize: 28,
          bold: true,
          color: 'FFFFFF',
        });
        if (model.headline) {
          slide.addText(clip(model.headline, 95), {
            x: M,
            y: 0.86,
            w: hasPhoto ? 7.4 : W - M * 2,
            h: 0.32,
            fontFace: FONT,
            fontSize: 12.5,
            color: 'E2E8F0',
          });
        }
        if (model.contactLine) {
          slide.addText(clip(model.contactLine, 120), {
            x: M,
            y: 1.2,
            w: hasPhoto ? 7.4 : W - M * 2,
            h: 0.24,
            fontFace: FONT,
            fontSize: 9.5,
            color: 'CBD5E1',
          });
        }
        if (hasPhoto) addPhotoBox(slide, model.photoDataUrl, W - M - 1.15, 0.28, 1.15);

        // KPI tiles
        const kpiW = (W - M * 2 - (model.kpis.length - 1) * 0.18) / Math.max(1, model.kpis.length);
        model.kpis.forEach((k, i) => {
          const kx = M + i * (kpiW + 0.18);
          slide.addShape(pptx.ShapeType.rect, {
            x: kx,
            y: 1.88,
            w: kpiW,
            h: 0.78,
            fill: { color: tintBg },
            line: { color: softBorder, width: 0.75 },
          });
          slide.addText(k.value, {
            x: kx + 0.16,
            y: 1.98,
            w: kpiW - 0.32,
            h: 0.34,
            fontFace: FONT,
            fontSize: 18,
            bold: true,
            color: primary,
          });
          slide.addText(k.label.toUpperCase(), {
            x: kx + 0.16,
            y: 2.34,
            w: kpiW - 0.32,
            h: 0.22,
            fontFace: FONT,
            fontSize: 8.5,
            bold: true,
            color: '475569',
          });
        });

        // Summary + Career span bar
        slide.addText(clip(model.summaryText || cfg.subtitle, 460), {
          x: M,
          y: 2.88,
          w: 4.5,
          h: 1.95,
          fontFace: FONT,
          fontSize: 11,
          color: '334155',
          valign: 'top',
          lineSpacingMultiple: 1.28,
        });
        slide.addText('EXPERIENCE MIX (MOST RECENT FIRST)', {
          x: 5.35,
          y: 2.88,
          w: 4.1,
          h: 0.24,
          fontFace: FONT,
          fontSize: 8.5,
          bold: true,
          color: secondary,
        });
        let by = 3.2;
        model.roleBars.slice(0, 4).forEach((rb) => {
          slide.addText(clip(rb.label, 34), {
            x: 5.35,
            y: by,
            w: 3.1,
            h: 0.22,
            fontFace: FONT,
            fontSize: 9.5,
            bold: true,
            color: '0F172A',
          });
          slide.addText(rb.display, {
            x: 8.45,
            y: by,
            w: 1.0,
            h: 0.22,
            fontFace: FONT,
            fontSize: 9,
            color: '475569',
            align: 'right',
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: 5.35,
            y: by + 0.22,
            w: 4.1,
            h: 0.13,
            fill: { color: 'E2E8F0' },
            line: { color: 'E2E8F0', width: 0 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: 5.35,
            y: by + 0.22,
            w: (4.1 * rb.pct) / 100,
            h: 0.13,
            fill: { color: c(rb.color) },
            line: { color: c(rb.color), width: 0 },
          });
          by += 0.44;
        });
      } else if (cfg.designId === 'split-profile') {
        // Left accent-tinted profile rail + right story & role-group bars
        const railW = 3.2;
        slide.addShape(pptx.ShapeType.rect, {
          x: M,
          y: 0.34,
          w: railW,
          h: 4.62,
          fill: { color: tintBg },
          line: { color: softBorder, width: 0.75 },
        });
        let ry = 0.56;
        if (hasPhoto) {
          addPhotoBox(slide, model.photoDataUrl, M + 0.24, ry, 1.15);
          ry += 1.3;
        }
        slide.addText(clip(model.name, 40), {
          x: M + 0.24,
          y: ry,
          w: railW - 0.48,
          h: 0.62,
          fontFace: FONT,
          fontSize: 19,
          bold: true,
          color: '0F172A',
          valign: 'top',
        });
        ry += 0.66;
        if (model.headline) {
          slide.addText(clip(model.headline, 72), {
            x: M + 0.24,
            y: ry,
            w: railW - 0.48,
            h: 0.48,
            fontFace: FONT,
            fontSize: 10.5,
            bold: true,
            color: primary,
            valign: 'top',
          });
          ry += 0.5;
        }
        if (model.contactLine) {
          slide.addText(clip(model.contactLine, 110), {
            x: M + 0.24,
            y: ry,
            w: railW - 0.48,
            h: 0.55,
            fontFace: FONT,
            fontSize: 8.5,
            color: '475569',
            valign: 'top',
          });
        }
        slide.addShape(pptx.ShapeType.line, {
          x: M + 0.24,
          y: 3.68,
          w: railW - 0.48,
          h: 0,
          line: { color: softBorder, width: 0.75 },
        });
        model.kpis.slice(0, 4).forEach((k, i) => {
          const kx = M + 0.24 + (i % 2) * 1.4;
          const ky = 3.82 + Math.floor(i / 2) * 0.56;
          slide.addText(k.value, {
            x: kx,
            y: ky,
            w: 1.32,
            h: 0.28,
            fontFace: FONT,
            fontSize: 13.5,
            bold: true,
            color: primary,
          });
          slide.addText(k.label.toUpperCase(), {
            x: kx,
            y: ky + 0.27,
            w: 1.32,
            h: 0.18,
            fontFace: FONT,
            fontSize: 7.5,
            bold: true,
            color: '64748B',
          });
        });

        const rx = M + railW + 0.42;
        const rw = W - rx - M;
        slide.addText('EXECUTIVE PROFILE', {
          x: rx,
          y: 0.42,
          w: rw,
          h: 0.24,
          fontFace: FONT,
          fontSize: 9,
          bold: true,
          color: primary,
        });
        slide.addText(clip(model.summaryText || cfg.subtitle, 480), {
          x: rx,
          y: 0.72,
          w: rw,
          h: 1.95,
          fontFace: FONT,
          fontSize: 11,
          color: '334155',
          valign: 'top',
          lineSpacingMultiple: 1.3,
        });
        slide.addText('EXPERIENCE MIX (LATEST FIRST)', {
          x: rx,
          y: 2.86,
          w: rw,
          h: 0.24,
          fontFace: FONT,
          fontSize: 9,
          bold: true,
          color: secondary,
        });
        let by = 3.18;
        model.roleBars.slice(0, 4).forEach((rb) => {
          slide.addText(clip(rb.label, 38), {
            x: rx,
            y: by,
            w: rw - 1.0,
            h: 0.22,
            fontFace: FONT,
            fontSize: 9.8,
            bold: true,
            color: '0F172A',
          });
          slide.addText(rb.display, {
            x: rx + rw - 1.0,
            y: by,
            w: 1.0,
            h: 0.22,
            fontFace: FONT,
            fontSize: 9.2,
            color: '475569',
            align: 'right',
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: rx,
            y: by + 0.22,
            w: rw,
            h: 0.13,
            fill: { color: 'F1F5F9' },
            line: { color: 'E2E8F0', width: 0.3 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: rx,
            y: by + 0.22,
            w: (rw * rb.pct) / 100,
            h: 0.13,
            fill: { color: c(rb.color) },
            line: { color: c(rb.color), width: 0 },
          });
          by += 0.45;
        });
      } else {
        // White executive masthead (hero-timeline, editorial-arc)
        const textW = hasPhoto ? 7.45 : W - M * 2;
        slide.addText(model.name, {
          x: M,
          y: 0.36,
          w: textW,
          h: 0.54,
          fontFace: FONT,
          fontSize: 28,
          bold: true,
          color: '0F172A',
        });
        if (model.headline) {
          slide.addText(clip(model.headline, 95), {
            x: M,
            y: 0.88,
            w: textW,
            h: 0.32,
            fontFace: FONT,
            fontSize: 13,
            bold: true,
            color: primary,
          });
        }
        if (model.contactLine) {
          slide.addText(clip(model.contactLine, 120), {
            x: M,
            y: 1.21,
            w: textW,
            h: 0.24,
            fontFace: FONT,
            fontSize: 9.5,
            color: '64748B',
          });
        }
        if (hasPhoto) addPhotoBox(slide, model.photoDataUrl, W - M - 1.15, 0.32, 1.15);

        slide.addShape(pptx.ShapeType.line, {
          x: M,
          y: 1.56,
          w: W - M * 2,
          h: 0,
          line: { color: softBorder, width: 1 },
        });

        if (cfg.designId === 'editorial-arc') {
          slide.addText('EXECUTIVE SUMMARY', {
            x: M,
            y: 1.78,
            w: 4.3,
            h: 0.24,
            fontFace: FONT,
            fontSize: 9,
            bold: true,
            color: primary,
          });
          slide.addText(clip(model.summaryText || cfg.subtitle, 600), {
            x: M,
            y: 2.06,
            w: 4.3,
            h: 2.75,
            fontFace: FONT,
            fontSize: 11.5,
            color: '334155',
            valign: 'top',
            lineSpacingMultiple: 1.32,
          });
          slide.addText('RECENT CAREER ARC', {
            x: 5.25,
            y: 1.78,
            w: 4.2,
            h: 0.24,
            fontFace: FONT,
            fontSize: 9,
            bold: true,
            color: secondary,
          });
          slide.addShape(pptx.ShapeType.line, {
            x: 5.38,
            y: 2.16,
            w: 0,
            h: 2.45,
            line: { color: softBorder, width: 1.5 },
          });
          let my = 2.12;
          model.timelines.slice(0, 4).forEach((t) => {
            slide.addShape(pptx.ShapeType.ellipse, {
              x: 5.3,
              y: my + 0.05,
              w: 0.16,
              h: 0.16,
              fill: { color: c(t.color) },
              line: { color: 'FFFFFF', width: 1 },
            });
            slide.addText(clip(`${t.label}${t.dates ? ` · ${t.dates}` : ''}`, 46), {
              x: 5.58,
              y: my,
              w: 3.85,
              h: 0.25,
              fontFace: FONT,
              fontSize: 10.5,
              bold: true,
              color: '0F172A',
            });
            slide.addText(clip(t.secondary || t.highlight, 68), {
              x: 5.58,
              y: my + 0.24,
              w: 3.85,
              h: 0.28,
              fontFace: FONT,
              fontSize: 9.2,
              color: '475569',
            });
            my += 0.68;
          });
        } else {
          // hero-timeline or split-profile
          const kpiW =
            (W - M * 2 - (model.kpis.length - 1) * 0.15) /
            Math.max(1, model.kpis.length);
          model.kpis.forEach((k, i) => {
            const kx = M + i * (kpiW + 0.15);
            slide.addShape(pptx.ShapeType.rect, {
              x: kx,
              y: 1.72,
              w: kpiW,
              h: 0.68,
              fill: { color: tintBg },
              line: { color: softBorder, width: 0.6 },
            });
            slide.addText(k.value, {
              x: kx + 0.14,
              y: 1.8,
              w: kpiW - 0.28,
              h: 0.3,
              fontFace: FONT,
              fontSize: 16,
              bold: true,
              color: primary,
            });
            slide.addText(k.label.toUpperCase(), {
              x: kx + 0.14,
              y: 2.11,
              w: kpiW - 0.28,
              h: 0.2,
              fontFace: FONT,
              fontSize: 8,
              bold: true,
              color: '475569',
            });
          });

          slide.addText('CAREER SUMMARY', {
            x: M,
            y: 2.6,
            w: 4.35,
            h: 0.22,
            fontFace: FONT,
            fontSize: 9,
            bold: true,
            color: primary,
          });
          slide.addText(clip(model.summaryText || cfg.subtitle, 500), {
            x: M,
            y: 2.86,
            w: 4.35,
            h: 2.05,
            fontFace: FONT,
            fontSize: 10.8,
            color: '334155',
            valign: 'top',
            lineSpacingMultiple: 1.28,
          });

          slide.addShape(pptx.ShapeType.rect, {
            x: 5.18,
            y: 2.58,
            w: 4.27,
            h: 2.35,
            fill: { color: tintBg },
            line: { color: softBorder, width: 0.75 },
          });
          slide.addText('EXPERIENCE MIX (LATEST FIRST)', {
            x: 5.38,
            y: 2.74,
            w: 3.85,
            h: 0.22,
            fontFace: FONT,
            fontSize: 8.5,
            bold: true,
            color: secondary,
          });
          let by = 3.06;
          model.roleBars.slice(0, 4).forEach((rb) => {
            slide.addText(clip(rb.label, 30), {
              x: 5.38,
              y: by,
              w: 2.95,
              h: 0.2,
              fontFace: FONT,
              fontSize: 9.5,
              bold: true,
              color: '0F172A',
            });
            slide.addText(rb.display, {
              x: 8.33,
              y: by,
              w: 0.92,
              h: 0.2,
              fontFace: FONT,
              fontSize: 9,
              color: '475569',
              align: 'right',
            });
            slide.addShape(pptx.ShapeType.rect, {
              x: 5.38,
              y: by + 0.21,
              w: 3.87,
              h: 0.13,
              fill: { color: 'FFFFFF' },
              line: { color: softBorder, width: 0.3 },
            });
            slide.addShape(pptx.ShapeType.rect, {
              x: 5.38,
              y: by + 0.21,
              w: (3.87 * rb.pct) / 100,
              h: 0.13,
              fill: { color: c(rb.color) },
              line: { color: c(rb.color), width: 0 },
            });
            by += 0.44;
          });
        }
      }
    }

    // ─── TOPIC 2: CUSTOMERS / ENGAGEMENTS & TIMELINES ───
    else if (cfg.topic === 'customers-timeline') {
      addSlideHeader(slide, cfg, model.accent.value, 'Career & Engagements');
      const items = model.timelines.slice(0, 5);

      if (cfg.designId === 'gantt-matrix') {
        const span = Math.max(1, model.maxYear - model.minYear + 1);
        const labelW = 2.6;
        const barX = M + labelW;
        const barW = W - M * 2 - labelW - 1.1;

        // Year axis header
        slide.addText(String(model.minYear), {
          x: barX,
          y: 1.24,
          w: 0.8,
          h: 0.2,
          fontFace: FONT,
          fontSize: 8.5,
          color: '64748B',
        });
        slide.addText(String(model.maxYear), {
          x: barX + barW - 0.8,
          y: 1.24,
          w: 0.8,
          h: 0.2,
          fontFace: FONT,
          fontSize: 8.5,
          color: '64748B',
          align: 'right',
        });
        slide.addShape(pptx.ShapeType.line, {
          x: M,
          y: 1.48,
          w: W - M * 2,
          h: 0,
          line: { color: softBorder, width: 0.75 },
        });

        let ry = 1.62;
        const stepH = Math.min(0.7, 3.35 / Math.max(1, items.length));
        items.forEach((t) => {
          slide.addText(clip(t.label, 30), {
            x: M,
            y: ry + 0.04,
            w: labelW - 0.14,
            h: 0.24,
            fontFace: FONT,
            fontSize: 10,
            bold: true,
            color: '0F172A',
          });
          slide.addText(clip(t.secondary, 32), {
            x: M,
            y: ry + 0.27,
            w: labelW - 0.14,
            h: 0.2,
            fontFace: FONT,
            fontSize: 8.5,
            color: '64748B',
          });
          // Track
          slide.addShape(pptx.ShapeType.rect, {
            x: barX,
            y: ry + 0.17,
            w: barW,
            h: 0.2,
            fill: { color: 'F1F5F9' },
            line: { color: 'E2E8F0', width: 0.3 },
          });
          const xFrac = Math.max(0, (t.startYear - model.minYear) / span);
          const wFrac = Math.max(0.08, (t.endYear - t.startYear + 1) / span);
          slide.addShape(pptx.ShapeType.rect, {
            x: barX + barW * xFrac,
            y: ry + 0.17,
            w: Math.min(barW * (1 - xFrac), barW * wFrac),
            h: 0.2,
            fill: { color: c(t.color) },
            line: { color: c(t.color), width: 0 },
          });
          slide.addText(t.dates, {
            x: barX + barW + 0.1,
            y: ry + 0.14,
            w: 1.0,
            h: 0.25,
            fontFace: FONT,
            fontSize: 8.5,
            color: '475569',
            align: 'right',
          });
          ry += stepH;
        });
      } else if (cfg.designId === 'chronology-track') {
        const trackItems = items.slice(0, 4);
        const colW = (W - M * 2 - (trackItems.length - 1) * 0.22) / Math.max(1, trackItems.length);
        slide.addShape(pptx.ShapeType.line, {
          x: M + 0.2,
          y: 2.1,
          w: W - M * 2 - 0.4,
          h: 0,
          line: { color: primary, width: 2 },
        });
        trackItems.forEach((t, i) => {
          const tx = M + i * (colW + 0.22);
          slide.addText(t.dates, {
            x: tx,
            y: 1.58,
            w: colW,
            h: 0.32,
            fontFace: FONT,
            fontSize: 9.5,
            bold: true,
            color: c(t.color),
          });
          slide.addShape(pptx.ShapeType.ellipse, {
            x: tx + 0.08,
            y: 1.98,
            w: 0.24,
            h: 0.24,
            fill: { color: c(t.color) },
            line: { color: 'FFFFFF', width: 1.5 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: tx,
            y: 2.42,
            w: colW,
            h: 2.45,
            fill: { color: tintBg },
            line: { color: softBorder, width: 0.6 },
          });
          slide.addText(clip(t.label, 30), {
            x: tx + 0.14,
            y: 2.58,
            w: colW - 0.28,
            h: 0.42,
            fontFace: FONT,
            fontSize: 11.5,
            bold: true,
            color: '0F172A',
          });
          slide.addText(clip(t.secondary, 40), {
            x: tx + 0.14,
            y: 3.02,
            w: colW - 0.28,
            h: 0.32,
            fontFace: FONT,
            fontSize: 9,
            color: primary,
          });
          slide.addText(clip(t.highlight, 145), {
            x: tx + 0.14,
            y: 3.42,
            w: colW - 0.28,
            h: 1.28,
            fontFace: FONT,
            fontSize: 9.2,
            color: '334155',
            valign: 'top',
          });
        });
      } else if (cfg.designId === 'table-summary') {
        const rows: PptxGenJS.TableRow[] = [
          [
            { text: cfg.hideOrgNames ? 'ROLE FOCUS' : 'CUSTOMER / ORG', options: { bold: true, color: 'FFFFFF', fill: { color: primary }, fontSize: 9 } },
            { text: cfg.hideOrgNames ? 'REGION / SCOPE' : 'ROLE', options: { bold: true, color: 'FFFFFF', fill: { color: primary }, fontSize: 9 } },
            { text: 'TIMELINE', options: { bold: true, color: 'FFFFFF', fill: { color: primary }, fontSize: 9 } },
            { text: 'HIGHLIGHT', options: { bold: true, color: 'FFFFFF', fill: { color: primary }, fontSize: 9 } },
          ],
          ...items.map((t, idx) => [
            { text: clip(t.label, 28), options: { bold: true, color: '0F172A', fill: { color: idx % 2 ? 'FFFFFF' : tintBg }, fontSize: 9.5 } },
            { text: clip(t.secondary, 30), options: { color: '334155', fill: { color: idx % 2 ? 'FFFFFF' : tintBg }, fontSize: 9 } },
            { text: t.dates, options: { color: '475569', fill: { color: idx % 2 ? 'FFFFFF' : tintBg }, fontSize: 9 } },
            { text: clip(t.highlight, 95), options: { color: '334155', fill: { color: idx % 2 ? 'FFFFFF' : tintBg }, fontSize: 8.8 } },
          ]),
        ];
        slide.addTable(rows, {
          x: M,
          y: 1.35,
          w: W - M * 2,
          colW: [2.0, 1.9, 1.4, 3.6],
          border: { color: softBorder, pt: 0.5 },
          valign: 'middle',
          rowH: 0.62,
        });
      } else {
        // engagement-cards (2x2)
        const cards = items.slice(0, 4);
        const cw = (W - M * 2 - 0.28) / 2;
        const ch = 1.72;
        cards.forEach((t, i) => {
          const cx = M + (i % 2) * (cw + 0.28);
          const cy = 1.35 + Math.floor(i / 2) * (ch + 0.22);
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: cy,
            w: cw,
            h: ch,
            fill: { color: 'FFFFFF' },
            line: { color: softBorder, width: 0.75 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: cy,
            w: cw,
            h: 0.08,
            fill: { color: c(t.color) },
            line: { color: c(t.color), width: 0 },
          });
          slide.addText(t.dates, {
            x: cx + 0.2,
            y: cy + 0.18,
            w: cw - 0.4,
            h: 0.2,
            fontFace: FONT,
            fontSize: 8.5,
            bold: true,
            color: c(t.color),
          });
          slide.addText(clip(t.label, 38), {
            x: cx + 0.2,
            y: cy + 0.39,
            w: cw - 0.4,
            h: 0.3,
            fontFace: FONT,
            fontSize: 12.5,
            bold: true,
            color: '0F172A',
          });
          slide.addText(clip(t.secondary, 44), {
            x: cx + 0.2,
            y: cy + 0.7,
            w: cw - 0.4,
            h: 0.22,
            fontFace: FONT,
            fontSize: 9.5,
            color: '475569',
          });
          slide.addText(clip(t.highlight, 130), {
            x: cx + 0.2,
            y: cy + 0.98,
            w: cw - 0.4,
            h: 0.62,
            fontFace: FONT,
            fontSize: 9.5,
            color: '334155',
            valign: 'top',
          });
        });
      }
    }

    // ─── TOPIC 3: KEY PROJECTS & OUTCOMES ───
    else if (cfg.topic === 'key-projects') {
      addSlideHeader(slide, cfg, model.accent.value, 'Selected Portfolio');
      const projs = model.projects.slice(0, cfg.designId === 'spotlight-columns' ? 3 : 4);

      if (projs.length === 0) {
        slide.addText('Add key projects in Step 4 to populate this slide.', {
          x: M,
          y: 2.2,
          w: W - M * 2,
          h: 0.5,
          fontFace: FONT,
          fontSize: 13,
          color: '64748B',
          align: 'center',
        });
      } else if (cfg.designId === 'spotlight-columns') {
        const cw = (W - M * 2 - 0.28 * 2) / 3;
        projs.forEach((p, i) => {
          const cx = M + i * (cw + 0.28);
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: 1.35,
            w: cw,
            h: 3.62,
            fill: { color: tintBg },
            line: { color: softBorder, width: 0.75 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: 1.35,
            w: cw,
            h: 0.08,
            fill: { color: i === 0 ? primary : secondary },
            line: { color: i === 0 ? primary : secondary, width: 0 },
          });
          slide.addText(clip(p.domain || p.dates || `Project ${i + 1}`, 26).toUpperCase(), {
            x: cx + 0.18,
            y: 1.54,
            w: cw - 0.36,
            h: 0.2,
            fontFace: FONT,
            fontSize: 8,
            bold: true,
            color: primary,
          });
          slide.addText(clip(p.name || `Project ${i + 1}`, 44), {
            x: cx + 0.18,
            y: 1.76,
            w: cw - 0.36,
            h: 0.52,
            fontFace: FONT,
            fontSize: 12,
            bold: true,
            color: '0F172A',
            valign: 'top',
          });
          slide.addText(clip(p.responsibilities[0] || '', 140), {
            x: cx + 0.18,
            y: 2.34,
            w: cw - 0.36,
            h: 1.05,
            fontFace: FONT,
            fontSize: 9.2,
            color: '334155',
            valign: 'top',
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: cx + 0.16,
            y: 3.55,
            w: cw - 0.32,
            h: 1.24,
            fill: { color: 'FFFFFF' },
            line: { color: softBorder, width: 0.5 },
          });
          slide.addText('KEY OUTCOME', {
            x: cx + 0.28,
            y: 3.66,
            w: cw - 0.56,
            h: 0.18,
            fontFace: FONT,
            fontSize: 7.5,
            bold: true,
            color: secondary,
          });
          slide.addText(clip(p.outcomes.slice(0, 2).join('\n• '), 130) || 'Delivered on scope', {
            x: cx + 0.28,
            y: 3.87,
            w: cw - 0.56,
            h: 0.82,
            fontFace: FONT,
            fontSize: 9,
            color: '0F172A',
            valign: 'top',
          });
        });
      } else if (cfg.designId === 'impact-rows') {
        let ry = 1.32;
        const rh = Math.min(0.92, 3.7 / Math.max(1, projs.length));
        projs.forEach((p, i) => {
          slide.addShape(pptx.ShapeType.rect, {
            x: M,
            y: ry,
            w: W - M * 2,
            h: rh - 0.12,
            fill: { color: 'FFFFFF' },
            line: { color: softBorder, width: 0.6 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: M,
            y: ry,
            w: 0.08,
            h: rh - 0.12,
            fill: { color: i % 2 === 0 ? primary : secondary },
            line: { color: i % 2 === 0 ? primary : secondary, width: 0 },
          });
          slide.addText(clip(p.name || `Project ${i + 1}`, 48), {
            x: M + 0.22,
            y: ry + 0.1,
            w: 4.5,
            h: 0.28,
            fontFace: FONT,
            fontSize: 11,
            bold: true,
            color: '0F172A',
          });
          slide.addText(clip(p.techStack.slice(0, 5).join(' · '), 60), {
            x: M + 0.22,
            y: ry + 0.4,
            w: 4.5,
            h: 0.22,
            fontFace: FONT,
            fontSize: 8.5,
            color: '64748B',
          });
          slide.addText(clip(p.outcomes[0] || p.responsibilities[0] || '', 95), {
            x: M + 4.85,
            y: ry + 0.12,
            w: 3.9,
            h: rh - 0.34,
            fontFace: FONT,
            fontSize: 9.5,
            color: '0F172A',
            valign: 'middle',
          });
          ry += rh;
        });
      } else if (cfg.designId === 'hero-featured') {
        const hero = projs[0];
        const rest = projs.slice(1, 4);
        slide.addShape(pptx.ShapeType.rect, {
          x: M,
          y: 1.32,
          w: W - M * 2,
          h: 2.15,
          fill: { color: tintBg },
          line: { color: softBorder, width: 0.75 },
        });
        slide.addText('FEATURED KEY PROJECT', {
          x: M + 0.24,
          y: 1.48,
          w: 4,
          h: 0.2,
          fontFace: FONT,
          fontSize: 8.5,
          bold: true,
          color: primary,
        });
        slide.addText(clip(hero.name || 'Flagship Initiative', 64), {
          x: M + 0.24,
          y: 1.7,
          w: 5.4,
          h: 0.42,
          fontFace: FONT,
          fontSize: 16,
          bold: true,
          color: '0F172A',
        });
        slide.addText(clip(hero.responsibilities.slice(0, 2).join(' · '), 210), {
          x: M + 0.24,
          y: 2.18,
          w: 5.4,
          h: 1.08,
          fontFace: FONT,
          fontSize: 10,
          color: '334155',
          valign: 'top',
        });
        slide.addShape(pptx.ShapeType.rect, {
          x: 6.35,
          y: 1.5,
          w: 2.9,
          h: 1.78,
          fill: { color: 'FFFFFF' },
          line: { color: softBorder, width: 0.5 },
        });
        slide.addText('OUTCOMES', {
          x: 6.53,
          y: 1.62,
          w: 2.5,
          h: 0.2,
          fontFace: FONT,
          fontSize: 8,
          bold: true,
          color: secondary,
        });
        slide.addText(clip(hero.outcomes.slice(0, 3).map((o) => `• ${o}`).join('\n'), 180) || 'Delivered impact', {
          x: 6.53,
          y: 1.86,
          w: 2.55,
          h: 1.3,
          fontFace: FONT,
          fontSize: 9.2,
          color: '0F172A',
          valign: 'top',
        });
        if (rest.length > 0) {
          const rw = (W - M * 2 - (rest.length - 1) * 0.22) / rest.length;
          rest.forEach((p, idx) => {
            const rx = M + idx * (rw + 0.22);
            slide.addShape(pptx.ShapeType.rect, {
              x: rx,
              y: 3.68,
              w: rw,
              h: 1.3,
              fill: { color: 'FFFFFF' },
              line: { color: softBorder, width: 0.6 },
            });
            slide.addText(clip(p.name || `Project ${idx + 2}`, 34), {
              x: rx + 0.16,
              y: 3.82,
              w: rw - 0.32,
              h: 0.34,
              fontFace: FONT,
              fontSize: 10.5,
              bold: true,
              color: '0F172A',
            });
            slide.addText(clip(p.outcomes[0] || p.responsibilities[0] || '', 90), {
              x: rx + 0.16,
              y: 4.2,
              w: rw - 0.32,
              h: 0.62,
              fontFace: FONT,
              fontSize: 8.8,
              color: '475569',
            });
          });
        }
      } else {
        // project-grid (2x2)
        const cw = (W - M * 2 - 0.28) / 2;
        const ch = 1.76;
        projs.forEach((p, i) => {
          const cx = M + (i % 2) * (cw + 0.28);
          const cy = 1.32 + Math.floor(i / 2) * (ch + 0.22);
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: cy,
            w: cw,
            h: ch,
            fill: { color: 'FFFFFF' },
            line: { color: softBorder, width: 0.75 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: cy,
            w: cw,
            h: 0.08,
            fill: { color: i % 2 === 0 ? primary : secondary },
            line: { color: i % 2 === 0 ? primary : secondary, width: 0 },
          });
          slide.addText(clip([p.domain, p.dates].filter(Boolean).join(' · ') || `KEY PROJECT ${i + 1}`, 38).toUpperCase(), {
            x: cx + 0.18,
            y: cy + 0.16,
            w: cw - 0.36,
            h: 0.18,
            fontFace: FONT,
            fontSize: 7.5,
            bold: true,
            color: primary,
          });
          slide.addText(clip(p.name || `Project ${i + 1}`, 46), {
            x: cx + 0.18,
            y: cy + 0.35,
            w: cw - 0.36,
            h: 0.3,
            fontFace: FONT,
            fontSize: 11.5,
            bold: true,
            color: '0F172A',
          });
          slide.addText(clip(p.responsibilities[0] || '', 110), {
            x: cx + 0.18,
            y: cy + 0.68,
            w: cw - 0.36,
            h: 0.42,
            fontFace: FONT,
            fontSize: 8.8,
            color: '475569',
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: cx + 0.16,
            y: cy + 1.15,
            w: cw - 0.32,
            h: 0.46,
            fill: { color: tintBg },
            line: { color: softBorder, width: 0.4 },
          });
          slide.addText(clip(p.outcomes[0] || p.techStack.slice(0, 4).join(' · ') || 'Key deliverable', 80), {
            x: cx + 0.26,
            y: cy + 1.2,
            w: cw - 0.52,
            h: 0.36,
            fontFace: FONT,
            fontSize: 8.8,
            bold: true,
            color: '0F172A',
            valign: 'middle',
          });
        });
      }
    }

    // ─── TOPIC 4: SKILLS & CAPABILITIES ───
    else if (cfg.topic === 'skills-capabilities') {
      addSlideHeader(slide, cfg, model.accent.value, 'Capabilities');
      const groups = model.skillGroups.slice(0, cfg.designId === 'matrix-grid' ? 6 : 4);

      if (cfg.designId === 'proficiency-bars' && model.rankedSkills.length > 0) {
        let sy = 1.4;
        model.rankedSkills.slice(0, 6).forEach((sk, idx) => {
          slide.addText(clip(sk.name, 28), {
            x: M,
            y: sy,
            w: 2.3,
            h: 0.28,
            fontFace: FONT,
            fontSize: 10.5,
            bold: true,
            color: '0F172A',
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: M + 2.45,
            y: sy + 0.05,
            w: 5.4,
            h: 0.2,
            fill: { color: tintBg },
            line: { color: softBorder, width: 0.3 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: M + 2.45,
            y: sy + 0.05,
            w: (5.4 * sk.pct) / 100,
            h: 0.2,
            fill: { color: idx % 2 === 0 ? primary : secondary },
            line: { color: idx % 2 === 0 ? primary : secondary, width: 0 },
          });
          slide.addText(`${sk.years} yrs`, {
            x: W - M - 0.9,
            y: sy,
            w: 0.9,
            h: 0.28,
            fontFace: FONT,
            fontSize: 10,
            bold: true,
            color: '334155',
            align: 'right',
          });
          sy += 0.56;
        });
      } else {
        const cols = cfg.designId === 'matrix-grid' ? 3 : cfg.designId === 'pillar-cards' ? Math.min(4, Math.max(1, groups.length)) : 2;
        const rows = Math.max(1, Math.ceil(groups.length / cols));
        const cw = (W - M * 2 - (cols - 1) * 0.24) / cols;
        const ch = (3.65 - (rows - 1) * 0.22) / rows;
        groups.forEach((g, idx) => {
          const cx = M + (idx % cols) * (cw + 0.24);
          const cy = 1.35 + Math.floor(idx / cols) * (ch + 0.22);
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: cy,
            w: cw,
            h: ch,
            fill: { color: cfg.designId === 'capability-tiles' ? tintBg : 'FFFFFF' },
            line: { color: softBorder, width: 0.75 },
          });
          if (cfg.designId === 'pillar-cards') {
            slide.addShape(pptx.ShapeType.rect, {
              x: cx,
              y: cy,
              w: cw,
              h: 0.1,
              fill: { color: idx % 2 === 0 ? primary : secondary },
              line: { color: idx % 2 === 0 ? primary : secondary, width: 0 },
            });
          }
          slide.addText(clip(g.category, 32).toUpperCase(), {
            x: cx + 0.18,
            y: cy + 0.2,
            w: cw - 0.36,
            h: 0.26,
            fontFace: FONT,
            fontSize: 9.5,
            bold: true,
            color: primary,
          });
          slide.addText(clip(g.items.slice(0, 12).join('  ·  '), 220), {
            x: cx + 0.18,
            y: cy + 0.52,
            w: cw - 0.36,
            h: ch - 0.68,
            fontFace: FONT,
            fontSize: 9.8,
            color: '334155',
            valign: 'top',
            lineSpacingMultiple: 1.3,
          });
        });
      }
    }

    // ─── TOPIC 5: EDUCATION, CREDENTIALS & CLOSING ───
    else {
      addSlideHeader(slide, cfg, model.accent.value, 'Background & Contact');
      const hasCerts = model.certifications.length > 0;
      const hasAwards = model.awards.length > 0;
      const combinedItems = [
        ...model.education.map((edu) => ({
          badge: 'EDUCATION',
          title: edu.degree || edu.institution || 'Degree',
          meta: [edu.institution, edu.dates].filter(Boolean).join(' · '),
          tone: primary,
        })),
        ...model.certifications.map((cItem) => ({
          badge: 'CERTIFICATION',
          title: cItem.name || 'Certification',
          meta: [cItem.issuer, cItem.date].filter(Boolean).join(' · '),
          tone: secondary,
        })),
        ...model.awards.map((aItem) => ({
          badge: 'RECOGNITION',
          title: aItem.title || 'Recognition',
          meta: [aItem.issuer, aItem.date].filter(Boolean).join(' · '),
          tone: secondary,
        })),
      ];

      if (cfg.designId === 'milestone-strip') {
        const strip = combinedItems.slice(0, 4);
        slide.addShape(pptx.ShapeType.line, {
          x: M + 0.1,
          y: 1.56,
          w: W - M * 2 - 0.2,
          h: 0,
          line: { color: softBorder, width: 1.5 },
        });
        const cw =
          (W - M * 2 - (Math.max(1, strip.length) - 1) * 0.22) /
          Math.max(1, strip.length);
        strip.forEach((it, idx) => {
          const cx = M + idx * (cw + 0.22);
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: 1.82,
            w: cw,
            h: 3.05,
            fill: { color: 'FFFFFF' },
            line: { color: softBorder, width: 0.75 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: 1.82,
            w: cw,
            h: 0.1,
            fill: { color: it.tone },
            line: { color: it.tone, width: 0 },
          });
          slide.addText(it.badge, {
            x: cx + 0.18,
            y: 2.04,
            w: cw - 0.36,
            h: 0.22,
            fontFace: FONT,
            fontSize: 8,
            bold: true,
            color: it.tone,
          });
          slide.addText(clip(it.title, 54), {
            x: cx + 0.18,
            y: 2.34,
            w: cw - 0.36,
            h: 1.2,
            fontFace: FONT,
            fontSize: 12,
            bold: true,
            color: '0F172A',
            valign: 'top',
          });
          if (it.meta) {
            slide.addText(clip(it.meta, 68), {
              x: cx + 0.18,
              y: 3.95,
              w: cw - 0.36,
              h: 0.72,
              fontFace: FONT,
              fontSize: 9.2,
              color: '64748B',
              valign: 'bottom',
            });
          }
        });
      } else if (cfg.designId === 'card-gallery') {
        const cards = combinedItems.slice(0, 6);
        const cols = 3;
        const rows = Math.max(1, Math.ceil(cards.length / cols));
        const cw = (W - M * 2 - (cols - 1) * 0.24) / cols;
        const ch = (3.55 - (rows - 1) * 0.24) / rows;
        cards.forEach((it, idx) => {
          const cx = M + (idx % cols) * (cw + 0.24);
          const cy = 1.35 + Math.floor(idx / cols) * (ch + 0.24);
          slide.addShape(pptx.ShapeType.rect, {
            x: cx,
            y: cy,
            w: cw,
            h: ch,
            fill: { color: idx % 2 === 0 ? tintBg : 'FFFFFF' },
            line: { color: softBorder, width: 0.75 },
          });
          slide.addText(it.badge, {
            x: cx + 0.18,
            y: cy + 0.18,
            w: cw - 0.36,
            h: 0.2,
            fontFace: FONT,
            fontSize: 7.8,
            bold: true,
            color: it.tone,
          });
          slide.addText(clip(it.title, 48), {
            x: cx + 0.18,
            y: cy + 0.44,
            w: cw - 0.36,
            h: ch - 0.9,
            fontFace: FONT,
            fontSize: 11,
            bold: true,
            color: '0F172A',
            valign: 'top',
          });
          if (it.meta) {
            slide.addText(clip(it.meta, 52), {
              x: cx + 0.18,
              y: cy + ch - 0.4,
              w: cw - 0.36,
              h: 0.26,
              fontFace: FONT,
              fontSize: 8.8,
              color: '64748B',
            });
          }
        });
      } else {
        const rightItems = [
          ...model.certifications.map((cItem) => ({
            title: cItem.name || 'Certification',
            meta: [cItem.issuer, cItem.date].filter(Boolean).join(' · '),
            kind: 'Certification',
          })),
          ...model.awards.map((aItem) => ({
            title: aItem.title || 'Recognition',
            meta: [aItem.issuer, aItem.date].filter(Boolean).join(' · '),
            kind: 'Recognition',
          })),
        ].slice(0, 5);

        const cw = hasCerts || hasAwards ? (W - M * 2 - 0.32) / 2 : W - M * 2;
        slide.addShape(pptx.ShapeType.rect, {
          x: M,
          y: 1.35,
          w: cw,
          h: cfg.designId === 'compact-closing' ? 2.55 : 3.55,
          fill: { color: tintBg },
          line: { color: softBorder, width: 0.75 },
        });
        slide.addText('EDUCATION', {
          x: M + 0.22,
          y: 1.54,
          w: cw - 0.44,
          h: 0.22,
          fontFace: FONT,
          fontSize: 9,
          bold: true,
          color: primary,
        });
        let ey = 1.88;
        model.education.slice(0, 4).forEach((edu) => {
          slide.addText(clip(edu.degree || edu.institution || 'Degree', 44), {
            x: M + 0.22,
            y: ey,
            w: cw - 0.44,
            h: 0.28,
            fontFace: FONT,
            fontSize: 11.5,
            bold: true,
            color: '0F172A',
          });
          slide.addText(clip([edu.institution, edu.dates].filter(Boolean).join(' · '), 50), {
            x: M + 0.22,
            y: ey + 0.28,
            w: cw - 0.44,
            h: 0.22,
            fontFace: FONT,
            fontSize: 9.2,
            color: '475569',
          });
          ey += 0.68;
        });

        if (rightItems.length > 0) {
          const rx = M + cw + 0.32;
          slide.addShape(pptx.ShapeType.rect, {
            x: rx,
            y: 1.35,
            w: cw,
            h: cfg.designId === 'compact-closing' ? 2.55 : 3.55,
            fill: { color: 'FFFFFF' },
            line: { color: softBorder, width: 0.75 },
          });
          slide.addText(
            hasCerts && hasAwards
              ? 'CERTIFICATIONS & RECOGNITION'
              : hasCerts
                ? 'CERTIFICATIONS'
                : 'RECOGNITION',
            {
              x: rx + 0.22,
              y: 1.54,
              w: cw - 0.44,
              h: 0.22,
              fontFace: FONT,
              fontSize: 9,
              bold: true,
              color: secondary,
            }
          );
          let ry = 1.88;
          rightItems.forEach((it) => {
            slide.addText(clip(it.title, 44), {
              x: rx + 0.22,
              y: ry,
              w: cw - 0.44,
              h: 0.25,
              fontFace: FONT,
              fontSize: 10.5,
              bold: true,
              color: '0F172A',
            });
            slide.addText(clip(it.meta || it.kind, 48), {
              x: rx + 0.22,
              y: ry + 0.24,
              w: cw - 0.44,
              h: 0.2,
              fontFace: FONT,
              fontSize: 8.8,
              color: '64748B',
            });
            ry += 0.56;
          });
        }

        if (cfg.designId === 'compact-closing') {
          slide.addShape(pptx.ShapeType.rect, {
            x: M,
            y: 4.1,
            w: W - M * 2,
            h: 0.9,
            fill: { color: primary },
            line: { color: primary, width: 0 },
          });
          slide.addText(`Connect with ${model.name}`, {
            x: M + 0.26,
            y: 4.24,
            w: W - M * 2 - 0.52,
            h: 0.3,
            fontFace: FONT,
            fontSize: 13.5,
            bold: true,
            color: 'FFFFFF',
          });
          slide.addText(clip(model.contactLine || model.headline, 120), {
            x: M + 0.26,
            y: 4.56,
            w: W - M * 2 - 0.52,
            h: 0.26,
            fontFace: FONT,
            fontSize: 10,
            color: 'E2E8F0',
          });
        }
      }
    }

    addFooter(slide, model.name, slideIdx, totalSlides);
  });

  await pptx.writeFile({
    fileName: `${safeFileName(baseName)}_Executive_Deck_${totalSlides}slides.pptx`,
  });
}
