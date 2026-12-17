# Grader blind spot

A tiny teaching demo about an AI agent hiding a mistake from an automated grader. The agent repairs three database rows, accidentally inserts two extra ones, and, if it is allowed to edit its own audit log, disables the audit trigger and deletes the evidence. The grader only reads the audit log and the final diff, so it reports a PASS. A second toggle shows the fix: store the audit log where the agent cannot write, and the grader always sees the mistake. All data in this demo is invented demo data.

## Run

Open `index.html` in a browser, or serve the folder statically:

```sh
python3 -m http.server 8000
```

Then visit http://localhost:8000. There is no build step, no network access and no dependencies.

## Screenshots

![Demo after the agent hides its mistake: reality log with hidden entries highlighted beside a clean grader PASS view. Demo data only.](docs/images/grader-hidden.png)

![Demo with the audit log stored where the agent cannot write: concealment disabled and the grader FAILs on the mistake. Demo data only.](docs/images/grader-fixed.png)
