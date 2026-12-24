# Whitespace Squeezer: fastest Node 22 normalizer

[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/rayarvan77/whitespace-squeezer-fastest/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/rayarvan77/whitespace-squeezer-fastest/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)

Entry for the [make.fun](https://make.fun) bounty
[Whitespace Squeezer: fastest Node 22 normalizer](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36):
collapse every run of spaces/tabs to a single space, trim each line, keep
the line structure byte for byte, and do it with the least CPU time.

## How it runs

The grader starts `node main.ts` with no argument. The one input file sits
in `/input` as `<id>.in`; the normalized answer is written to
`/output/<id>.out`. Nothing is printed.

## The algorithm

One pass over the raw bytes, compacting in place into the same Buffer that
was read — the write cursor never passes the read cursor, so there is no
second allocation and no decode/encode round trip.

- Only two bytes are blanks: space (`0x20`) and tab (`0x09`). Only LF
  (`0x0A`) ends a line. Everything else — a byte-order mark, a no-break
  space, vertical tab, form feed, U+2028/U+2029, and every byte of a
  multi-byte UTF-8 character — is ordinary content and is copied as read.
  Working at byte level makes that distinction exact: JavaScript's `\s`
  and `trim()` would eat characters this task says to keep.
- A three-state machine tracks the line: at line start, inside content, or
  holding a tentative space. A blank run after content writes its single
  space immediately; if a newline or end of file follows instead of more
  content, the write cursor steps back over that space, which is exactly
  the trailing trim. Blank runs at a line start write nothing, so leading
  trim and blank-only lines fall out of the same rule.
- Newlines are copied verbatim, so empty lines stay empty and no trailing
  newline is added or removed. An empty input produces an empty output
  file.
- The hot test is `b > 32`: letters, digits, punctuation and all UTF-8
  lead/continuation bytes take it. Two loop shapes share the state
  machine, chosen by sampling the first 32 KiB and counting runs of like
  bytes: run loops that copy a content stretch in a tight inner loop and
  skip a blank run whole (best for prose, padded tables, tab fields,
  code), and a per-byte table dispatch (best for one- and two-character
  words parted by one to three blanks, where inner-loop entry per word
  costs more than it saves). Both shapes implement exactly the same
  rules, so the sample can only affect speed, never the answer. A run of
  200,000 blanks costs one linear pass over it, never a rescanned regex.

## Why not a regex

Regular expressions over a decoded string pay for decoding, for replacing
every run (single spaces included), and — for the tempting
`/[ \t]+$/gm` trim — for restarting the match at every blank of a long
run that ends no line, which is quadratic on the long-run tests. The byte
pass avoids all three and was measured against a regex baseline on a
generated 50 MB mixed file during development (see the entry notes).

## Files

- `main.ts` — the whole program, Node 22 standard library only.
- `LICENSE` — MIT.
