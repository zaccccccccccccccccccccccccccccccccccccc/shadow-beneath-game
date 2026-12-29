# Independent gameplay upgrade

User authorizes independent implementation and verification without design questions. Preserve the six-act continuous map, existing NPC/portal positions, rewards and save rules. Downloads, caches and large reports go to `D:/shadow-beneath-work`.

## Design

Add an optional evidence board accessible from L/notebook. Each act has three evidence relationships. Cards become usable only after their real investigation steps. Players connect two cards and receive an explanation, preserving the distinction between an investigative lead and proof of criminal liability. Completed relationships persist per act; a new game resets them. This strengthens interactive deduction without interrupting the existing six-act campaign.

Use a responsive DOM board above the Phaser notebook so Chinese text wraps fully, cards are touch accessible, keyboard focus is managed, and Escape closes only the board. Keep datasets and logic separate from UI. No new map points. Defer any conversion of the existing world to 3D until a separate prototype proves readability and mobile performance.

## Tasks

- [x] Implement pure six-act evidence datasets, acquisition gates, matching and validated persistence.
- [x] Implement responsive evidence board with connecting lines, feedback, progress, keyboard/touch support and notebook entry.
- [x] Verify fresh, acquired, incorrect/correct match, save/reload, new-game reset and all six act datasets.
- [x] Browser-test desktop and mobile, all six act transitions, and existing menus/rewards.
- [x] Review changes, publish to original Pages, verify public entry and report limitations honestly.

## Research observed

Xiaohongshu is already authenticated in the in-app browser. Read the title/description/comments of the 3D workflow note at `https://www.rednote.com/discovery/item/6b23a32a000000002a006f40`. Its author tags Tripo; comments describe Codex/Tripo/Blender workflows and art consistency issues. These are user posts, not independently verified benchmarks. A resource-collection note was opened but its body failed to load; do not claim its recommendations were read.

## Verification evidence

- 614 unit tests / 27 files passed, including the 321-case route audit and 62 image-integrity cases.
- Full empty-save tutorial and acts 1–6 passed through actual UI, rewards, unchanged act-transition positions, 36 ground fruits, reload and earlier-board access.
- 72 companion direction/growth combinations passed; player vertical alternate frames and pets stopping also checked.
- Evidence board: 22 browser scenarios passed across 1440×900, 844×390 and 390×844, including all prior-act cards and held-key cleanup. An inherited fixed header height that covered navigation buttons was found and corrected.
- Production mobile: nine scenarios passed, including joystick, dialogue exit, M/L/P/H-equivalent panels and portrait prompt.
- Production startup recovery: blocked blob, failed asset retry and Canvas renderer all passed.
- Six-species fruit/growth browser regression passed: 36 real quiz pickups and 36 feeding actions, independent inventories, measured growing/guardian sizes and reload preservation. Legal fixture checkpoints are used between pickups, separately from the full walking campaign.
- 62 runtime images retain exact dimensions and alpha bytes; original PNGs remain. Encoded images total 23,865,012 bytes versus 118,928,808 before. Four WOFF2 fonts replace duplicate WOFF+WOFF2 delivery.
- Final static package: 60 files / 26,066,883 bytes; ZIP 24,536,793 bytes, below 25,000,000. Index is at archive root; no test harness shipped. Package: `D:/shadow-beneath-work/release/final/阴影之下_完整六幕_推理版.zip`.
- Reports, tool downloads and release package are under `D:/shadow-beneath-work`.
- Existing browser/system narration remains; no claim of newly generated or recorded voices, 3D conversion or unobservable credit usage.
- Published gameplay commit `47c7467`; Pages run `52635671884` succeeded. Public HTML references the exact candidate `index-BXtMW8uB.js` / `index-CYGsvB8l.css` bundles. Real public-browser smoke passed new-game intro, fresh no-pet tutorial, movement, evidence board and M/L/P/H open/close.
- The actual ZIP was extracted under `/school/project/` in an isolated D-drive directory and passed the same production-entry smoke; root/subpath relative assets remain functional.
- Visual follow-up: task notifications move to the upper-center lane instead of the player's face, wrap within that lane, and replace the previous notification rather than piling up. Production mobile's nine scenarios pass after this polish; TypeScript and the final static build pass.
