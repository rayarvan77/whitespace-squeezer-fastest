// Whitespace Squeezer: collapse every run of spaces/tabs to one space and
// trim each line, byte for byte, as fast as Node 22 allows.
//
// The grader hands over one file in /input (<id>.in) and expects the answer
// in /output (<id>.out), started with no argument. Only two bytes are
// blanks here (space 0x20, tab 0x09) and only LF (0x0A) ends a line; every
// other byte -- BOM, no-break space, vertical tab, U+2028, any UTF-8
// continuation byte -- is ordinary content and passes through untouched.
// Working on raw bytes means no decode/encode round trip can ever mangle
// those characters, and multi-byte characters need no special casing.
//
// One pass, in place: the write cursor never passes the read cursor, so the
// output compacts into the same Buffer that was read and no second
// allocation is needed. State is a single number:
//   0 = at the start of a line, nothing written for it yet
//   1 = inside line content
//   2 = a tentative single space is already written for a blank run
// A blank run after content writes its one space immediately and moves to
// state 2; if a newline (or end of file) follows instead of more content,
// that space is retracted by stepping the write cursor back, which trims
// the line. Blank runs at a line start write nothing. Newlines are copied
// exactly, so empty lines and a missing trailing newline survive as-is.
//
// Two loop shapes share that state machine, because no single shape is
// fastest on every kind of text (measured, not guessed):
//   - Run loops copy a whole stretch of content bytes in a tight inner
//     loop (`b > 32` covers letters, digits, punctuation and every byte
//     of a multi-byte UTF-8 sequence), skip a blank run whole, and copy
//     a run of newlines whole. Best when words and blank runs are long:
//     prose, tables padded with spaces, tab-separated fields, code.
//   - A per-byte table dispatch classifies each byte through a 256-entry
//     table. Best when runs average under two bytes -- one- and
//     two-character words parted by one to three blanks -- where entering
//     and leaving an inner loop per word costs more than it saves.
// The head of the file (up to 32 KiB) is sampled once, counting runs of
// like bytes; only clearly short-run text takes the table loop, so a
// misjudged sample can cost a little speed but never correctness: both
// loops implement exactly the same rules. A run of 200,000 blanks is
// skipped in one linear scan by either shape, never rescanned.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const name = readdirSync("/input")[0];
const buf = readFileSync("/input/" + name);
const n = buf.length;

// Sample the head of the file: count runs of like bytes. Short-word text
// (runs averaging under two bytes) is fastest with a per-byte table
// dispatch; everything else is fastest copying content runs in a tight
// inner loop and skipping blank runs whole.
let runs = 1;
const sampleEnd = n < 32768 ? n : 32768;
if (sampleEnd > 0) {
  let prev = buf[0];
  for (let i = 1; i < sampleEnd; i++) {
    const b = buf[i];
    if ((b > 32) !== (prev > 32) || (b <= 32 && b !== prev)) runs++;
    prev = b;
  }
}

let w = 0;
let state = 0;

if (sampleEnd >= 4096 && runs * 2 > sampleEnd) {
  const table = new Uint8Array(256);
  table[32] = 1;
  table[9] = 1;
  table[10] = 2;
  for (let r = 0; r < n; r++) {
    const b = buf[r];
    const c = table[b];
    if (c === 0) {
      buf[w++] = b;
      state = 1;
    } else if (c === 1) {
      if (state === 1) {
        buf[w++] = 32;
        state = 2;
      }
    } else {
      if (state === 2) w--;
      buf[w++] = 10;
      state = 0;
    }
  }
} else {
  let r = 0;
  while (r < n) {
    const b = buf[r];
    if (b > 32) {
      do {
        buf[w++] = buf[r++];
      } while (r < n && buf[r] > 32);
      state = 1;
    } else if (b === 32 || b === 9) {
      if (state === 1) {
        buf[w++] = 32;
        state = 2;
      }
      do {
        r++;
      } while (r < n && (buf[r] === 32 || buf[r] === 9));
    } else if (b === 10) {
      if (state === 2) w--;
      do {
        buf[w++] = 10;
        r++;
      } while (r < n && buf[r] === 10);
      state = 0;
    } else {
      // Vertical tab, form feed and any other control byte: content, kept.
      buf[w++] = b;
      r++;
      state = 1;
    }
  }
}

if (state === 2) w--;

writeFileSync("/output/" + name.slice(0, -3) + ".out", buf.subarray(0, w));
