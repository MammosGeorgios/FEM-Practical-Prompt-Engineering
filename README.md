# FrontendMasters - Practical Prompt Engineering

Any material created during the workshop on 2025/10/07

The overall presentations and material can be found at 
[sgoldfarb2.github.io/practical-prompt-engineering](https://sgoldfarb2.github.io/practical-prompt-engineering)

The repo for the workshop codebase is 
[practical-prompt-engineering-code-exercise](https://github.com/sgoldfarb2-fem/practical-prompt-engineering-code-exercise)

## Prompt Library App

Added a simple local-only Prompt Library (HTML/CSS/JS). It lets you:

- Create a prompt with title + content
- Save it to your browser's localStorage
- View saved prompts as cards (newest first)
- See a short preview (first ~12 words)
- Delete prompts (removes them from localStorage)

### Run Locally

1. Open this folder in VS Code.
2. Open `index.html` and use the Live Server extension ("Go Live") or just open the file directly in a browser.
3. Add prompts with the form; they persist in that browser only.

No build step, no dependencies.

### File Overview

| File | Purpose |
|------|---------|
| `index.html` | Markup & layout, mounts form + prompt list |
| `styles.css` | Dark developer theme styling |
| `app.js` | LocalStorage CRUD + rendering logic |

### Notes

- Data key: `prompt-library:v1`
- Data format: Array of objects `{ id, title, content, created }`
- To reset: Clear browser localStorage key from DevTools.

Enjoy!
