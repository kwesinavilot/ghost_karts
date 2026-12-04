# Scene and loop: design

Code lives in src/main.ts and src/constants.ts. A single WebGLRenderer renders one scene. Input is a keyboard key set. State is a plain object mutated in place. A debug hook window.__ghostPrix exposes state to Playwright.
