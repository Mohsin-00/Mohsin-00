# Portfolio

The source of my portfolio website: [mohsin-00.github.io/Mohsin-00](https://mohsin-00.github.io/Mohsin-00/)

It is plain HTML, CSS and JavaScript without a framework, so there is nothing to build.

| File | What it does |
| --- | --- |
| `index.html` | All the text |
| `assets/css/site.css` | Colours, layout and the simple animations |
| `assets/js/panels.js` | The folded panels at the top and bottom, drawn with WebGL and lit by a lamp that follows the pointer |
| `assets/js/nexora.js`, `cadence.js`, `aisle.js`, `codeviva.js`, `meritgate.js` | One demo for each project |
| `assets/js/field.js` | The two drawings in the achievements |
| `assets/js/site.js` | Starts everything, and runs the menu and the skills |

What the demos show is real: the numbers in the seat race are what Aisle's race script prints, the
questions are CodeViva's own output, and the CVs went through MeritGate's code. The page also works
without JavaScript, and it holds still for people who asked their device for less motion.

To change the site, edit the files and push. The CV behind the download button is
`assets/Muhammad-Mohsin-CV.pdf`: replace that file to update it. To look at the site before pushing,
run `python -m http.server` in this folder and open <http://localhost:8000>.
