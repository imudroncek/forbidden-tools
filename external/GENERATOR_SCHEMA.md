# Generator data format (version 1)

This is the generic data contract used by the ruin generator. The application validates data against this schema before using it.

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

Syntax: optional positive number of dice, uppercase D, number of sides (at least two), optional single integer addition or subtraction. D66 is reserved for its special interpretation; a leading dice count (including 1D66 or 2D66) is not allowed. There is no whitespace or general arithmetic evaluation.

A count may instead be a non-negative integer. A random count is rolled once per reference, and its result is the number of independent table evaluations. Zero skips the reference. Count expressions that could produce a negative result must be rejected during semantic validation; they must not be silently clamped.

## Validation

The JSON Schema checks the structure, allowed fields, types and dice expression syntax. It cannot verify relationships or all possible dice outcomes.

The semantic validator checks that:
- Table IDs are unique, every reference exists, and a generator has at least one MAIN table.
- Each range begins at or below its end; the endpoints must be possible values of the table's dice expression.
- Each possible outcome matches exactly one entry; D66 has 36 possible outcomes, not a continuous integer range.
- Count expressions never evaluate below zero.
- Unreachable tables and recursive references are reported. Recursive references are legal; generation must enforce limits on nesting and total evaluations.

## Dice parser

The shared TypeScript module `src/common/dice.ts` implements this syntax independently of the generator and UI.

- `parseDiceExpression("2D6+3")` returns the parsed dice parameters and inclusive bounds (5–15).
- `rollDice("D66")` evaluates an expression.
- `rollCount("D6-1")` returns a count from 0 to 5; fixed integer counts consume no randomness.
- `isPossibleDiceResult(parsedExpression, result)` checks whether a value is reachable, including the gaps in D66.

The parser rejects unsafe integers and expressions containing more than 10,000 individual dice. These are execution safeguards in addition to the JSON Schema syntax. Negative dice results are allowed in general, but not in counts: a count expression with any possible negative result is rejected before rolling. Generation must separately limit recursion and total table evaluations.

Use `npm test` (Node.js 22.18 or newer, which supports TypeScript type stripping) to run the dice parser tests. No additional testing dependency is required.

## Semantic validator

The shared TypeScript module `src/common/generatorValidator.ts` exports `validateGenerator(data)`. Its input is a `GeneratorData` from `src/common/generatorModel.ts`, **after structural JSON Schema validation**. It returns `{ errors, warnings }`. Each issue has a stable `code`, a JSON Pointer `path` into the file and a readable `message`. The validator does not roll dice or modify the data.

- Errors block generation: duplicate IDs, missing MAIN tables, missing references, invalid dice/counts, invalid ranges, missing outcomes and overlapping outcomes.
- Warnings are advisory: unreachable tables and recursive references (including cycles within unreachable tables).
- Every reference must point to an existing table, even when its count is zero. Only references whose counts can be positive participate in reachability and cycle checks.
- Valid range endpoints must be actual dice outcomes. For D66, 11–16 followed by 21–66 is complete; 17–20 are not possible results. Ranges in diagnostics refer only to possible outcomes, even when they span a D66 gap.
- Coverage is checked by sorting and scanning intervals, so even very large dice expressions do not require enumerating outcomes. Cycle and reachability checks use iterative graph walks.

## Generic generator engine

The shared TypeScript module `src/common/generatorEngine.ts` executes the version 1 data format without knowing anything about ruins or the UI.

- `generateTables(data)` evaluates every MAIN table in file order and returns `{ sections, warnings }`. Each section contains the source `tableId`, its `type`, `title` and ordered `detail` strings.
- `generateTableSection(data, tableId)` evaluates just one MAIN or GROUP and its dependent results. This supports rerolling individual cards without rerolling the rest of a generator.
- GROUP sections also retain their one-based `groupIndex` and effective `showDescription` setting. Pass these as options when rerolling a specific GROUP instance. Dependent GROUPs carry `parentSectionIndex`, the index of the containing section in the result of that run.
- Generated sections are ordered by creation. Inline references append text to the current section; GROUPs create separate sections before processing their references. A recursive reference to MAIN does not create another MAIN section.

