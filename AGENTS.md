# Forbidden Tools — development instructions

## Development and verification

- Use GitHub as the source of truth. Keep changes focused and preserve the existing Vite, TypeScript, Preact class-component and PWA workflow.
- `npm ci` — install from the checked-in lockfile. `npm run build` — run TypeScript type checking and build `dist/` including PWA assets. Required for application code changes when dependencies are available.
- Report actual build/test results and any environment blockers. Do not claim checks that weren't run.
- Keep commits scoped to the task. Avoid committing generated `dist/`, `node_modules/`, secrets or incidental workspace files.
- For every completed project change, create a scoped feature branch or use the existing branch for that task, commit and push the changes, and open or update a pull request against `master` before reporting completion. Always include the pull request link and verification results. Do not merge or deploy without the owner's approval.

## Interface design

- Use outlined buttons on pages and in popups. Navbar buttons are borderless on a single shared surface. The inline name quill is also borderless and sits beside the name. Keep the portrait navbar permanently open; its inward/outward chevron at the bottom, separated from the main routes, toggles animated labels without hiding any navigation actions. Keep a seamless gold surface and one shadow following the expanded silhouette. Preserve its off-screen shadow extension; do not expose a dummy button. Keep the approved icons (quill for naming, Material castle for the saved ruins collection, Material edit/document for editing and viewing prompts). Use popups for infrequent editing, file selection, prompt display and destructive confirmations. Keep the primary content free of permanent forms. The castle opens the saved ruins collection, where the plus button immediately starts generation; do not add a separate generator landing page. Ensure every scrollable list can reveal its final item at the actual visible viewport height.

- Use shared layout and result-card components for saved ruin details and the editor: equal margins, the same landscape property/building panes with fixed white rules beneath the section titles, and a single portrait scrolling list. Use two columns for the saved ruins collection in landscape and one in portrait. Keep the ruin name and inline quill at the top right beside the landscape navbar, with clearance for contextual buttons; retain left alignment in portrait. Place the saved illustration inside the property pane; open it in a full-viewport dialog with wide artwork rotated in portrait. Avoid standalone page titles on tool pages; section labels and the home screen branding are not page titles.
- Put page- or selection-specific navigation and commands in the existing contextual navigator slots for both sizes. Register them only while relevant, clear them when leaving the page or selection, and provide accessible button labels. Keep field-specific controls next to their fields and result-specific controls in their cards.

## Versioning and GitHub tags

- Use semantic versioning (`MAJOR.MINOR.PATCH`). Every pull request must include the appropriate version bump before it is merged, including documentation-only and project-rule-only changes. Bump MINOR for new features, UI changes or other user-visible improvements (for example, `1.3.3` to `1.4.0`); bump PATCH for bug fixes, documentation, project rules and other maintenance-only changes (for example, `1.3.3` to `1.3.4`). Reset lower numbers when incrementing a higher number. Change MAJOR only with the owner's explicit approval.
- Keep the version in `package.json` and `package-lock.json` synchronized, including the root package entry in the lockfile. Use `npm version minor --no-git-tag-version` or `npm version patch --no-git-tag-version` as appropriate. Do not tag an unmerged feature branch.
- Check the intended version against the current default branch before opening or updating a pull request. Run the required build for application code changes and include the version bump in that pull request.
- After merging a version-changing pull request into `master`, `.github/workflows/version-tag.yml` automatically creates and pushes a GitHub version tag named `vMAJOR.MINOR.PATCH` (for example, `v1.4.0`) pointing at the exact merged commit. Verify that the workflow succeeded and the tag matches the package version and is visible on GitHub. Never overwrite an existing version tag; report a conflict to the owner.
- Include the new version and GitHub tag link in the completion report. Tagging does not authorize deployment.
