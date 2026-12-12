# Design System — مكتب ملهم (Company OS)

## Product
Arabic-first, RTL SaaS operations dashboard for an AI-agent company. Primary use is mobile and desktop owner supervision.

## Visual direction
Dark command-center / restrained enterprise dashboard. High information clarity, low decoration, consistent card surfaces, subtle cyan-violet accent, no decorative gradients on every element.

## Tokens
- Background: #080D19
- Surface: #101827
- Raised surface: #141F31
- Border: #243248
- Text: #F2F6FF
- Muted text: #91A0B8
- Primary accent: #62D7E8
- Secondary accent: #9B8CFF
- Success: #52D6A0
- Warning: #F4BD66
- Danger: #FF7C88
- Radius: 10px controls, 16px cards, 20px hero
- Spacing: 4px base; 8 / 12 / 16 / 24 / 32px scale

## Typography
Use system Arabic-friendly sans stack (Tahoma, Arial, sans-serif). Body text should normally be at least 12px; helper text 12px; headings use a compact 14–25px scale. Keep line-height around 1.5–1.8 for Arabic.

## Layout and RTL
- Set lang=ar and dir=rtl at document root.
- Desktop: persistent right-to-left navigation rail with content area.
- Mobile: navigation becomes a horizontal scrollable strip; no page-level horizontal overflow.
- Cards reflow from four columns to two, then one where required.
- Inputs and action controls remain comfortably tappable; visible labels are required.

## Interaction states
- Show explicit connected, disconnected, loading, success, and error states.
- Disable submit while an AI run is in progress.
- Preserve typed task text after failures.
- Never display a task as completed unless the API confirms completion.
- Do not rely on color alone; include text labels.

## Accessibility and UX
- Maintain visible labels and clear focus rings.
- Keep contrast high on dark surfaces.
- Avoid tiny helper/body text.
- Use one icon language consistently; avoid emoji as functional icons.
- Confirm before external actions. This release does not implement external actions.

## Avoid
- Fake live/online status.
- Pretending agents are independent humans.
- Auto-sending emails, publishing, changing store data, or payments.
- Storing API secrets in localStorage or source code.
