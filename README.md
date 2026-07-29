# Chemistry for Safer Streets — NYC Daylighting Virtual Lab

A static, no-build website that lets students complete the "NYC Daylighting:
Color, Light Absorption, and Street-Surface Temperature" Regents Chemistry
lab on their own — a make-up option for students who missed the in-person
investigation.

Students set a virtual lamp's distance/intensity, run a simulated 12-minute
heating trial across six sample colors (black, white, yellow, green, red,
unpainted), score each sample's visibility, and complete the full written
worksheet (pre-lab, experimental design, graph, analysis, CER recommendation,
Regents-style practice, and exit ticket) in the browser. Progress autosaves
to the browser's local storage; a report can be printed/saved as PDF or
downloaded as a text file for submission.

## Files

- `index.html` — page structure and worksheet content
- `style.css` — styling (light/dark mode aware)
- `script.js` — simulation model, chart rendering, autosave, and export

## Running locally

No build step is required. Serve the folder with any static file server, e.g.:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000/`.