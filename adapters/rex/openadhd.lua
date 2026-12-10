-- openadhd.lua · Rex palette picker for the open-adhd "resume thread" question.
--
-- Define the `openadhd_resume` action: show `rex.ui.pick` in the connected Rex
-- app(s) and, on the person's choice, run `open-adhd done|drop --thread <id>`.
--
-- Install (config): copy or symlink this file to ~/.config/rex/openadhd.lua and
-- add `require("openadhd")` to ~/.config/rex/init.lua, then `rex config reload`.
-- Run without installing: rex do <path>/openadhd.lua -a openadhd_resume ...
-- See README.md in this directory and CONTRACT.md for the shell contract.

local MAX_TITLE_COLS = 60

-- Display width of one UTF-8 codepoint: CJK/Hangul ranges count as 2 columns.
local function cp_width(cp)
  if cp >= 4352 and (
      cp <= 4447 or                             -- Hangul Jamo
      (cp >= 11904 and cp <= 42191) or          -- CJK radicals … Yi
      (cp >= 44032 and cp <= 55203) or          -- Hangul syllables
      (cp >= 63744 and cp <= 64255) or          -- CJK compatibility
      (cp >= 65072 and cp <= 65103) or          -- CJK compatibility forms
      (cp >= 65280 and cp <= 65376) or          -- fullwidth forms
      (cp >= 65504 and cp <= 65510)) then       -- fullwidth signs
    return 2
  end
  return 1
end

-- Truncate s to max_cols display columns, adding "…" when cut. One line.
local function truncate(s, max_cols)
  if s == nil then return nil end
  local out, w, i = {}, 0, 1
  while i <= #s do
    local b = s:byte(i)
    local len, cp
    if b < 128 then len, cp = 1, b
    elseif b < 224 then len, cp = 2, (b % 64) * 64 + (s:byte(i + 1) % 128)
    elseif b < 240 then
      len = 3
      cp = (((b % 32) * 64 + (s:byte(i + 1) % 128)) * 64) + (s:byte(i + 2) % 128)
    else
      len = 4
      cp = ((((b % 16) * 64 + (s:byte(i + 1) % 128)) * 64) + (s:byte(i + 2) % 128)) * 64 +
           (s:byte(i + 3) % 128)
    end
    if i + len - 1 > #s then len = #s - i + 1; cp = 65533 end
    local cw = cp_width(cp)
    if w + cw > max_cols - 1 then  -- leave room for the ellipsis
      return table.concat(out) .. "…"
    end
    out[#out + 1] = s:sub(i, i + len - 1)
    w = w + cw
    i = i + len
  end
  return table.concat(out)
end

local function run(ctx, args)
  local thread = args.thread
  if type(thread) ~= "string" or thread == "" then
    return { choice = "error", reason = "missing thread id" }
  end

  local title = truncate(args.title or thread, MAX_TITLE_COLS)
  local detail = args.open and (tostring(args.open) .. " open") or nil
  local hint
  if args.age and args.project then
    hint = args.age .. " · " .. args.project
  else
    hint = args.age or args.project
  end

  local choice, why, detail_err = rex.ui.pick{
    title = title,
    placeholder = hint,
    items = {
      { id = "continue", title = "Continue (이어서)", subtitle = "keep it in view now",
        detail = detail },
      { id = "done", title = "Done (끝났어요)", subtitle = "close it as finished",
        detail = detail },
      { id = "drop", title = "Drop (버리기)", subtitle = "forget this thread",
        detail = detail },
    },
  }

  if choice == nil then
    if why == "cancelled" then
      -- Esc / closed without answering = Later: record nothing.
      return { choice = "later", cancelled = true, thread = thread }
    end
    return { choice = "error", reason = why, detail = detail_err, thread = thread }
  end

  if choice == "continue" then
    return { choice = "continue", thread = thread }
  end

  local argv = { "open-adhd", choice, "--thread", thread }
  local r, err = rex.exec(argv)
  if r == nil then
    return { choice = choice, thread = thread, error = err }
  end
  return { choice = choice, thread = thread, ok = r.ok, code = r.code,
           output = r.output }
end

rex.action{
  name = "openadhd_resume",
  title = "open-adhd: Resume Thread…",
  description = "Ask whether to continue, close or forget an open-adhd thread.",
  category = "open-adhd",
  args = {
    thread = "string",
    title = "string?",
    age = "string?",
    project = "string?",
    open = "integer?",
  },
  run = run,
}