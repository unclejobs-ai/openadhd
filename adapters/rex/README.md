# adapters/rex · open-adhd resume picker (Rex palette)

`openadhd.lua` defines the Rex action `openadhd_resume`: a pure `rex.ui.pick`
(이어서 / 끝났어요 / 버리기; labels come from `--args`, Korean defaults) that returns
the choice as JSON. It never writes — the caller (pi) records done/drop itself.

## Add it to your Rex config

1. `require` only reads files beside `init.lua`, so link it there:
   `ln -s "$PWD/adapters/rex/openadhd.lua" ~/.config/rex/openadhd.lua`
2. Add one line to `~/.config/rex/init.lua`, then `rex config reload`:

   ```lua
   require("openadhd")
   ```

   Then `rex actions` should list `openadhd_resume`.

## Test by hand

```sh
rex do openadhd_resume --args '{"thread":"demo","title":"한 줄 제목","age":"today","project":"openadhd","open":24}' --json --timeout 60s
```

The palette appears in your Rex app(s); the command waits and prints the choice as
JSON. Caller contract: `…/openadhd-resume-picker-1211/CONTRACT-V2.md`.

## Limits

- Needs a connected Rex app (control API rev ≥ 17); else `reason:"no_client"`.
- Only prompts from the config; standalone `rex do openadhd.lua -a …` → `reason:"unsupported"`.