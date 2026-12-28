import { Ajv2020 } from "ajv/dist/2020.js";
import schema from "../../external/generator.schema.json" with {type: "json"};
import type { GeneratorData } from "./generatorModel.ts";
import { validateGenerator } from "./generatorValidator.ts";
import { GeneratorValidationError } from "./generatorEngine.ts";

// Compile our bundled schema once. Remote data cannot supply a different schema.
// Entry alternatives require fields declared in the enclosing object schema.
const validator = new Ajv2020({strict: true, strictRequired: false});
const validateStructure = validator.compile<GeneratorData>(schema);

/**
 * Validates untrusted JSON against the version 1 schema and the semantic rules.
 * The returned value is safe to pass to the generic generator.
 * Validation never modifies the input or consumes randomness.
 */
export function readGeneratorData(value: unknown): GeneratorData {
    if (!validateStructure(value)) {
        throw new Error("Invalid generator data: " + validator.errorsText(validateStructure.errors));
    }

    const result = validateGenerator(value);
    if (result.errors.length > 0) {
        throw new GeneratorValidationError(result);
    }

    return value;
}
