# Frontend Design Rules

## Source Of Truth

- Use the semantic CSS tokens in `src/styles/tokens.css` for color, spacing, focus, elevation, and radius.
- Keep feature rules in their existing page or responsive owner and preserve the declared CSS layer order in `src/styles.css`.
- Prefer existing shared primitives such as `MonthToolbar`, `DateTimeFieldGroup`, `DateRangeFieldGroup`, `FieldHelpButton`, `Modal`, and the `panel` layout.

## Structure

- Page headers keep context, title, period controls, contextual help, and primary actions aligned.
- The dashboard presents the selected month, calendar, and upcoming entries before secondary metrics. Wide screens place calendar and upcoming content side by side; narrow screens keep one reading order.
- The dedicated CalendarPage keeps its agenda view. On phones, the dashboard offers Month and Week and remembers the selection on the device. Month shows only weeks intersecting the month, with one short text preview per day. Week uses the existing agenda rows to show names, times and statuses for the selected Monday–Sunday range. The period toolbar follows the active view.
- Confirmations and month-closure state stay visible and reachable near the calendar workflow.

## Forms

- Date and time values use shared grouped controls with explicit labels, stable `data-testid` hooks, range constraints, and inline validation.
- Date-range actions and contextual help remain next to the fields they explain. Secondary actions stay out of the primary save flow.
- Recurring-plan previews sit beside the editor on wide screens and below it on narrow screens. Preview ranges retain their alignment logic and expose an explicit alignment action when a range is outside the series.

## Responsive And Accessible

- Verify 320px and 390px phones, tablet, and desktop sizes without horizontal overflow. Check light and dark appearance where the existing browser matrix supports it.
- Controls remain keyboard reachable, have visible focus, and use text or accessible names in addition to color or icon meaning.
- Phone calendar days are tappable controls and open the existing accessible day-details dialog, including in read-only mode. Existing entry callbacks and permissions remain authoritative.
- Test empty, validation, read-only, closure, confirmation, and compact-layout states with fictional data only.