The engine assumes structurally validated JSON and automatically runs the semantic validator before consuming randomness. Invalid semantic data throws `GeneratorValidationError`, which includes the diagnostics. Advisory warnings remain available in a successful result.

The engine permits legal recursion, but limits each run to **64 nested table invocations** (including the root) and **10,000 total table evaluations** (including MAIN, SUB and GROUP). A caller may lower these limits using `maxDepth` and `maxEvaluations`. If a limit is exceeded, a `GeneratorLimitError` is thrown; no partial result is returned. Optional `random` supplies deterministic randomness for tests.

## Ruin data migration

The migrated generator is [ruins.v1.json](ruins.v1.json). The original
[ruins.json](ruins.json) remains unchanged for older deployed clients that
still fetch the legacy format.

All 18 original tables and 134 existing result entries are retained, with
descriptive IDs and their original roll ranges, text and reference counts.
The former hardcoded building logic is now a GROUP: the size table calls it
with D6, 2D6 or 4D6 repetitions. Each building evaluates its type, entrances
and threats in that order.

Two known source-data issues are deliberately not silently repaired:

- The discovery table has no results for 31–33. The migrated data contains
  an explicit missing-result notice for that range, rather than inventing game text.
- The inhabitant-disposition table (legacy ID 14) is retained, with an
  unreachable-table warning. No new reference was invented.

Recursive references remain legal, including all six in the original data.
The new engine also omits the old literal `null:` prefix on results from
unnamed tables.

### Legacy ID mapping

| Legacy ID | New ID |
| --- | --- |
| 0 | ruin-discovery |
| 1 | time-since-discovery |
| 2 | original-purpose |
| 3 | inhabitants |
| 4 | ruin-peculiarities |
| 5 | ruin-size |
| 6 | building-type |
| 7 | building-entrances |
| 8 | building-threats |
| 9 | building-traps |
| 10 | treasure-hunter-deaths |
| 11 | ritual-age |
| 12 | blood-symbol-authors |
| 13 | monster-remains |
| 14 | inhabitant-disposition |
| 15 | skeleton-condition |
| 16 | former-residents |
| 17 | goods-type |

The additional `building` GROUP has no legacy table ID. The compatibility
adapter keeps ID 6 for building cards, so saved ruins, backup files and
illustration prompts retain their original format.

Use `npm test` to run the parser, validator, engine and migration tests.
The migration tests compare the new format against the legacy table data
and compare 250 deterministic generations, including their dice consumption.

## Application integration

- `readGeneratorData(value)` in `src/common/generatorData.ts` checks unknown JSON with Ajv against the bundled JSON Schema, then checks the semantic rules. It never trusts a schema supplied by the remote data.
- `src/common/ruinGenerator.ts` adapts generic sections to the existing numerical IDs and saved card format. The generic engine has no ruin-specific logic. The current editor expects the original five property IDs and the building GROUP, with one possible building reference per size entry and no inherited group label. A different generator or an incompatible structure is rejected rather than corrupting an existing ruin.
- The new application fetches `external/ruins.v1.json` with a five-second timeout. A validated copy is bundled into the application for offline use. Invalid remote data, unsupported schema versions and network failures leave that bundled copy available.
- The editor uses `generateRuinResults(data)` and `rerollRuinResult(data, results, index)`. A property reroll changes only that property; a size reroll also replaces its building list. Rerolling a building keeps its number and the other stored results. Existing snapshots are not automatically regenerated.
- An execution failure leaves existing card text untouched. No changes were made to IndexedDB or the backup format.

The integration tests exercise structural/semantic validation, remote failure
fallback, the saved result format, illustration prompts and all card reroll modes.
