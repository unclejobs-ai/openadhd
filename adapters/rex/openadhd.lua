-- openadhd.lua · Rex palette picker for the open-adhd "resume thread" question.
--
-- Define the `openadhd_resume` action: show `rex.ui.pick` in the connected Rex
-- app(s) and return the person's choice as data. The action NEVER writes: the
-- caller (pi) records done/drop itself (CONTRACT-V2, pure picker).
--
-- Install (config): copy or symlink this file to ~/.config/rex/openadhd.lua and
-- add `require("openadhd")` to ~/.config/rex/init.lua, then `rex config reload`.
-- See README.md in this directory and CONTRACT-V2.md for the shell contract.

local MAX_TITLE_COLS = 60
local PICK_TIMEOUT = 55  -- seconds; must stay below the caller's 60 s wait

-- Display width of one UTF-8 codepoint: CJK/Hangul and astral glyphs count as 2.
local function cp_width(cp)
  if cp >= 126976 then return 2 end  -- ≥ 0x1F000: emoji and astral symbols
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

-- One line, at most max_cols display columns: control characters become
-- spaces, and "…" is added only when text actually follows the cut (pi's
-- clipLine shape). A title that fits exactly is left whole.
local function clip(s, max_cols)
  if s == nil then return nil end
  local out, w, i = {}, 0, 1
  local last_w = 0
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
    if i + len - 1 > #s then len = #s - i + 1; cp = 65533 end  -- truncated byte seq
    local cw = cp_width(cp)
    if cp < 32 or cp == 127 then cw = 1 end            -- flatten control chars
    if w + cw > max_cols then
      if w > max_cols - 1 then  -- make room for the ellipsis, whole glyphs kept
        table.remove(out)
        w = w - last_w
      end
      return table.concat(out) .. "…"
    end
    local piece = s:sub(i, i + len - 1)
    if piece:byte(1) < 32 or piece:byte(1) == 127 then piece = " " end
    out[#out + 1] = piece
    w = w + cw
    last_w = cw
    i = i + len
  end
  return table.concat(out)
end

local DEFAULT_LABELS = {
  question = "이어질까요?",
  continue = "이어서",
  done = "끝났어요",
  drop = "버리기",
  later = "나중에",
}

local function run(ctx, args)
  local thread = args.thread
  if type(thread) ~= "string" or thread == "" then
    return { choice = "error", reason = "missing thread id" }
  end

  local labels = args.labels or {}
  local function label(key)
    local v = labels[key]
    if type(v) == "string" and v ~= "" then return v end
    return DEFAULT_LABELS[key]
  end

  local parts = {}
  if type(args.age) == "string" and args.age ~= "" then parts[#parts + 1] = args.age end
  if type(args.project) == "string" and args.project ~= "" then parts[#parts + 1] = args.project end
  parts[#parts + 1] = "Esc " .. label("later")
  local hint = table.concat(parts, " · ")

  local detail = args.open and (tostring(args.open) .. " open") or nil

  local choice, why, detail_err = rex.ui.pick{
    title = clip(args.title or thread, MAX_TITLE_COLS),
    placeholder = hint,
    timeout = PICK_TIMEOUT,
    items = {
      { id = "continue", title = label("continue"), subtitle = "keep it in view now",
        detail = detail },
      { id = "done", title = label("done"), subtitle = "close it as finished",
        detail = detail },
      { id = "drop", title = label("drop"), subtitle = "forget this thread",
        detail = detail },
    },
  }

  if choice == nil then
    if why == "cancelled" then
      -- Esc / closed without answering = Later: the caller records nothing.
      return { choice = "later", thread = thread }
    end
    return { choice = "error", reason = why, detail = detail_err }
  end

  return { choice = choice, thread = thread }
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
    labels = "object?",
  },
  run = run,
}