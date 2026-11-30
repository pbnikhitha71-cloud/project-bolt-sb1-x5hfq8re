# Project memory

## Product intent & audience

- Full-stack campus management web app connecting three user roles: students, faculty, administrators.
- Core modules: complaint management, lost and found, resource booking, campus events.
- Audience: university/college campus community.

## Brand personality & voice

- Educational/administrative tool; tone should be professional, clear, and accessible to a broad campus audience (students, staff, admins).

## Visual design & UX direction

- No explicit visual direction provided yet; future design should prioritize role-based navigation and clear information hierarchy for diverse user roles.

## Decisions, constraints & rationale

- Tech stack: Node.js/Express backend (plain, no build/compilation step).
- Deployment constraint: Bolt requires a `build` script in `package.json`; resolved by adding a no-op build script.
- Framework set to DEFAULT_TO_DEV.

## Open questions & assumptions

- Frontend technology (templating engine vs. SPA) not yet confirmed.
- Database and data-layer choice unknown.
- Authentication/authorization approach for the three roles not specified.
- UI/visual design direction not yet established.