import { AdfDoc, AdfNode, bulletList, heading, paragraph, strong, text, upsertSection } from './adf';
import { StoryAnalysis } from './types';

export const AC_MARKER = 'Accessibility acceptance criteria';

// Builds the "Accessibility acceptance criteria" section that CurbCut adds to a
// story description. Re-running replaces the previous section instead of
// duplicating it.
export function acceptanceSection(a: StoryAnalysis): AdfNode[] {
  const items: AdfNode[][] = a.criteria.map((c) => {
    const ac = c.acceptance[0] ?? '';
    return [strong(`${c.id} ${c.name} (${c.level}): `), text(ac)].filter(Boolean) as AdfNode[];
  });
  return [
    heading(3, `${AC_MARKER} (WCAG 2.2 AA)`),
    paragraph(
      text(
        `Added by CurbCut because this story ${a.uiReason.charAt(0).toLowerCase()}${a.uiReason.slice(1)} Edit freely; re-running CurbCut replaces this section.`,
      ),
    ),
    bulletList(items.length ? items : [[text('No accessibility criteria apply.') as AdfNode]]),
  ];
}

export function withAcceptanceCriteria(description: AdfDoc | null | undefined, a: StoryAnalysis): AdfDoc {
  return upsertSection(description, AC_MARKER, acceptanceSection(a));
}
