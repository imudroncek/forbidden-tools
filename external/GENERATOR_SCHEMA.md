# Generator data format (version 1)

This is the proposed generic data contract. The current ruins generator still uses its existing format; this schema is not yet loaded by the application.

Open [the example](examples/generator.example.json) for a complete small generator. Its `$schema` property lets supporting editors validate and autocomplete the JSON.

## Tables and results

- `MAIN`: a section that rolls automatically, in file order. A reference to a MAIN table (including itself) evaluates it inline instead of starting another automatic section.
- `SUB`: a table rolled only when referenced. It adds results to the current section.
- `GROUP`: a table with no selection dice, called only by a reference. Each repetition creates its own section and runs all its additional rolls in order. In the description, optional `{index}` is the one-based repetition number within that reference.

A regular table rolls its dice once and selects the entry matching the inclusive range. It outputs the entry's text first, if present, then evaluates the additional rolls in order. An entry must have text, additional rolls, or both. Unused properties are omitted, not set to null.

Descriptions are section titles for MAIN and GROUP. A referenced regular table can prefix each result with its description when `showDescription` is true. Omission inherits the caller's setting (false for a top-level MAIN); no label is printed when a description is absent. A GROUP always has its own title, regardless of this flag.

## Dice expressions

The same syntax is used by a table's `dice` and an additional roll's `count`.

| Expression | Result |
| --- | --- |
| `D6` / `1D6` | One six-sided die |
| `2D6` | Two six-sided dice added together |
| `D3` | One random value from 1 to 3 |
| `D66` | Two six-sided dice as tens and units, not a 66-sided die |
| `2D6+3` | Two six-sided dice summed, then add 3 |
| `D6-1` | One six-sided die minus 1 |

Syntax: optional positive number of dice, uppercase D, number of sides (at least two), optional single integer addition or subtraction. D66 is reserved for its special interpretation; multiple dice with D66 notation (e.g. 2D66) are not defined. There is no whitespace or general arithmetic evaluation.

A count may instead be a non-negative integer. A random count is rolled once per reference, and its result is the number of independent table evaluations. Zero skips the reference. Count expressions that could produce a negative result must be rejected during semantic validation; they must not be silently clamped.

## Validation

The JSON Schema checks the structure, allowed fields, types and dice expression syntax. It cannot verify relationships or all possible dice outcomes.

A future semantic validator must ensure that:
- Table IDs are unique, every reference exists, and a generator has at least one MAIN table.
- Each range begins at or below its end; the endpoints must be possible values of the table's dice expression.
- Each possible outcome matches exactly one entry; D66 has 36 possible outcomes, not a continuous integer range.
- Count expressions never evaluate below zero.
- Unreachable tables and recursive references are reported. Recursive references are legal; generation must enforce limits on nesting and total evaluations.

The parser, semantic validator, generator implementation and data migration are intentionally outside this schema-only change.
