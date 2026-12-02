## What does this change?
<!-- Write this yourself, in a sentence or two: what and why. Link the issue: Closes #123 -->

## How did you test it?
<!-- Phone size(s), portrait / landscape, Windows / macOS / Linux, which tests you ran or added. Screenshots help for visual changes. -->

## Checklist
<!-- Keep every line, also the ones you leave unticked. The policy check fails without the first one. -->
- [ ] I am a person and I wrote this change myself: it is not AI-generated, and I read my own diff and ran it
- [ ] I ran `python scripts/check.py` and it passes
- [ ] No secrets, tokens, personal paths or private files in the diff
- [ ] Plain JS only in `panel/` and `settings/` (no build step, no new npm dependency)
- [ ] CHANGELOG.md has a line under "Unreleased"
- [ ] No user-visible change (tick this instead of the line above)
- [ ] Agent code has a test in `tests/`
- [ ] No test needed (tick this instead of the line above and say why)
- [ ] README / docs updated if behaviour changed
- [ ] Anything I added (images, sounds, fonts) is free to redistribute

### Only for changes to the phone panel or Settings
- [ ] Checked a small and a large size, portrait and landscape (add a screenshot)
- [ ] Tried the longest case: the most items and the longest names
- [ ] Layouts saved before this change behave the same and can still be edited in Settings
