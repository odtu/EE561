# EE561 interactive decks

Live site: https://odtu.github.io/EE561/

Offline: open `index.html` in Chrome or Edge. It works offline (links to other authors' online decks need a connection).

The landing page has two groups, the teacher's slides and the students' slides. Each presentation lists the original slides first, then the PowerLab version.

- `decks/<topic>/original.html`: the author's slides, unchanged, converted from PowerPoint or PDF. The pages are vector images in `decks/<topic>/original/`; `shared/original.js` and `original.css` are the viewer. For LLC the teacher's slides are `original.html` and the student's are `original-student.html`.
- `decks/<topic>/index.html`: PowerLab version, the full lecture. The explanation column of a slide is its `<aside class="notes">`; formulas are in its `<div class="fx">`.
- `decks/<topic>/short.html`: short review version. It uses the same simulations.
- `decks/<topic>/sims.js`: circuits, waveforms and labs of that topic.
- `originals/teacher/`, `originals/students/`: the source PowerPoint, PDF, Word and HTML files, as submitted.
- `shared/`: slide engine, styles, plotting (`kit.js`) and the circuit library (`circ.js`, documented in its header).

Multilevel, gate drive, magnetics and Kalman are web decks by their authors: the landing page links to them online, and the PowerLab version here is the short one. The Vienna original was already HTML and is kept as it is. Single-phase PFC (a web deck by its author), current injection and EMI/EMC have only the original slides so far.

Keys: arrows or a clicker to move, `O` index (also links to the other version), `F` full screen, `D` dark or light, `P` and `R` for animations, a number and `Enter` to jump.

To edit: each slide is a `<section class="slide">`; its explanation is in `<aside class="notes">`; elements with `data-step="k"` appear on click k.
