# Rex resume picker contract

The `openadhd_resume` action only asks a question. It never runs an external command or writes a decision.

## Request

Pi targets the current Rex pane:

```sh
rex do openadhd_resume -b "$REX_BLOCK" --autostart=false --timeout 60s --json --args "$args"
```

`args` is a JSON object:

```json
{
  "thread": "thread-id",
  "title": "Fix the checkout page",
  "age": "today",
  "project": "open-adhd",
  "open": 2,
  "labels": {
    "question": "Resume thread?",
    "continue": "Continue",
    "done": "Done",
    "drop": "Drop",
    "later": "Later"
  }
}
```

Only the nonempty thread ID is required. Pi supplies localized labels; the Rex action uses Korean defaults when labels are omitted. The palette placeholder shows `age · project · Esc <later>`, omitting unavailable fields. The picker times out after 55 seconds, before Pi’s 60-second wait.

## Response

On exit 0, the action prints one JSON object:

- A choice: `{"choice":"done","thread":"thread-id"}`. Valid choices are `continue`, `done`, `drop`, and `later` (Escape or cancel). The thread ID must match the request.
- An error: `{"choice":"error","reason":"timeout"}`. Other reasons include `no_client`, `busy`, `failed`, and `missing thread id`. An error may also include `detail`.

Pi records `done` or `drop` in-process through `closeNow`, just as it does for its own picker. `continue` and `later` leave the thread open. A command failure (for example, an uninstalled action), an error response, or an invalid response falls back to the Pi picker only if no new prompt has started.
